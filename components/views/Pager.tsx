"use client";

import { Button, Icon } from "@/components/ds";
import { PAGE_SIZE } from "@/lib/booking/paging";

const label = { display: "inline-flex", alignItems: "center", gap: 8 } as const;
const arrow = { position: "relative", top: 1 } as const;

export function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <nav aria-label="מעבר בין עמודים" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: "16px 0" }}>
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <span style={label}>
          <Icon name="chevron-right" size={16} style={arrow} />
          הקודם
        </span>
      </Button>
      <span style={{ font: "var(--type-body-sm)", color: "var(--gray-600)", fontVariantNumeric: "tabular-nums" }}>
        עמוד {page} מתוך {pages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <span style={label}>
          הבא
          <Icon name="chevron-left" size={16} style={arrow} />
        </span>
      </Button>
    </nav>
  );
}
