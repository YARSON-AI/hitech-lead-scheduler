import "server-only";
import type { Actor } from "@/lib/auth/types";
import { ApiError, hitRateLimit, notFound } from "@/lib/http/route";
import { airtable } from "@/lib/integrations/airtable";
import { n8n } from "@/lib/integrations/n8n";
import { adminClient } from "@/lib/supabase/admin";
import { todayInJerusalem } from "@/lib/engine/time";
import { agentById, raiseAlert, recordEvent, toPayload } from "./core";
import type { BookingRow } from "./types";

export async function sendCalendarLink(actor: Actor, agentId: string): Promise<void> {
  const agent = await agentById(agentId);
  if (!agent) throw notFound();
  if (!(await hitRateLimit(`calendar-link:${agent.email}`, 3, 3600))) {
    throw new ApiError(429, "rate_limited", "הקישור נשלח לאחרונה. אפשר לנסות שוב מאוחר יותר.");
  }
  await n8n().sendCalendarLink({ agentEmail: agent.email, agentName: agent.name });
  await adminClient()
    .from("calendar_connections")
    .upsert({ agent_email: agent.email, connected: false, link_sent_at: new Date().toISOString(), link_sent_by: actor.id, updated_at: new Date().toISOString() });
  await recordEvent({ kind: "user", actor }, null, "calendar_link_sent", { after: { agent: agent.name } });
}

export async function changeAgentEmail(actor: Actor, agentId: string, newEmail: string): Promise<void> {
  const agent = await agentById(agentId);
  if (!agent) throw notFound();
  if (newEmail === agent.email) throw new ApiError(400, "same_email", "זה המייל הנוכחי");
  const db = adminClient();
  const roster = await airtable().listAgents();
  const { data: taken } = await db.from("profiles").select("id").eq("email", newEmail).maybeSingle();
  if (taken || roster.some((row) => row.email === newEmail)) throw new ApiError(409, "email_taken", "כתובת המייל כבר משויכת למשתמש אחר");

  const now = new Date().toISOString();
  const [{ data: future }, { data: open }, { data: profile }] = await Promise.all([
    db.from("bookings").select("id").eq("agent_email", agent.email).eq("status", "confirmed").gte("start_at", now),
    db.from("agent_email_moves").select("id, previous_email, booking_ids").eq("new_email", agent.email).is("moved_at", null).maybeSingle(),
    db.from("profiles").select("id").eq("agent_email", agent.email).maybeSingle(),
  ]);

  await n8n().agentEmailChanged({ previousEmail: agent.email, newEmail, agentName: agent.name });

  if (profile) {
    const { error } = await db.auth.admin.updateUserById(profile.id, { email: newEmail, email_confirm: true });
    if (error) throw error;
  }
  const { error } = await db.rpc("change_agent_email", { p_old: agent.email, p_new: newEmail });
  if (error) throw error;
  if (profile) await db.rpc("end_user_sessions", { p_user: profile.id });

  const bookingIds = [...new Set([...(open?.booking_ids ?? []), ...(future ?? []).map((row) => row.id)])];
  const move = open
    ? db.from("agent_email_moves").update({ new_email: newEmail, booking_ids: bookingIds, moved_at: open.previous_email === newEmail ? now : null }).eq("id", open.id)
    : db.from("agent_email_moves").insert({ previous_email: agent.email, new_email: newEmail, agent_name: agent.name, booking_ids: bookingIds, requested_by: actor.id });
  const { error: moveError } = await move;
  if (moveError) throw moveError;

  await db.from("calendar_connections").upsert({ agent_email: newEmail, connected: false, disconnected_at: now, updated_at: now });
  await db.from("alerts").insert({ kind: "calendar_unreadable", agent_email: newEmail, agent_name: agent.name });
  await db.from("account_events").insert({ target_email: newEmail, action: "agent_email_changed", actor_user: actor.id, actor_name: actor.name, details: { from: agent.email } });
}

export async function runEmailMoves(): Promise<{ moved: number; failed: number }> {
  const db = adminClient();
  const { data: moves } = await db.from("agent_email_moves").select("*").is("moved_at", null).is("failed_at", null);
  let moved = 0;
  let failed = 0;
  for (const move of moves ?? []) {
    const today = todayInJerusalem();
    const calendar = await n8n()
      .readCalendars([move.new_email], today, today)
      .then((calendars) => calendars[0])
      .catch(() => undefined);
    if (!calendar?.readable) continue;
    const now = new Date().toISOString();
    const { data } = await db.from("bookings").select("*").in("id", move.booking_ids).eq("status", "confirmed").gte("start_at", now).order("start_at");
    const bookings = (data ?? []) as BookingRow[];
    try {
      const events = bookings.length
        ? await n8n().agentMeetingsMoved({
            previousEmail: move.previous_email,
            newEmail: move.new_email,
            agentName: move.agent_name,
            bookings: await Promise.all(bookings.map(async (row) => ({ ...(await toPayload(row)), previousOutlookEventId: row.outlook_event_id ?? undefined }))),
          })
        : [];
      for (const [index, row] of bookings.entries()) {
        const event = events[index];
        await db.from("bookings").update({ outlook_event_id: event?.outlookEventId ?? null, teams_join_url: event?.teamsJoinUrl ?? null, updated_at: now }).eq("id", row.id);
        await recordEvent({ kind: "system" }, row.id, "agent_email_changed", { before: { email: move.previous_email }, after: { email: move.new_email } });
        if (!row.in_person_address && !event?.teamsJoinUrl) await raiseAlert("no_teams_link", { agentEmail: move.new_email, agentName: move.agent_name, bookingId: row.id });
      }
      await db.from("agent_email_moves").update({ moved_at: now }).eq("id", move.id);
      await db.from("calendar_connections").update({ connected: true, disconnected_at: null, updated_at: now }).eq("agent_email", move.new_email);
      await db.from("alerts").update({ resolved_at: now }).eq("kind", "calendar_unreadable").eq("agent_email", move.new_email).is("resolved_at", null);
      moved++;
    } catch {
      await db.from("agent_email_moves").update({ failed_at: now }).eq("id", move.id);
      await raiseAlert("handoff_failed", { agentEmail: move.new_email, agentName: move.agent_name });
      failed++;
    }
  }
  return { moved, failed };
}
