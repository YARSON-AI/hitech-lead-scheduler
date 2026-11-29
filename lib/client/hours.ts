export const MAX_RANGES = 6;

export interface HourRange {
  start: string;
  end: string;
}

export function rangeProblems(ranges: HourRange[]): { bad: Set<number>; message: string | null } {
  const bad = new Set<number>();
  let message: string | null = null;
  ranges.forEach((range, index) => {
    if (range.end <= range.start) {
      bad.add(index);
      message ??= "שעת הסיום חייבת להיות אחרי שעת ההתחלה";
    }
  });
  ranges.forEach((range, index) => {
    ranges.forEach((other, at) => {
      if (at <= index || range.end <= range.start || other.end <= other.start) return;
      if (range.start < other.end && other.start < range.end) {
        bad.add(index);
        bad.add(at);
        message ??= "טווחי השעות חופפים. כל טווח צריך להתחיל אחרי שהקודם מסתיים.";
      }
    });
  });
  return { bad, message };
}
