import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

process.env.N8N_INBOUND_TEST_SECRET ??= randomBytes(32).toString("hex");

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL, locale: "he-IL", timezoneId: "Asia/Jerusalem" },
  webServer: {
    command: process.env.CI ? "npm run build && npm run start" : "npm run dev",
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: process.env.CI ? 600000 : 120000,
  },
  projects: [{ name: "desktop", use: { viewport: { width: 1360, height: 900 } } }],
});
