"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ds";
import { controlStyle, formatDate, TIME_LIST, timeOptionStyle } from "@/components/views/pickers";
import { useToast } from "@/components/shell/ToastProvider";
import { api, ApiFailure } from "@/lib/client/api";
import { dotted, isoDate } from "@/lib/client/format";
import { MAX_RANGES, rangeProblems, type HourRange } from "@/lib/client/hours";

export interface HourRow {
  weekday: number;
  enabled: boolean;
  ranges: HourRange[];
}

export interface OverrideRow {
  id: string;
  date: string;
  kind: "block" | "open";
  start: string | null;
  end: string | null;
  note: string | null;
}

export interface HolidayRow {
  date: string;
  name: string;
  from: string | null;
  to: string | null;
}

const NAMES = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

export function normalizeHours(rows: HourRow[]): HourRow[] {
  return NAMES.map((_, weekday) => rows.find((row) => row.weekday === weekday) ?? { weekday, enabled: false, ranges: [{ start: "09:00", end: "17:00" }] });
}

const byStart = (a: HourRange, b: HourRange) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end);

function nextRange(ranges: HourRange[]): HourRange | null {
  const last = ranges.reduce((latest, range) => (range.end > latest ? range.end : latest), "00:00");
  const from = TIME_LIST.findIndex((time) => time >= last);
  if (from < 0) return null;
  const start = Math.min(from + 2, TIME_LIST.length - 2);
  if (start < from || start + 1 >= TIME_LIST.length) return null;
  return { start: TIME_LIST[start], end: TIME_LIST[Math.min(start + 2, TIME_LIST.length - 1)] };
}

export function useHoursEditor(initial: HourRow[], agentEmail: string | undefined, savedText: [string, string]) {
  const router = useRouter();
  const toast = useToast();
  const [rows, setRows] = useState(() => normalizeHours(initial));
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (weekday: number, change: (row: HourRow) => Partial<HourRow>) => setRows((list) => list.map((row) => (row.weekday === weekday ? { ...row, ...change(row) } : row)));
  const [openWeekday, openRange, openField] = open ? open.split("-") : [];
  const field = openField === "s" ? "start" : "end";
  const selected = open ? rows[Number(openWeekday)].ranges[Number(openRange)]?.[field] : null;
  const problems = rows.map((row) => rangeProblems(row.ranges));
  const invalid = problems.some((problem) => problem.message);

  return {
    days: rows.map((row) => {
      const on = row.enabled;
      const added = row.ranges.length < MAX_RANGES ? nextRange(row.ranges) : null;
      const { bad, message } = problems[row.weekday];
      return {
        key: row.weekday,
        name: NAMES[row.weekday],
        off: !on,
        trackBg: on ? "var(--color-primary)" : "var(--gray-300)",
        knob: on ? "22px" : "2px",
        opacity: on ? 1 : 0.5,
        toggle: () => {
          update(row.weekday, () => ({ enabled: !on }));
          setOpen(null);
        },
        error: message,
        canAdd: on && !!added,
        addLabel: row.ranges.length >= MAX_RANGES ? `עד ${MAX_RANGES} טווחים ביום` : "הוספת טווח שעות",
        addRange: () => {
          setOpen(null);
          if (added) update(row.weekday, (current) => ({ ranges: [...current.ranges, added].sort(byStart) }));
        },
        ranges: row.ranges.map((range, index) => {
          const startKey = `${row.weekday}-${index}-s`;
          const endKey = `${row.weekday}-${index}-e`;
          const wrong = bad.has(index);
          const mark = (style: ReturnType<typeof controlStyle>) => (wrong ? { ...style, border: "2px solid var(--border-error)" } : style);
          return {
            key: `${index}-${range.start}-${range.end}`,
            start: range.start,
            end: range.end,
            openStart: on ? () => setOpen(open === startKey ? null : startKey) : () => {},
            openEnd: on ? () => setOpen(open === endKey ? null : endKey) : () => {},
            startOpen: open === startKey,
            endOpen: open === endKey,
            startStyle: mark(controlStyle(open === startKey, !on)),
            endStyle: mark(controlStyle(open === endKey, !on)),
            first: index === 0,
            remove: () => {
              setOpen(null);
              update(row.weekday, (current) => ({ ranges: current.ranges.filter((_, at) => at !== index) }));
            },
          };
        }),
      };
    }),
    timeOptions: TIME_LIST.map((label) => ({
      label,
      style: timeOptionStyle(selected === label),
      pick: () => {
        if (!open) return;
        update(Number(openWeekday), (current) => ({
          ranges: current.ranges.map((range, at) => (at === Number(openRange) ? { ...range, [field]: label } : range)).sort(byStart),
        }));
        setOpen(null);
      },
    })),
    saving,
    hoursReset: () => {
      setRows(normalizeHours(initial));
      setOpen(null);
    },
    agSaveHours: async () => {
      if (invalid) {
        toast("השעות לא נשמרו", "יש לתקן את הטווחים המסומנים באדום.", "error");
        return;
      }
      setSaving(true);
      try {
        await api("/api/app/schedule/hours", { agentEmail, days: rows });
        toast(savedText[0], savedText[1]);
        router.refresh();
      } catch (failure) {
        toast("השעות לא נשמרו", failure instanceof ApiFailure ? failure.message : undefined, "error");
      } finally {
        setSaving(false);
      }
    },
  };
}

export function overrideRows(overrides: OverrideRow[], holidays: HolidayRow[], remove: (id: string) => void) {
  const list = [
    ...holidays.map((row) => ({
      sort: row.date,
      date: dotted(row.date),
      time: row.from ? `${row.from} - ${row.to ?? "23:59"}` : "",
      note: row.from ? ` ● ${row.name}` : `כל היום ● ${row.name}`,
      label: "חג",
      tone: "warning",
      icon: "calendar",
      remove: undefined as undefined | (() => void),
    })),
    ...overrides.map((row) => ({
      sort: row.date,
      date: dotted(row.date),
      time: row.start ? `${row.start} - ${row.end}` : "",
      note: row.start ? (row.note ? ` ● ${row.note}` : "") : `כל היום${row.note ? ` ● ${row.note}` : ""}`,
      label: row.kind === "block" ? "חסימה" : "פתיחה",
      tone: row.kind === "block" ? "error" : "success",
      icon: row.kind === "block" ? "x" : "plus",
      remove: () => remove(row.id),
    })),
  ];
  return list.sort((a, b) => a.sort.localeCompare(b.sort));
}

export function useOverrideEditor(agentEmail: string | undefined) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("block");
  const [allDay, setAllDay] = useState(true);
  const [date, setDate] = useState<Date>(() => new Date());
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("13:00");
  const [note, setNote] = useState("");
  const [timeOpen, setTimeOpen] = useState<"s" | "e" | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setTimeOpen(null);
  };

  const remove = async (id: string) => {
    try {
      await api(`/api/app/schedule/overrides/${id}`, undefined, "DELETE");
      toast("ההחרגה נמחקה");
      router.refresh();
    } catch (failure) {
      toast("המחיקה נכשלה", failure instanceof ApiFailure ? failure.message : undefined, "error");
    }
  };

  const submit = async () => {
    const whole = kind === "block" && allDay;
    setBusy(true);
    try {
      await api("/api/app/schedule/overrides", {
        agentEmail,
        date: isoDate(date),
        kind,
        start: whole ? undefined : start,
        end: whole ? undefined : end,
        note: note.trim() || undefined,
      });
      close();
      setNote("");
      toast("ההחרגה נוספה", `${formatDate(date)} ● ${whole ? "כל היום" : `${start} - ${end}`}`);
      router.refresh();
    } catch (failure) {
      toast("ההוספה נכשלה", failure instanceof ApiFailure ? failure.message : undefined, "error");
    } finally {
      setBusy(false);
    }
  };

  const hoursOn = kind === "open" || !allDay;
  return {
    remove,
    open: () => setOpen(true),
    vm: {
      agExcOpen: open,
      excOpen: open,
      closeAgExc: close,
      closeExc: close,
      excKind: kind,
      onExcKind: (value: string) => setKind(value),
      excDate: date,
      pickExcDate: setDate,
      noDisabled: [],
      todayDate: new Date(),
      excCalProps: { style: { width: "100%", maxWidth: 320 } },
      excAllDay: allDay,
      toggleExcAllDay: () => setAllDay(!allDay),
      showAllDay: kind === "block",
      excHours: hoursOn,
      excStart: start,
      excEnd: end,
      excStartOpen: timeOpen === "s",
      excEndOpen: timeOpen === "e",
      excStartStyle: controlStyle(timeOpen === "s"),
      excEndStyle: controlStyle(timeOpen === "e"),
      openExcStart: () => setTimeOpen(timeOpen === "s" ? null : "s"),
      openExcEnd: () => setTimeOpen(timeOpen === "e" ? null : "e"),
      excTimeOptions: TIME_LIST.map((label) => ({
        label,
        style: timeOptionStyle((timeOpen === "s" ? start : end) === label),
        pick: () => {
          if (timeOpen === "s") setStart(label);
          else setEnd(label);
          setTimeOpen(null);
        },
      })),
      excNote: note,
      onExcNote: (event: { target: { value: string } }) => setNote(event.target.value),
      excFooter: (
        <div style={{ display: "flex", gap: 12 }}>
          <Button size="md" iconStart="plus" loading={busy} onClick={submit}>
            הוספת החרגה
          </Button>
          <Button variant="ghost" size="md" onClick={close}>
            ביטול
          </Button>
        </div>
      ),
    },
  };
}
