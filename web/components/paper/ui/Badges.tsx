import type { PaperOrder } from "@/lib/types";
import { cx } from "@/components/ui/Card";
import { SIDE, STATUS_PILL, statusParts } from "../labels";

const DOT = { pos: "bg-pos", ref: "bg-ref", muted: "bg-faint" } as const;

/** Nhãn trạng thái lệnh có chấm màu: khớp xanh, chờ vàng, hủy và hết hạn xám (nhãn từ `statusParts`). */
export function StatusBadge({ o, withNote }: { o: PaperOrder; withNote?: boolean }) {
  const { label, note, tone } = statusParts(o);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", STATUS_PILL[tone])}>
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", DOT[tone], o.status === "pending" && !o.canceled_at && "motion-safe:animate-pulse")} />
        {label}
      </span>
      {withNote && note && <span className="text-xs text-muted">{note}</span>}
    </span>
  );
}

/** Chiều lệnh: Mua xanh, Bán đỏ, nền nhạt. */
export function SideBadge({ side, className }: { side: string; className?: string }) {
  const buy = side === "buy";
  return (
    <span className={cx("inline-flex h-6 min-w-10 items-center justify-center rounded-md px-2 text-xs font-semibold",
      buy ? "bg-pos/15 text-pos" : "bg-neg/15 text-neg", className)}>
      {SIDE[side] ?? side}
    </span>
  );
}
