"use client";

import { useState } from "react";
import { Card, EmptyState, TextInput } from "@/components/ds";
import { CopyLinkQuiet } from "./AgentLinkParts";

export function AgentLinksScreen({ rows }: { rows: { email: string; name: string; url: string }[] }) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const listed = term ? rows.filter((row) => row.name.toLowerCase().includes(term) || row.email.includes(term)) : rows;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }} className="hti-fade-in">
      <div>
        <h1 style={{ font: "var(--type-h1)" }}>קישורי סוכנים</h1>
        <p style={{ marginTop: 4, color: "var(--text-secondary)", textWrap: "pretty" }}>
          לכל סוכן/ת קישור קבוע. לקוח/ה שמקבל/ת אותו בוחר/ת מועד פנוי, והפגישה נכנסת ליומן הסוכן/ת ונשלחת ללקוח/ה במייל. פגישות אלה לא נרשמות בשורנס.
        </p>
      </div>
      <div style={{ maxWidth: 360 }}>
        <TextInput label="חיפוש סוכן/ת" placeholder="שם או כתובת מייל" iconStart="search" value={search} onChange={(event: { target: { value: string } }) => setSearch(event.target.value)} />
      </div>
      <Card padding="none">
        {listed.length === 0 ? (
          <EmptyState icon="users" title="לא נמצאו סוכנים" />
        ) : (
          listed.map((row, index) => (
            <div
              key={row.email}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 16px", borderTop: index ? "1px solid var(--border-subtle)" : undefined }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ font: "var(--type-label)", color: "var(--text-primary)" }}>{row.name}</div>
                <div dir="ltr" style={{ font: "var(--type-caption)", color: "var(--text-tertiary)", overflowWrap: "anywhere", textAlign: "right" }}>
                  {row.email}
                </div>
              </div>
              <CopyLinkQuiet url={row.url} />
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
