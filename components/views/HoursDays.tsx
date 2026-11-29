"use client";

import { IconButton } from "@/components/ds";
import { css, type VM } from "@/components/views/vm";

function TimeControl({ v, open, toggle, value, style, off }: { v: VM; open: boolean; toggle: () => void; value: string; style: VM; off: boolean }) {
  return (
    <div style={{ position: "relative", flex: "1", minWidth: "96px" }}>
      <button type="button" onClick={toggle} className="hti-ctl" disabled={off} style={css(style)}>
        <span dir="ltr">{value}</span>
      </button>
      {open && (
        <div className="hti-pop hti-slots" style={{ position: "absolute", zIndex: "30", top: "100%", insetInlineStart: "0", marginTop: "6px", width: "208px", maxHeight: "232px", overflowY: "auto", background: "#fff", border: "1px solid var(--border-default)", borderRadius: "var(--radius-control)", boxShadow: "var(--shadow-xl)", padding: "8px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
          {(v.timeOptions ?? []).map((t: VM) => (
            <button key={t.label} type="button" dir="ltr" onClick={t.pick} style={css(t.style)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function HoursDays({ v, compact }: { v: VM; compact?: boolean }) {
  return (
    <>
      {(v.days ?? []).map((d: VM) => (
        <div key={d.key} style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
          <button type="button" className="hti-sw" onClick={d.toggle} style={{ display: "flex", alignItems: "center", gap: "10px", flex: compact ? "1 1 140px" : "1 1 160px", minWidth: compact ? "130px" : "150px", minHeight: "44px", background: "none", border: "none", padding: "0", cursor: "pointer", font: "var(--type-label)", fontFamily: compact ? "var(--font-body)" : undefined, color: "var(--text-primary)", textAlign: "start" }}>
            <span style={{ display: "inline-flex", width: "44px", height: "24px", borderRadius: "var(--radius-pill)", background: `${d.trackBg}`, position: "relative", transition: "background var(--dur-base) var(--ease-out)", flex: "none" }}>
              <span style={{ position: "absolute", top: "2px", insetInlineStart: `${d.knob}`, width: "20px", height: "20px", borderRadius: "50%", background: "#fff", boxShadow: "var(--shadow-toggle)", transition: "inset-inline-start var(--dur-base) var(--ease-out)" }} />
            </span>
            <span>{d.name}</span>
          </button>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", flex: "1 1 260px", opacity: `${d.opacity}` }}>
            {(d.ranges ?? []).map((r: VM) => (
              <div key={r.key} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <TimeControl v={v} open={r.startOpen} toggle={r.openStart} value={r.start} style={r.startStyle} off={d.off} />
                <span style={{ color: "var(--text-tertiary)" }}>–</span>
                <TimeControl v={v} open={r.endOpen} toggle={r.openEnd} value={r.end} style={r.endStyle} off={d.off} />
                {r.first ? <IconButton icon="plus" label={d.addLabel} disabled={!d.canAdd} onClick={d.addRange} /> : <IconButton icon="x" label="הסרת טווח השעות" disabled={d.off} onClick={r.remove} />}
              </div>
            ))}
            {d.error && (
              <p role="alert" style={{ font: "var(--type-body-sm)", color: "var(--text-error)" }}>
                {d.error}
              </p>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
