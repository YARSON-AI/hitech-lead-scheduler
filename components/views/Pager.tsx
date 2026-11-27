"use client";

import { Button } from "@/components/ds";
import { PAGE_SIZE } from "@/lib/booking/paging";

export function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <nav aria-label="מעבר בין עמודים" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: "16px 0" }}>
      <Button variant="outline" size="sm" iconStart="chevron-right" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        הקודם
      </Button>
      <span style={{ font: "var(--type-body-sm)", color: "var(--gray-600)", fontVariantNumeric: "tabular-nums" }}>
        עמוד {page} מתוך {pages}
      </span>
      <Button variant="outline" size="sm" iconEnd="chevron-left" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        הבא
      </Button>
    </nav>
  );
}
