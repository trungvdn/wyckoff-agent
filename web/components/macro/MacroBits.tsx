// Mảnh dùng chung của trang Vĩ mô (#83): badge thay đổi so với kỳ trước, ô ngày kiểu tờ lịch, thước mức chú ý của kỳ
// công bố, chữ in đậm con số trong câu tóm tắt. Chỉ định dạng số API trả, không tính gì.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { IMPACT_LABEL, macroChange } from "@/lib/macro";
import type { MacroChangeKind } from "@/lib/types";

/** Màu theo dấu của mức thay đổi: dương xanh, âm đỏ, bằng 0 hoặc thiếu giữ màu xám (chỉ tô màu, không đánh giá tốt xấu). */
export const changeTone = (c: number | null | undefined) => (c == null || c === 0 ? "text-muted" : c > 0 ? "text-pos" : "text-neg");

/** Badge thay đổi so với kỳ trước: `+0,19%` xanh, `-0,50 điểm %` đỏ, `Đi ngang` xám, thiếu số `—`. */
export function ChangeBadge({ c, kind, unit, className }: { c: number | null | undefined; kind: MacroChangeKind; unit: string; className?: string }) {
  const flat = c === 0;
  return (
    <span className={cx(
      "inline-flex h-5 shrink-0 items-center rounded px-1.5 font-mono text-[11px] font-medium whitespace-nowrap tabular-nums",
      c == null || flat ? "bg-sunken text-muted" : c > 0 ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg",
      className,
    )}>
      {flat ? <span className="font-sans">Đi ngang</span> : macroChange(c, kind, unit)}
    </span>
  );
}

/** Ô ngày kiểu tờ lịch nhỏ: tháng ở trên, ngày to ở dưới; trình đọc màn hình đọc đủ ngày. */
/** Nhãn "Mới" của thẻ chỉ số: số vừa công bố trong 10 ngày (cờ `fresh` do server tính, wyckoff/macro_view.py `is_new`). */
export function NewBadge({ className }: { className?: string }) {
  return (
    <span className={cx("shrink-0 rounded-full border border-macro/40 bg-macro/10 px-1.5 py-px text-[10px] leading-4 font-semibold text-macro", className)}>
      Mới
    </span>
  );
}

export function DateTile({ date, today, className }: { date: string; today?: boolean; className?: string }) {
  const [, m, d] = date.split("-");
  return (
    <span className={cx(
      "flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-md border text-center tabular-nums",
      today ? "border-macro/70 bg-macro/10" : "border-line-strong bg-sunken",
      className,
    )}>
      <span aria-hidden="true" className={cx("w-full py-px text-[10px] leading-4 font-medium", today ? "bg-macro/25 text-fg" : "bg-raised text-muted")}>
        Th{Number(m)}
      </span>
      <span aria-hidden="true" className="py-0.5 font-mono text-base leading-6 font-semibold text-fg">{d}</span>
      <span className="sr-only">{fmtDate(date)}</span>
    </span>
  );
}

/** Mức chú ý của kỳ công bố: 3 chấm (`dots`, thẻ Sắp công bố) hoặc 3 vạch (`bars`, bảng lịch), kèm chữ cho trình đọc màn hình. */
export function ImpactMeter({ level, variant = "bars", showLabel }: { level: 1 | 2 | 3; variant?: "dots" | "bars"; showLabel?: boolean }) {
  const fill = level === 3 ? "bg-notice-warn" : level === 2 ? "bg-macro" : "bg-muted";
  return (
    <span className="inline-flex items-center gap-1.5" title={IMPACT_LABEL[level]}>
      <span aria-hidden="true" className={cx("inline-flex", variant === "dots" ? "gap-0.5" : "items-end gap-[3px]")}>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx(
            variant === "dots" ? "size-1.5 rounded-full" : "w-1 rounded-sm",
            variant === "bars" && (i === 1 ? "h-1.5" : i === 2 ? "h-2.5" : "h-3.5"),
            i <= level ? fill : "bg-line-strong",
          )} />
        ))}
      </span>
      <span className={showLabel ? "text-[11px] text-muted" : "sr-only"}>{IMPACT_LABEL[level]}</span>
    </span>
  );
}

// Số trong câu tóm tắt (giá trị, thay đổi, ngày, kỳ) in đậm hơn để mắt bắt được; chỉ đổi cách hiển thị, không tính gì.
const SUMMARY_NUM = /\b[IV]+\/\d{4}\b|[+\-−]?\d[\d.,/]*(?:\s?(?:%|điểm %|tỷ USD|đồng|USD\/thùng))?/g;

export function Highlight({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(SUMMARY_NUM)) {
    if (m.index > at) parts.push(text.slice(at, m.index));
    parts.push(<span key={m.index} className="font-medium text-fg tabular-nums">{m[0]}</span>);
    at = m.index + m[0].length;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}
