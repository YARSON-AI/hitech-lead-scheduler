import { describe, expect, it } from "vitest";
import { rangeProblems } from "@/lib/client/hours";

describe("working-hours ranges", () => {
  it("accepts separate and touching ranges in any order", () => {
    expect(rangeProblems([{ start: "17:00", end: "19:00" }, { start: "09:00", end: "15:30" }]).message).toBeNull();
    expect(rangeProblems([{ start: "09:00", end: "12:00" }, { start: "12:00", end: "14:00" }]).message).toBeNull();
  });

  it("flags overlapping, duplicate and backwards ranges", () => {
    expect([...rangeProblems([{ start: "09:00", end: "15:30" }, { start: "15:00", end: "19:00" }]).bad]).toEqual([0, 1]);
    expect(rangeProblems([{ start: "09:00", end: "12:00" }, { start: "09:00", end: "12:00" }]).message).not.toBeNull();
    expect(rangeProblems([{ start: "09:00", end: "17:00" }, { start: "10:00", end: "11:00" }]).bad.size).toBe(2);
    expect([...rangeProblems([{ start: "12:00", end: "10:00" }]).bad]).toEqual([0]);
  });
});
