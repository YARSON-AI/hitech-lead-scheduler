"use client";

 
import { Fragment } from "react";
import { Alert, Button, Card } from "@/components/ds";
import { css, type VM } from "@/components/views/vm";
import { HoursDays } from "@/components/views/HoursDays";

export function AgentHoursView({ v }: { v: VM }) {
  void Fragment;
  void css;
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }} className="hti-fade-in">
        <h1 style={{ font: "var(--type-h1)" }}>
          שעות פעילות
        </h1>
        <Alert {...v.alertProps} tone="info" title="רק בתוך השעות האלה ניתן לקבוע לך פגישות">
          שינוי שעות משפיע רק על מועדים חדשים. פגישות שכבר נקבעו נשארות במועדן.
        </Alert>
        <Card padding="md">
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <HoursDays v={v} />
          </div>
          <div style={{ display: "flex", gap: "12px", marginTop: "20px", flexWrap: "wrap" }}>
            <Button size="lg" iconStart="check" onClick={v.agSaveHours} style={css(v.flex1)}>
              שמירת שעות
            </Button>
            <Button variant="ghost" size="lg" onClick={v.hoursReset}>
              ביטול
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
