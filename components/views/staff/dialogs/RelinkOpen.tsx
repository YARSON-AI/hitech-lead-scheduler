"use client";

import { Alert, Dialog } from "@/components/ds";
import type { VM } from "@/components/views/vm";

export function RelinkOpen({ v }: { v: VM }) {
  return (
    <Dialog open={v.relinkOpen} onClose={v.closeRelink} title="חיבור היומן מחדש" description={v.agName} footer={v.relinkFooter} {...v.dialogProps}>
      <Alert tone="warning" title="מה קורה אחרי השליחה">
        <ul style={{ margin: "4px 0 0", paddingInlineStart: "18px", display: "flex", flexDirection: "column", gap: "4px" }}>
          <li>
            {"יישלח מייל עם קישור לחיבור היומן אל "}
            <span dir="ltr">{v.agEmailCur}</span>.
          </li>
          <li>
            היומן הנוכחי ממשיך לעבוד עד שהסוכן/ת יתחבר/תתחבר מהקישור החדש.
          </li>
          <li>
            יש להתחבר עם חשבון העבודה של המייל הזה, לא עם חשבון אחר.
          </li>
          <li>
            אם היומן היה מחובר לחשבון אחר, הפגישות העתידיות יופיעו בהתראות כ״הפגישה נמחקה מהיומן״. יש להזיז כל אחת, אפשר גם לאותו מועד.
          </li>
        </ul>
      </Alert>
    </Dialog>
  );
}
