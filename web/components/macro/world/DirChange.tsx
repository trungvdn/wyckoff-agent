// Thay đổi kèm mũi tên cho thẻ KPI, đầu biểu đồ, thống kê: "▲ 6 bps", "▼ 0,03%", "Không đổi". Mũi tên đã nói chiều nên
// số không lặp dấu (bảng dữ liệu vẫn dùng `worldChange` có dấu + −). Trình đọc màn hình nghe "Tăng 6 bps" thay cho ký hiệu.
import { cx } from "@/components/ui/Card";
import { ARROW, DIR_WORD, dirOf, dirTone, worldChange } from "@/lib/macroWorld";
import type { MacroChangeKind } from "@/lib/types";

export function DirChange({ c, kind, unit, rate, className }: {
  c: number | null | undefined; kind: MacroChangeKind; unit: string; rate: boolean; className?: string;
}) {
  const d = dirOf(c);
  if (!d) return <span className={cx("text-muted", className)}>—</span>;
  if (d === "flat") return <span className={cx("font-sans text-muted", className)}>Không đổi</span>;
  return (
    <span className={cx("inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums", dirTone(d), className)}>
      <span aria-hidden="true" className="text-[0.7em]">{ARROW[d]}</span>
      <span className="sr-only">{DIR_WORD[d]} </span>
      {worldChange(c, kind, unit, rate, true)}
    </span>
  );
}
