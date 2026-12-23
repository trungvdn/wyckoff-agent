"use client";

import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInputPct } from "@/lib/format";

/** Ô nhập tỷ trọng (%), nhận dấu phẩy thập phân; ghi khi rời ô hoặc nhấn Enter, chữ không đọc được thì trả về giá trị cũ. */
export function WeightInput({ value, onCommit, label, id, className }: { value: number | null; onCommit: (v: number) => void; label?: string; id?: string; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text == null) return;
    const v = Number(text.trim().replace(",", "."));
    if (text.trim() !== "" && Number.isFinite(v)) onCommit(Math.round(Math.min(100, Math.max(0, v)) * 10) / 10);
    setText(null);
  };
  return (
    <span className={cx("relative inline-block", className)}>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" aria-label={label} value={text ?? (value == null ? "" : fmtInputPct(value))}
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); else if (e.key === "Escape") setText(null); }}
        className="h-10 w-full rounded-lg border border-line-strong bg-sunken pr-7 pl-2 text-right font-mono text-base font-semibold text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-pos sm:h-9 sm:text-sm" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[13px] text-muted">%</span>
    </span>
  );
}
