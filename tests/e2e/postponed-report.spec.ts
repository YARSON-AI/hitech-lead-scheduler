import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin, AGENT } from "./helpers";

const secret = process.env.N8N_INBOUND_TEST_SECRET!;
const leadId = randomUUID();
const sign = (key: string, timestamp: string, body: string) => createHmac("sha256", key).update(`${timestamp}.${body}`).digest("hex");

function signed(body: unknown, key = secret) {
  const text = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  return { data: text, headers: { "content-type": "application/json", "x-booking-timestamp": timestamp, "x-booking-signature": sign(key, timestamp, text) } };
}

test.afterAll(async () => {
  await admin().from("bookings").delete().eq("lead_id", leadId);
});

test("an agent's postponed-meeting report moves the app's meeting", async ({ request }) => {
  const past = new Date(Date.now() - 2 * 86400000);
  past.setUTCMinutes(0, 0, 0);
  const { data: row, error } = await admin()
    .from("bookings")
    .insert({
      agent_email: AGENT,
      agent_name: "דניאל לוי",
      start_at: past.toISOString(),
      end_at: new Date(past.getTime() + 30 * 60000).toISOString(),
      status: "confirmed",
      profile: "regular",
      source: "staff",
      forced: false,
      assignment_mode: "manual",
      lead_number: "e2e-postponed",
      lead_id: leadId,
      customer_name: "לקוח דחייה",
      customer_email: "postponed@example.test",
      customer_phone: "+972500000000",
      outlook_event_id: "stub-event-postponed",
      surense_meeting_id: "stub-surense-postponed",
    })
    .select("id")
    .single();
  if (error) throw error;

  const start = new Date(Date.now() + 9 * 86400000);
  start.setUTCHours(8, 0, 0, 0);

  expect((await request.post("/api/n8n/postponed-report", signed({ leadId, start: start.toISOString() }, "x".repeat(64)))).status()).toBe(401);
  expect(await (await request.post("/api/n8n/postponed-report", signed({ leadId: randomUUID(), start: start.toISOString() }))).json()).toEqual({ handled: false });

  const moved = await request.post("/api/n8n/postponed-report", signed({ leadId, start: start.toISOString() }));
  expect(await moved.json()).toEqual({ handled: true });
  const { data: after } = await admin().from("bookings").select("start_at").eq("id", row.id).single();
  expect(new Date(after!.start_at).getTime()).toBe(start.getTime());
});
