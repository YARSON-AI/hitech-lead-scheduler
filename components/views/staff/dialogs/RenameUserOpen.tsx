"use client";

import { Dialog, TextInput } from "@/components/ds";
import type { VM } from "@/components/views/vm";

export function RenameUserOpen({ v }: { v: VM }) {
  return (
    <Dialog open={v.renameOpen} onClose={v.closeRename} title="עריכת שם" footer={v.renameFooter} {...v.dialogProps}>
      <TextInput label="שם מלא*" value={v.renameName} onChange={v.onRenameName} error={v.renameErr} autoFocus={true} />
    </Dialog>
  );
}
