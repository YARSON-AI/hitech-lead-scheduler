import { expect, test } from "@playwright/test";
import { admin, AGENT, COORDINATOR, login, postJson } from "./helpers";

const MARK = "דף בדיקה";
const LIST = { range: "past", q: MARK, agent: null, by: null, from: null, to: null, bookedFrom: null, bookedTo: null, page: 1, sort: "start", dir: null };

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await admin().from("bookings").delete().like("customer_name", `${MARK}%`);
  const rows = Array.from({ length: 60 }, (_, index) => {
    const start = new Date(Date.UTC(2025, 0, 1 + index, 8));
    return {
      agent_email: AGENT,
      agent_name: "דניאל לוי",
      start_at: start.toISOString(),
      end_at: new Date(start.getTime() + 30 * 60000).toISOString(),
      status: "confirmed",
      profile: "regular",
      source: "agent_link",
      forced: false,
      assignment_mode: "manual",
      customer_name: `${MARK} ${String(index).padStart(2, "0")}`,
      customer_email: `paging-${index}@example.test`,
      customer_phone: "+972500000000",
      outlook_event_id: `stub-event-paging-${index}`,
    };
  });
  const { error } = await admin().from("bookings").insert(rows);
  if (error) throw error;
});

test.afterAll(async () => {
  await admin().from("bookings").delete().like("customer_name", `${MARK}%`);
});

test("the staff meetings list pages and filters in place, keeps them on the way back from a meeting and forgets them on reload", async ({ page }) => {
  await login(page, COORDINATOR);
  await page.goto("/admin");
  await page.getByRole("tab", { name: /עברו/ }).click();
  await page.getByPlaceholder("שם לקוח/ה או מספר ליד").fill(MARK);
  const rows = page.locator("tbody tr", { hasText: MARK });
  await expect(rows).toHaveCount(50);
  await expect(page.getByRole("tab", { name: /עברו/ })).toContainText("60");
  await page.getByRole("navigation", { name: "מעבר בין עמודים" }).getByRole("button").last().click();
  await expect(rows).toHaveCount(10);
  await expect(page).toHaveURL(/\/admin$/);
  await rows.first().click();
  await expect(page).toHaveURL(/\/admin\/bookings\//);
  await page.goBack();
  await expect(page.getByPlaceholder("שם לקוח/ה או מספר ליד")).toHaveValue(MARK);
  await expect(rows).toHaveCount(10);
  await page.reload();
  await expect(page.getByPlaceholder("שם לקוח/ה או מספר ליד")).toHaveValue("");
});

test("the staff meetings list filters by who booked, booking date and meeting date", async ({ page }) => {
  const { data: profile } = await admin().from("profiles").select("id").eq("email", COORDINATOR).single();
  await admin().from("bookings").update({ booked_by: profile!.id }).eq("customer_name", `${MARK} 07`);
  await admin().from("bookings").update({ created_at: "2025-01-05T10:00:00Z" }).eq("customer_name", `${MARK} 11`);
  await login(page, COORDINATOR);
  const names = async (changes: Record<string, unknown>) => {
    const response = await postJson(page, "/api/app/bookings/list", { ...LIST, ...changes });
    expect(response.status()).toBe(200);
    return ((await response.json()).rows as { customer_name: string }[]).map((row) => row.customer_name);
  };
  expect(await names({ by: profile!.id })).toEqual([`${MARK} 07`]);
  expect(await names({ bookedFrom: "2025-01-05", bookedTo: "2025-01-05" })).toEqual([`${MARK} 11`]);
  expect(await names({ from: "2025-01-03", to: "2025-01-03" })).toEqual([`${MARK} 02`]);
  expect(await names({ sort: "customer", dir: "desc" })).toContain(`${MARK} 59`);
  expect((await names({ sort: "bookedAt", dir: "asc" }))[0]).toBe(`${MARK} 11`);
});

test("the agent's past tab shows one page at a time", async ({ page }) => {
  await login(page, AGENT);
  await page.goto("/agent?tab=past");
  const pager = page.getByRole("navigation", { name: "מעבר בין עמודים" });
  await expect(pager).toBeVisible();
  await pager.getByRole("button").last().click();
  await expect(page).toHaveURL(/tab=past&page=2/);
  await expect(page.getByText(MARK).first()).toBeVisible();
});
