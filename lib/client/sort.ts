"use client";

import { useState } from "react";

type SortDir = "asc" | "desc";
type Value = string | number | null;

const collator = new Intl.Collator("he", { numeric: true });

export function useTableSort<T>(initialKey: string, values: Record<string, (row: T) => Value>) {
  const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: initialKey, dir: "asc" });
  const apply = (rows: T[]) => {
    const value = values[sort.key];
    const sign = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return sign * (typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y)));
    });
  };
  return { sortKey: sort.key, sortDir: sort.dir, onSort: (key: string, dir: SortDir) => setSort({ key, dir }), apply };
}
