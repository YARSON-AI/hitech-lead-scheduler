import "server-only";
import type { ListQuery, ListResult } from "@/lib/booking/list-query";
import type { BookingRow } from "@/lib/booking/types";
import { rowsFor } from "@/lib/booking/paging";
import { addDays, fromWall } from "@/lib/engine/time";
import { serverClient } from "@/lib/supabase/server";

const SORT = { start: "start_at", customer: "customer_name", agent: "agent_name", bookedAt: "created_at", bookedBy: "booked_by_name" } as const;

const clean = (value: string) => value.replace(/[,()%*"\\]/g, " ").trim();

export async function listBookings(input: ListQuery): Promise<ListResult> {
  const supabase = await serverClient();
  const now = new Date().toISOString();
  const dir = input.dir ?? (input.range === "upcoming" ? "asc" : "desc");

  const q = clean(input.q);
  const filtered = <T extends ReturnType<typeof baseCount>>(base: T): T => {
    let query = base;
    if (q) query = query.or(`customer_name.ilike.%${q}%,lead_number.ilike.%${q}%`);
    if (input.agent) query = query.eq("agent_email", input.agent.toLowerCase());
    if (input.by) query = query.eq("booked_by", input.by);
    if (input.from) query = query.gte("start_at", fromWall(input.from, "00:00").toISOString());
    if (input.to) query = query.lt("start_at", fromWall(addDays(input.to, 1), "00:00").toISOString());
    if (input.bookedFrom) query = query.gte("created_at", fromWall(input.bookedFrom, "00:00").toISOString());
    if (input.bookedTo) query = query.lt("created_at", fromWall(addDays(input.bookedTo, 1), "00:00").toISOString());
    return query;
  };
  const baseCount = () => supabase.from("bookings").select("id", { count: "exact", head: true });
  const count = async (build: (base: ReturnType<typeof baseCount>) => ReturnType<typeof baseCount>) => (await build(filtered(baseCount()))).count ?? 0;

  let query = filtered(supabase.from("bookings").select("*", { count: "exact" }));
  query = input.range === "cancelled" ? query.eq("status", "cancelled") : query.eq("status", "confirmed");
  if (input.range === "upcoming") query = query.gte("end_at", now);
  if (input.range === "past") query = query.lt("end_at", now);

  const [{ data, count: total, error }, upcoming, past, cancelled] = await Promise.all([
    query.order(SORT[input.sort], { ascending: dir === "asc", nullsFirst: false }).order("id").range(...rowsFor(input.page)),
    count((base) => base.eq("status", "confirmed").gte("end_at", now)),
    count((base) => base.eq("status", "confirmed").lt("end_at", now)),
    count((base) => base.eq("status", "cancelled")),
  ]);
  if (error) throw error;
  return { rows: (data ?? []) as BookingRow[], total: total ?? 0, counts: { upcoming, past, cancelled }, dir };
}
