import { AgentMeetingsScreen } from "@/components/screens/AgentScreens";
import { requirePage } from "@/lib/auth/actor";
import { AGENT } from "@/lib/auth/types";
import { agentLinks, pageOrigin } from "@/lib/booking/agent-links";
import type { BookingRow } from "@/lib/booking/types";
import { agentDirectory } from "@/lib/integrations/airtable";
import { serverClient } from "@/lib/supabase/server";

export default async function AgentMeetingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const actor = await requirePage(AGENT);
  const { tab } = await searchParams;
  const supabase = await serverClient();
  const now = new Date().toISOString();
  const [{ data }, { data: past }, { count: pastCount }, { data: cancelled }, roster] = await Promise.all([
    supabase.from("bookings").select("*").eq("status", "confirmed").gte("end_at", now).order("start_at"),
    supabase.from("bookings").select("*").eq("status", "confirmed").lt("end_at", now).order("start_at", { ascending: false }).limit(100),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "confirmed").lt("end_at", now),
    supabase.from("bookings").select("*").eq("status", "cancelled").order("cancelled_at", { ascending: false, nullsFirst: false }),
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
      initialTab={tab === "cancelled" || tab === "past" ? tab : "upcoming"}
      linkUrl={links[own[0]] ?? null}
    />
  );
}
