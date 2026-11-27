import { describe, expect, it } from "vitest";
import { returnPath } from "@/lib/auth/types";

describe("return path after login", () => {
  it("keeps a page inside the user's own area", () => {
    expect(returnPath("/agent/bookings/abc?form=1", "agent")).toBe("/agent/bookings/abc?form=1");
    expect(returnPath("/admin/links", "coordinator")).toBe("/admin/links");
  });

  it("falls back to home for another area, outside addresses or nothing", () => {
    for (const next of ["/admin", "https://evil.example.com", "//evil.example.com", "/agent\\..\\x", "/agentx", "", null, undefined]) {
      expect(returnPath(next, "agent")).toBe("/agent");
    }
  });
});
