"use client";

import { Alert, Dialog } from "@/components/ds";
import type { VM } from "@/components/views/vm";

export function RelinkOpen({ v }: { v: VM }) {
  return (
    <Dialog open={v.relinkOpen} onClose={v.closeRelink} title="חיבור היומן מחדש" description={v.agName} footer={v.relinkFooter} {...v.dialogProps}>
      <Alert tone="warning">
        {"קישור חדש יישלח אל "}
        <span dir="ltr">{v.agEmailCur}</span>. היומן הנוכחי ימשיך לעבוד עד החיבור.
      </Alert>
    </Dialog>
  );
}
