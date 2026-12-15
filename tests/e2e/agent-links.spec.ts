import { expect, test, type Browser } from "@playwright/test";
import { hashLinkToken, newToken, sealToken } from "../../lib/booking/link-token";
import { admin, AGENT, COORDINATOR, D, envValue, login, loginManager, outbox, postJson, removeUser } from "./helpers";

test.describe.configure({ mode: "serial" });

async function issue(email: string): Promise<string> {
  const token = newToken();
  const { error } = await admin()
    .from("agent_links")
    .upsert({ agent_email: email, token_hash: hashLinkToken(token), token_sealed: sealToken(token, envValue("LINK_TOKEN_KEY")) });
  expect(error).toBeNull();
  return `/b/${token}`;
}

async function phone(browser: Browser) {
  const context = await browser.newContext({ locale: "he-IL", timezoneId: "Asia/Jerusalem", viewport: { width: 390, height: 800 } });
  return { context, page: await context.newPage() };
}

test("the agent and the staff can copy an agent's link, also on the very first load", async ({ page }) => {
  await admin().from("agent_links").delete().neq("agent_email", "");
  await login(page, AGENT);
  await page.goto("/agent");
  await expect(page.getByRole("button", { name: /העתקת הקישור/ })).toBeVisible();
  await page.context().clearCookies();
  await login(page, COORDINATOR);
  await page.goto("/admin/links");
  await expect(page.getByRole("button", { name: /העתקת קישור/ }).first()).toBeVisible();
});

test("a customer books through the agent's link; only the Outlook invite is sent; it can be moved and cancelled", async ({ page, browser }) => {
  const url = await issue(AGENT);
  const { context, page: customer } = await phone(browser);
  await customer.goto(url);
  const slot = customer.getByRole("button", { name: /^\d\d:\d\d$/ }).first();
  await expect(slot).toBeVisible({ timeout: 20000 });
  await slot.click();
  await customer.getByRole("button", { name: /המשך עם/ }).last().click();
  await customer.getByRole("button", { name: /קביעת פגישה/ }).last().click();
  await expect(customer.getByText("יש להזין שם מלא")).toBeVisible();
  const inputs = customer.locator("input");
  await inputs.nth(0).fill("לקוח בדיקה");
  await inputs.nth(1).fill("050-000-0099");
  await inputs.nth(2).fill("Direct.Customer@example.test");
  const booked = customer.waitForResponse("**/api/app/public/links/book");
  await customer.getByRole("button", { name: /קביעת פגישה/ }).last().click();
  expect((await booked).status()).toBe(200);
  await expect(customer.getByText("הפגישה נקבעה")).toBeVisible({ timeout: 15000 });
  await context.close();

  const { data: row } = await admin().from("bookings").select("*").eq("customer_email", "direct.customer@example.test").eq("status", "confirmed").single();
  expect(row.source).toBe("agent_link");
  expect(row.lead_number).toBeNull();
  expect(row.agent_email).toBe(AGENT);
  expect(row.customer_phone).toBe("0500000099");
  expect(row.outlook_event_id).toBeTruthy();
  const sent = outbox().filter((entry) => entry.payload.bookingId === row.id).map((entry) => entry.event);
  expect(sent).toEqual(["direct.created"]);

  await login(page, AGENT);
  const slots = await (await postJson(page, `/api/app/bookings/${row.id}/slots`, {})).json();
  const [date, times] = Object.entries(slots.slots as Record<string, string[]>).find(([, list]) => list.length > 0)!;
  expect((await postJson(page, `/api/app/bookings/${row.id}/reschedule`, { date, time: times[0], forced: false })).status()).toBe(200);
  await page.context().clearCookies();
  await login(page, COORDINATOR);
  expect((await postJson(page, `/api/app/bookings/${row.id}/transfer-slots`, { agentId: "recAgent002" })).status()).toBe(409);
  expect((await postJson(page, `/api/app/bookings/${row.id}/cancel`, { cancelledBy: "customer", reason: "בדיקה" })).status()).toBe(200);
  const after = outbox().filter((entry) => entry.payload.bookingId === row.id).map((entry) => entry.event);
  expect(after).toEqual(["direct.created", "direct.rescheduled", "direct.cancelled"]);
});

test("a renewed link replaces the old one, which then looks like an unknown link", async ({ page }) => {
  const old = await issue(AGENT);
  await loginManager(page);
  const renewed = await postJson(page, "/api/app/agent-links/renew", { agentEmail: AGENT });
  expect(renewed.status()).toBe(200);
  const { url } = await renewed.json();
  const slots = async (path: string) => (await postJson(page, "/api/app/public/links/slots", { token: path.split("/").pop() })).status();
  expect(await slots(old)).toBe(410);
  expect(await slots("/b/not-a-real-token-value-000000000000")).toBe(410);
  expect(await slots(url)).toBe(200);
  await page.context().clearCookies();
  await login(page, AGENT);
  expect((await postJson(page, "/api/app/agent-links/renew", { agentEmail: AGENT })).status()).toBe(403);
});

test("a manager who is also in the agent roster has a working link", async ({ page }) => {
  const email = `omer@${D}`;
  await removeUser(email);
  const url = await issue(email);
  const slots = async () => (await postJson(page, "/api/app/public/links/slots", { token: url.split("/").pop() })).status();
  expect(await slots()).toBe(410);
  const { data: created, error } = await admin().auth.admin.createUser({ email, email_confirm: true, app_metadata: { role: "manager" } });
  expect(error).toBeNull();
  try {
    expect((await admin().from("profiles").insert({ id: created.user!.id, email, role: "manager", full_name: "מנהלת וסוכנת", status: "active" })).error).toBeNull();
    expect(await slots()).toBe(200);
  } finally {
    await removeUser(email);
  }
});
