import { fmtDate, fmtDow, fmtRange } from "./format";

export const CANCEL_BY_OPTIONS = [
  { value: "customer", label: "לבקשת הלקוח/ה" },
  { value: "agent", label: "לבקשת הסוכן/ת" },
  { value: "coordinator", label: "לבקשת המתאמת (טכני בלבד)" },
];

export const AGENT_CANCEL_BY_OPTIONS = CANCEL_BY_OPTIONS.filter((option) => option.value !== "coordinator");

export const whenText = (booking: { start_at: string; end_at: string }) => `${fmtDow(booking.start_at)} ● ${fmtDate(booking.start_at)}, ${fmtRange(booking.start_at, booking.end_at)}`;
