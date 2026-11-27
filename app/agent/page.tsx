import { AgentMeetingsScreen } from "@/components/screens/AgentScreens";
import { requirePage } from "@/lib/auth/actor";
import { AGENT } from "@/lib/auth/types";
import { agentLinks, pageOrigin } from "@/lib/booking/agent-links";
import { pageOf, rowsFor } from "@/lib/booking/paging";
import type { BookingRow } from "@/lib/booking/types";
import { agentDirectory } from "@/lib/integrations/airtable";
import { serverClient } from "@/lib/supabase/server";

export default async function AgentMeetingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const actor = await requirePage(AGENT);
  const params = await searchParams;
  const tab = params.tab === "cancelled" || params.tab === "past" ? params.tab : "upcoming";
  const page = tab === "upcoming" ? 1 : pageOf(params.page);
  const supabase = await serverClient();
  const now = new Date().toISOString();
  const [{ data }, { data: past, count: pastCount }, { data: cancelled, count: cancelledCount }, roster] = await Promise.all([
    supabase.from("bookings").select("*").eq("status", "confirmed").gte("end_at", now).order("start_at"),
    supabase
      .from("bookings")
      .select("*", { count: "exact" })
      .eq("status", "confirmed")
      .lt("end_at", now)
      .order("start_at", { ascending: false })
      .order("id")
      .range(...rowsFor(tab === "past" ? page : 1)),
    supabase
      .from("bookings")
      .select("*", { count: "exact" })
      .eq("status", "cancelled")
      .order("cancelled_at", { ascending: false, nullsFirst: false })
      .order("id")
      .range(...rowsFor(tab === "cancelled" ? page : 1)),
    agentDirectory(),
  ]);
  const own = roster.some((agent) => agent.email === actor.agentEmail) ? [actor.agentEmail!] : [];
  const links = await agentLinks(actor, own, await pageOrigin());
  return (
    <AgentMeetingsScreen
      meetings={(data ?? []) as BookingRow[]}
      past={(past ?? []) as BookingRow[]}
      pastCount={pastCount ?? 0}
      cancelled={(cancelled ?? []) as BookingRow[]}
      cancelledCount={cancelledCount ?? 0}
      initialTab={tab}
      page={page}
      linkUrl={links[own[0]] ?? null}
    />
  );
}
