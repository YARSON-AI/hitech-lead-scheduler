import { expect, test } from "@playwright/test";
import { admin, AGENT, COORDINATOR, login } from "./helpers";

const MARK = "דף בדיקה";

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

test("the staff meetings list shows one page at a time", async ({ page }) => {
  await login(page, COORDINATOR);
  await page.goto(`/admin?range=past&q=${encodeURIComponent(MARK)}`);
  const rows = page.locator("tbody tr", { hasText: MARK });
  await expect(rows).toHaveCount(50);
  await page.getByRole("navigation", { name: "מעבר בין עמודים" }).getByRole("button").last().click();
  await expect(rows).toHaveCount(10);
  await expect(page).toHaveURL(/page=2/);
  await page.goto(`/admin?range=past&q=${encodeURIComponent(MARK)}&sort=customer&dir=desc`);
  await expect(rows.first()).toContainText(`${MARK} 59`);
});

test("the staff meetings list filters by who booked", async ({ page }) => {
  const { data: profile } = await admin().from("profiles").select("id").eq("email", COORDINATOR).single();
  await admin().from("bookings").update({ booked_by: profile!.id }).eq("customer_name", `${MARK} 07`);
  await login(page, COORDINATOR);
  await page.goto(`/admin?range=past&q=${encodeURIComponent(MARK)}&by=${profile!.id}`);
  await expect(page.locator("tbody tr", { hasText: MARK })).toHaveCount(1);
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
