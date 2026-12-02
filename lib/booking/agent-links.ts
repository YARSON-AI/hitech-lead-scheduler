import "server-only";
import { headers } from "next/headers";
import type { Actor } from "@/lib/auth/types";
import { fromWall } from "@/lib/engine/time";
import { serverEnv } from "@/lib/env/server";
import { ApiError, notFound } from "@/lib/http/route";
import { airtable, type RosterAgent } from "@/lib/integrations/airtable";
import { adminClient } from "@/lib/supabase/admin";
import { traceStep } from "@/lib/trace";
import { agentFreeSlots, loadSettings, type SlotQuery } from "./availability";
import { createBooking, recordEvent, type DirectCustomer } from "./core";
import { hashLinkToken, newToken, openToken, sealToken } from "./link-token";
import type { BookingRow } from "./types";

const QUERY: SlotQuery = { profile: "regular", ignoreQuota: true };

const urlFor = (origin: string, token: string) => `${origin}/b/${token}`;
const key = () => serverEnv().LINK_TOKEN_KEY;
const dead = () => new ApiError(410, "dead_link", "dead");

async function rosterAgent(actor: Actor, agentEmail: string): Promise<RosterAgent> {
  if (actor.role === "agent" && actor.agentEmail !== agentEmail) throw notFound();
  const agent = (await airtable().listAgents()).find((row) => row.email === agentEmail);
  if (!agent) throw notFound();
  return agent;
}

function tokenRow(agentEmail: string, createdBy: string) {
  const token = newToken();
  return { token, row: { agent_email: agentEmail, token_hash: hashLinkToken(token), token_sealed: sealToken(token, key()), created_by: createdBy, created_at: new Date().toISOString() } };
}

export async function pageOrigin(): Promise<string> {
  const configured = serverEnv().APP_ORIGIN;
  if (configured) return configured;
  const list = await headers();
  return `${list.get("x-forwarded-proto") ?? "http"}://${list.get("host")}`;
}

export async function agentLinks(actor: Actor, emails: string[], origin: string): Promise<Record<string, string>> {
  if (actor.role === "agent" && emails.some((email) => email !== actor.agentEmail)) throw notFound();
  if (emails.length === 0) return {};
  const db = adminClient();
  const read = async (list: string[]) => {
    const { data, error } = await db.from("agent_links").select("agent_email, token_sealed").in("agent_email", list);
    if (error) throw error;
    return data;
  };
  const without = (list: string[], found: { agent_email: string }[]) => list.filter((email) => !found.some((row) => row.agent_email === email));
  const rows = await read(emails);
  const missing = without(emails, rows);
  if (missing.length > 0) {
    const { data: created, error } = await db
      .from("agent_links")
      .upsert(missing.map((email) => tokenRow(email, actor.id).row), { onConflict: "agent_email", ignoreDuplicates: true })
      .select("agent_email, token_sealed");
    if (error) throw error;
    rows.push(...created);
    const madeElsewhere = without(missing, created);
    if (madeElsewhere.length > 0) rows.push(...(await read(madeElsewhere)));
  }
  return Object.fromEntries(rows.map((row) => [row.agent_email, urlFor(origin, openToken(row.token_sealed, key()))]));
}

export async function renewAgentLink(actor: Actor, agentEmail: string, origin: string): Promise<string> {
  const agent = await rosterAgent(actor, agentEmail);
  const { token, row } = tokenRow(agentEmail, actor.id);
  const { error } = await adminClient().from("agent_links").upsert(row);
  if (error) throw error;
  await recordEvent({ kind: "user", actor }, null, "agent_link_renewed", { after: { agent: agent.name } });
  return urlFor(origin, token);
}

async function agentFor(token: string): Promise<RosterAgent | null> {
  const db = adminClient();
  const { data } = await db.from("agent_links").select("agent_email").eq("token_hash", hashLinkToken(token)).maybeSingle();
  if (!data) return null;
  const agent = (await airtable().listAgents()).find((row) => row.email === data.agent_email);
  if (!agent) return null;
  const { data: profile } = await db.from("profiles").select("status").eq("agent_email", agent.email).eq("role", "agent").maybeSingle();
  if (profile?.status !== "active") return null;
  traceStep("agent link", { agent: agent.name });
  return agent;
}

export type PublicView = { state: "dead" } | { state: "open"; agentName: string; durationMin: number };

export async function viewAgentLink(token: string): Promise<PublicView> {
  const agent = await agentFor(token);
  if (!agent) return { state: "dead" };
  const settings = await loadSettings(QUERY.profile);
  return { state: "open", agentName: agent.name, durationMin: settings.durationMin };
}

export async function agentLinkSlots(token: string): Promise<Record<string, string[]>> {
  const agent = await agentFor(token);
  if (!agent) throw dead();
  return agentFreeSlots(agent, QUERY);
}

export async function bookThroughAgentLink(token: string, date: string, time: string, customer: DirectCustomer): Promise<BookingRow> {
  const agent = await agentFor(token);
  if (!agent) throw dead();
  return createBooking({
    assignment: { mode: "manual", candidates: [agent], query: QUERY, partner: null, spouseLead: null },
    customer,
    start: fromWall(date, time),
    forced: false,
    source: "agent_link",
    actor: { kind: "customer_link" },
    bookedBy: null,
    bookedByName: null,
  });
}
