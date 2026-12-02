import "server-only";
import type { Actor } from "@/lib/auth/types";
import { buildPool, jerusalemDayInfo, paceRatio } from "@/lib/engine/pool";
import { verdictAt } from "@/lib/engine/availability";
import { addDays, toWall, todayInJerusalem } from "@/lib/engine/time";
import { ApiError } from "@/lib/http/route";
import { airtable, type RosterAgent } from "@/lib/integrations/airtable";
import { n8n, type BookingPayload, type ValidatedLead } from "@/lib/integrations/n8n";
import { adminClient } from "@/lib/supabase/admin";
import { traceIds, traceStep } from "@/lib/trace";
import { contextFor, loadAgents, loadSettings, slotsForPool, type SlotQuery } from "./availability";
import type { BookingRow } from "./types";

export const LEAD_ERROR = "מספר/י הליד/ים לא נמצאו, או שיש תקלה זמנית במערכת";
export const SLOT_TAKEN = "המועד נתפס הרגע. בחר/י מועד אחר.";
export const HANDOFF_FAILED = "לא הצלחנו להשלים את הקביעה. הפגישה לא נשמרה. נסה/י שוב.";

export const slotTaken = () => new ApiError(409, "slot_taken", SLOT_TAKEN);
export const handoffFailed = () => new ApiError(502, "handoff_failed", HANDOFF_FAILED);

export type EventActor =
  | { kind: "user"; actor: Actor }
  | { kind: "customer_link" }
  | { kind: "system" };

export async function recordEvent(
  actor: EventActor,
  bookingId: string | null,
  action: string,
  change: { before?: unknown; after?: unknown } = {},
): Promise<void> {
  const row =
    actor.kind === "user"
      ? { actor_user: actor.actor.id, actor_name: actor.actor.name, actor_role: actor.actor.role }
      : actor.kind === "customer_link"
        ? { actor_user: null, actor_name: null, actor_role: "customer_link" }
        : { actor_user: null, actor_name: null, actor_role: "system" };
  const { error } = await adminClient()
    .from("booking_events")
    .insert({ booking_id: bookingId, action, before: change.before ?? null, after: change.after ?? null, ...row });
  if (error) throw error;
}

async function bookerEmail(row: BookingRow): Promise<string | undefined> {
  if (row.source !== "staff" || !row.booked_by) return undefined;
  const { data } = await adminClient().from("profiles").select("email").eq("id", row.booked_by).maybeSingle();
  return data?.email ?? undefined;
}

export async function toPayload(row: BookingRow): Promise<BookingPayload> {
  return {
    bookingId: row.id,
    agentEmail: row.agent_email,
    agentName: row.agent_name,
    start: row.start_at,
    end: row.end_at,
    leadNumber: row.lead_number ?? undefined,
    leadId: row.lead_id ?? undefined,
    customerId: row.customer_id ?? undefined,
    interestName: row.interest_name ?? undefined,
    customerName: row.customer_name,
    customerEmail: row.customer_email ?? undefined,
    customerPhone: row.customer_phone ?? undefined,
    additionalLeadNumber: row.additional_lead_number ?? undefined,
    additionalCustomerName: row.additional_customer_name ?? undefined,
    additionalCustomerEmail: row.additional_customer_email ?? undefined,
    additionalCustomerPhone: row.additional_customer_phone ?? undefined,
    inPersonAddress: row.in_person_address ?? undefined,
    forced: row.forced,
    source: row.source,
    bookedByEmail: await bookerEmail(row),
    outlookEventId: row.outlook_event_id ?? undefined,
    surenseMeetingId: row.surense_meeting_id ?? undefined,
  };
}

const LEAD_REUSE_MS = 120_000;
const recentLeads = new Map<string, { at: number; lead: ValidatedLead }>();

export async function validateLead(number: string, reuseRecent = false): Promise<ValidatedLead> {
  const recent = recentLeads.get(number);
  if (reuseRecent && recent && Date.now() - recent.at < LEAD_REUSE_MS) {
    traceStep("lead", { number, found: true, interest: recent.lead.interestName ?? null, reused: true });
    return recent.lead;
  }
  let leads;
  try {
    leads = await n8n().validateLeads([number]);
  } catch {
    throw new ApiError(503, "lead_lookup_failed", LEAD_ERROR);
  }
  const lead = leads.find((row) => row.number === number);
  traceStep("lead", { number, found: !!lead, interest: lead?.interestName ?? null });
  if (!lead) throw new ApiError(404, "lead_not_found", `מספר הליד ${number} לא נמצא בשורנס.`);
  for (const [key, entry] of recentLeads) {
    if (Date.now() - entry.at >= LEAD_REUSE_MS) recentLeads.delete(key);
  }
  recentLeads.set(number, { at: Date.now(), lead });
  return lead;
}

export async function raiseAlert(kind: string, details: { agentEmail?: string; agentName?: string; bookingId?: string }): Promise<void> {
  traceStep("alert", { kind, agent: details.agentName ?? null });
  const db = adminClient();
  const { error } = await db.from("alerts").insert({ kind, agent_email: details.agentEmail, agent_name: details.agentName, booking_id: details.bookingId });
  if (error && error.code !== "23505") throw error;
}

export async function resolveAlerts(bookingId: string, kind: string): Promise<void> {
  const { error } = await adminClient().from("alerts").update({ resolved_at: new Date().toISOString() }).eq("booking_id", bookingId).eq("kind", kind).is("resolved_at", null);
  if (error) traceStep("alert_resolve_failed", { kind });
}

export async function agentByEmail(email: string): Promise<RosterAgent | null> {
  const roster = await airtable().listAgents();
  return roster.find((agent) => agent.email === email) ?? null;
}

export async function agentById(id: string): Promise<RosterAgent | null> {
  const roster = await airtable().listAgents();
  return roster.find((agent) => agent.id === id) ?? null;
}

export async function bookableAgents(roster?: RosterAgent[]): Promise<RosterAgent[]> {
  const [agents, { data, error }] = await Promise.all([
    roster ?? airtable().listAgents(),
    adminClient().from("profiles").select("agent_email").eq("role", "agent").eq("status", "active"),
  ]);
  if (error) throw error;
  const active = new Set((data ?? []).map((row) => row.agent_email));
  return agents.filter((agent) => active.has(agent.email));
}

export async function bookableAgentById(id: string): Promise<RosterAgent | null> {
  return (await bookableAgents()).find((agent) => agent.id === id) ?? null;
}

export interface Assignment {
  mode: "auto" | "manual" | "spouse";
  candidates: RosterAgent[];
  query: SlotQuery;
  partner: BookingRow | null;
  spouseLead: ValidatedLead | null;
}

export interface AssignmentInput {
  mode: "auto" | "manual" | "spouse";
  lead: ValidatedLead;
  agentId?: string;
  specialization?: string;
  spouseLeadNumber?: string;
  roster?: RosterAgent[];
  reuseLeads?: boolean;
}

export async function resolveAssignment(input: AssignmentInput): Promise<Assignment> {
  const roster = await bookableAgents(input.roster);

  if (input.mode === "spouse") {
    const spouseLead = await validateLead(input.spouseLeadNumber ?? "", input.reuseLeads);
    const found = await n8n().spouseAgent(spouseLead.id);
    if (!found) throw new ApiError(404, "spouse_agent_not_set", "לליד של בן/בת הזוג לא מוגדר סוכן מטפל בשורנס. יש לבדוק את הליד בשורנס.");
    const agent = roster.find((row) => row.email === found.agentEmail);
    if (!agent && (input.roster ?? (await airtable().listAgents())).some((row) => row.email === found.agentEmail)) {
      throw new ApiError(409, "spouse_agent_not_active", `הסוכן/ת של בן/בת הזוג (${found.agentEmail}) עדיין לא הגדיר/ה סיסמה במערכת, ולכן אי אפשר לתאם לו/ה פגישות.`);
    }
    if (!agent) {
      throw new ApiError(
        404,
        "spouse_agent_not_found",
        `הסוכן/ת של בן/בת הזוג (${found.agentEmail}) לא נמצא/ה ברשימת הסוכנים במערכת זו. אם הסוכן/ת אינו/ה בפיילוט, יש לתאם במערכת הישנה.`,
      );
    }
    const { data: meetings } = await adminClient()
      .from("bookings")
      .select("*")
      .eq("lead_id", spouseLead.id)
      .eq("agent_email", agent.email)
      .eq("status", "confirmed")
      .order("created_at", { ascending: false });
    const partner = (meetings ?? []).find((row) => new Date(row.start_at).getTime() > Date.now()) ?? meetings?.[0] ?? null;
    const ids = partner ? [partner.id, partner.outlook_event_id].filter(Boolean) : [];
    traceStep("assignment", { mode: "spouse", agent: agent.name, partnerBooking: partner?.id ?? null });
    return { mode: "spouse", candidates: [agent], query: { profile: "spouse", ignoreQuota: true, unpaddedBlockIds: ids }, partner, spouseLead };
  }

  if (input.mode === "manual") {
    const { agents } = buildPool(roster, { mode: "manual", specialization: input.specialization, today: jerusalemDayInfo() });
    const agent = agents.find((row) => row.id === input.agentId);
    traceStep("assignment", { mode: "manual", agent: agent?.name ?? null, specialization: input.specialization ?? null });
    if (!agent) throw new ApiError(400, "agent_not_available", "הסוכן/ת שנבחר/ה אינו/ה זמין/ה");
    return { mode: "manual", candidates: [agent], query: { profile: "regular" }, partner: null, spouseLead: null };
  }

  const today = jerusalemDayInfo();
  const { agents, dropped } = buildPool(roster, {
    mode: "auto",
    specialization: input.specialization,
    interest: input.lead.interestName,
    today,
  });
  traceStep("pool", {
    mode: "auto",
    specialization: input.specialization ?? null,
    interest: input.lead.interestName ?? null,
    order: agents.map((agent) => ({ agent: agent.name, paceRatio: Math.round(paceRatio(agent, today) * 100) / 100 })),
    dropped,
  });
  return { mode: "auto", candidates: agents, query: { profile: "regular" }, partner: null, spouseLead: null };
}

function attachStarts(partner: BookingRow, durationMin: number): { before: Date; after: Date } {
  return { before: new Date(new Date(partner.start_at).getTime() - durationMin * 60000), after: new Date(partner.end_at) };
}

export interface AttachOption {
  key: "before" | "after";
  date: string;
  time: string;
  start: string;
  end: string;
  free: boolean;
}

export interface PartnerMeeting {
  customerName: string;
  agentName: string;
  start: string;
  end: string;
  options: AttachOption[];
}

export async function partnerMeeting(assignment: Assignment): Promise<PartnerMeeting | null> {
  const partner = assignment.partner;
  if (!partner || new Date(partner.start_at).getTime() <= Date.now()) return null;
  const settings = await loadSettings(assignment.query.profile);
  const starts = attachStarts(partner, settings.durationMin);
  const from = todayInJerusalem();
  const windowEnd = addDays(from, settings.windowDays);
  const last = toWall(starts.after).date;
  const to = last > windowEnd ? last : windowEnd;
  const [[agent], context] = await Promise.all([loadAgents(assignment.candidates, from, to), contextFor(assignment.query, from, to)]);
  const options = (["before", "after"] as const).map((key): AttachOption => {
    const start = starts[key];
    const wall = toWall(start);
    return {
      key,
      date: wall.date,
      time: wall.time,
      start: start.toISOString(),
      end: new Date(start.getTime() + settings.durationMin * 60000).toISOString(),
      free: verdictAt(agent, start, context, true) === null,
    };
  });
  traceStep("attach options", { partnerBooking: partner.id, options: options.map(({ key, start, free }) => ({ key, start, free })) });
  return { customerName: partner.customer_name, agentName: partner.agent_name, start: partner.start_at, end: partner.end_at, options };
}

function isAttachStart(assignment: Assignment, start: Date, durationMin: number): boolean {
  if (!assignment.partner) return false;
  const starts = attachStarts(assignment.partner, durationMin);
  return start.getTime() === starts.before.getTime() || start.getTime() === starts.after.getTime();
}

export async function slotsForAssignment(assignment: Assignment): Promise<Record<string, string[]>> {
  return slotsForPool(assignment.candidates, assignment.query);
}

export type DirectCustomer = Pick<ValidatedLead, "fullName" | "email" | "phone">;

export interface CreateInput {
  assignment: Assignment;
  lead?: ValidatedLead;
  customer: DirectCustomer;
  start: Date;
  forced: boolean;
  address?: string;
  notes?: string;
  source: "staff" | "agent_link";
  actor: EventActor;
  bookedBy: string | null;
  bookedByName: string | null;
}

async function insertBooking(row: Record<string, unknown>): Promise<BookingRow | null> {
  const { data, error } = await adminClient().from("bookings").insert(row).select("*").single();
  if (error) {
    if (error.code === "23505") return null;
    throw error;
  }
  return data;
}

export async function createBooking(input: CreateInput): Promise<BookingRow> {
  const { assignment, lead, customer, start, forced } = input;
  const db = adminClient();
  const settings = await loadSettings(assignment.query.profile);
  const end = new Date(start.getTime() + settings.durationMin * 60000);

  if (start.getTime() <= Date.now()) throw new ApiError(400, "past_time", "יש לבחור מועד עתידי");

  const date = toWall(start).date;
  const today = jerusalemDayInfo();
  let candidates = assignment.candidates;

  if (!forced) {
    const from = todayInJerusalem();
    const to = addDays(from, settings.windowDays);
    const [agents, context] = await Promise.all([loadAgents(candidates, from, to > date ? to : date), contextFor(assignment.query, from, to > date ? to : date)]);
    const attach = isAttachStart(assignment, start, settings.durationMin);
    const reasons = new Map(agents.map((agent) => [agent.email, verdictAt(agent, start, context, attach)]));
    traceStep("slot check", {
      start: start.toISOString(),
      attach,
      free: candidates.filter((agent) => reasons.get(agent.email) === null).map((agent) => agent.name),
      notFree: candidates.filter((agent) => reasons.get(agent.email) !== null).map((agent) => ({ agent: agent.name, reason: reasons.get(agent.email) ?? "no_data" })),
    });
    candidates = candidates.filter((agent) => reasons.get(agent.email) === null);
    if (candidates.length === 0) throw slotTaken();
  } else {
    traceStep("slot check", { start: start.toISOString(), skipped: "forced" });
  }

  const spouse = assignment.spouseLead;
  const base = {
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    status: "confirmed",
    profile: assignment.query.profile,
    lead_number: lead?.number ?? null,
    lead_id: lead?.id ?? null,
    customer_id: lead?.customerId ?? null,
    interest_name: lead?.interestName ?? null,
    customer_name: customer.fullName,
    customer_email: customer.email,
    customer_phone: customer.phone,
    additional_lead_number: spouse?.number,
    additional_customer_name: spouse?.fullName,
    additional_customer_email: spouse?.email,
    additional_customer_phone: spouse?.phone,
    in_person_address: input.address || null,
    notes: input.notes || null,
    spouse_booking_id: assignment.partner?.id,
    forced,
    source: input.source,
    assignment_mode: assignment.mode,
    booked_by: input.bookedBy,
    booked_by_name: input.bookedByName,
  };

  let row: BookingRow | null = null;
  let chosen: RosterAgent | null = null;
  for (const [index, agent] of candidates.entries()) {
    row = await insertBooking({
      ...base,
      agent_email: agent.email,
      agent_name: agent.name,
      assignment_reason: {
        mode: assignment.mode,
        position: index + 1,
        poolSize: candidates.length,
        paceRatio: Math.round(paceRatio(agent, today) * 100) / 100,
      },
    });
    if (row) {
      chosen = agent;
      break;
    }
    traceStep("taken meanwhile", { agent: agent.name });
  }
  if (!row || !chosen) throw slotTaken();
  traceIds({ bookingId: row.id });
  traceStep("chosen", { agent: chosen.name, ...(row.assignment_reason as Record<string, unknown>) });

  await recordEvent(input.actor, row.id, "created", {
    after: { agent: row.agent_name, start: row.start_at, mode: assignment.mode, source: input.source },
  });
  if (forced) await recordEvent(input.actor, row.id, "forced", { after: { start: row.start_at } });

  try {
    const payload = { ...(await toPayload(row)), agentPhone: chosen.phone };
    const created =
      input.source === "agent_link"
        ? await n8n().directBookingCreated(payload)
        : await n8n().bookingCreated({ ...payload, notes: row.notes ?? undefined, bookedByName: input.bookedByName ?? undefined });
    const { data: updated, error } = await db
      .from("bookings")
      .update({
        outlook_event_id: created.outlookEventId,
        surense_meeting_id: "surenseMeetingId" in created ? created.surenseMeetingId : null,
        teams_join_url: created.teamsJoinUrl ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .select("*")
      .single();
    if (error) throw error;
    row = updated as BookingRow;
  } catch {
    await db.from("bookings").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", row.id);
    await recordEvent({ kind: "system" }, row.id, "handoff_failed");
    throw handoffFailed();
  }

  if (!row.in_person_address && !row.teams_join_url) {
    await raiseAlert("no_teams_link", { agentEmail: row.agent_email, agentName: row.agent_name, bookingId: row.id });
  }

  if (assignment.partner && lead) {
    await db
      .from("bookings")
      .update({
        spouse_booking_id: row.id,
        additional_lead_number: lead.number,
        additional_customer_name: lead.fullName,
        additional_customer_email: lead.email,
        additional_customer_phone: lead.phone,
        updated_at: new Date().toISOString(),
      })
      .eq("id", assignment.partner.id);
  }

  if (assignment.mode === "manual" && input.source === "staff") {
    try {
      await airtable().logManualAssignment({ bookedBy: input.bookedByName ?? "customer", agentName: row.agent_name });
    } catch {
      traceStep("manual_assignment_log_failed", { agent: row.agent_name });
    }
  }

  return row;
}
