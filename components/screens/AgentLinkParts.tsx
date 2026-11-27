"use client";

import { useState } from "react";
import { Alert, Button, Card, Dialog, SectionHeader } from "@/components/ds";
import { useToast } from "@/components/shell/ToastProvider";
import { GLYPH, Glyph, QuietButton } from "@/components/views/bits";
import { api, ApiFailure } from "@/lib/client/api";
import { useCommonVM, useCopy } from "@/lib/client/hooks";

const LINK_GLYPH = '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>';

export function CopyLinkQuiet({ url }: { url: string }) {
  const { copied, copy } = useCopy();
  const done = copied === url;
  return <QuietButton paths={done ? GLYPH.CHECK : GLYPH.COPY} label={done ? "הועתק" : "העתקת קישור"} tone={done ? "done" : "neutral"} onClick={() => copy(url, url)} />;
}

export function AgentLinkCard({ url }: { url: string }) {
  const { copied, copy } = useCopy();
  const done = copied === url;
  return (
    <Card padding="md">
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <div style={{ width: 40, height: 40, flex: "none", borderRadius: "50%", background: "var(--color-primary-soft-2)", color: "var(--teal-800)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Glyph paths={LINK_GLYPH} size={20} />
        </div>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ font: "var(--type-label)", color: "var(--text-primary)" }}>הקישור שלך לקביעת פגישה</div>
          <div style={{ font: "var(--type-caption)", color: "var(--text-tertiary)", textWrap: "pretty" }}>שלח/י אותו ללקוח/ה, והוא/היא יבחר/תבחר מועד פנוי ביומן שלך.</div>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={() => copy(url, url)}
          style={done ? { borderColor: "var(--green-300)", background: "var(--green-600)", color: "#fff" } : undefined}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Glyph paths={done ? GLYPH.CHECK : GLYPH.COPY} size={18} />
            {done ? "הועתק" : "העתקת הקישור"}
          </span>
        </Button>
      </div>
    </Card>
  );
}

export function AgentLinkManage({ url: initialUrl, agentEmail, agentName }: { url: string; agentEmail: string; agentName: string }) {
  const common = useCommonVM();
  const toast = useToast();
  const { copied, copy } = useCopy();
  const [url, setUrl] = useState(initialUrl);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const done = copied === url;

  async function renew() {
    setBusy(true);
    try {
      const result = await api<{ url: string }>("/api/app/agent-links/renew", { agentEmail });
      setUrl(result.url);
      setOpen(false);
      toast("נוצר קישור חדש", "הקישור הקודם כבר לא עובד.");
    } catch (failure) {
      toast("הפעולה נכשלה", failure instanceof ApiFailure ? failure.message : undefined, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card padding="md">
      <SectionHeader title="קישור לקביעת פגישה" divider={true} />
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
        <div dir="ltr" style={{ flex: "1 1 260px", minWidth: 0, font: "var(--type-body-sm)", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left" }}>
          {url}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button variant="outline" size="md" onClick={() => copy(url, url)}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Glyph paths={done ? GLYPH.CHECK : GLYPH.COPY} size={18} />
              {done ? "הועתק" : "העתקת הקישור"}
            </span>
          </Button>
          <Button variant="ghost" size="md" iconStart="plus" onClick={() => setOpen(true)}>
            קישור חדש
          </Button>
        </div>
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="יצירת קישור חדש"
        description={agentName}
        {...common.dialogProps}
        footer={
          <div style={{ display: "flex", gap: 12 }}>
            <Button size="md" iconStart="check" loading={busy} onClick={renew}>
              יצירת קישור חדש
            </Button>
            <Button variant="ghost" size="md" onClick={() => setOpen(false)}>
              ביטול
            </Button>
          </div>
        }
      >
        <Alert tone="warning">הקישור הנוכחי יפסיק לעבוד מיד, גם אצל לקוחות שכבר קיבלו אותו. פגישות שכבר נקבעו לא משתנות.</Alert>
      </Dialog>
    </Card>
  );
}
