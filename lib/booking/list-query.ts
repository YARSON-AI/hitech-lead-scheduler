import { z } from "zod";
import type { BookingRow } from "@/lib/booking/types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const listSchema = z.strictObject({
  range: z.enum(["upcoming", "past", "cancelled"]),
  q: z.string().trim().max(100),
  agent: z.string().email().nullable(),
  by: z.string().uuid().nullable(),
  from: day,
  to: day,
  bookedFrom: day,
  bookedTo: day,
  page: z.number().int().min(1).max(100000),
  sort: z.enum(["start", "customer", "agent", "bookedAt", "bookedBy"]),
  dir: z.enum(["asc", "desc"]).nullable(),
});

export type ListQuery = z.infer<typeof listSchema>;

export const DEFAULT_LIST: ListQuery = { range: "upcoming", q: "", agent: null, by: null, from: null, to: null, bookedFrom: null, bookedTo: null, page: 1, sort: "start", dir: null };

export interface ListResult {
  rows: BookingRow[];
  total: number;
  counts: { upcoming: number; past: number; cancelled: number };
  dir: "asc" | "desc";
}
