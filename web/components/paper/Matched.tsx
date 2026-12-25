// Khối lượng đã khớp của một lệnh giả lập, dùng chung cho Sổ lệnh, tab Đặt lệnh, ngăn chi tiết, hộp Sửa và Hủy
// (docs/paper-trading.md#sửa-lệnh). Lệnh đã sửa thì `quantity` là tổng muốn có, nên phần đã khớp cũng là tổng cả chuỗi
// (`done` do API trả), kèm phần khớp ở các lệnh trước.
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { PaperOrder } from "@/lib/types";

type Qty = Pick<PaperOrder, "quantity" | "done" | "prior_filled">;

/** Dòng nhỏ "400 ở lệnh trước"; lệnh chưa sửa, hoặc lệnh trước chưa khớp gì thì không hiện. */
export function PriorNote({ o }: { o: Qty }) {
  if (o.prior_filled <= 0) return null;
  return <span className="block font-sans text-xs font-normal whitespace-nowrap text-muted tabular-nums">{fmtInt(o.prior_filled)} ở lệnh trước</span>;
}

/** Thanh tiến độ khớp: đoạn nhạt là phần ở lệnh trước, đoạn đậm là phần của lệnh này. `className`: bề rộng, nền, lề. */
export function MatchedBar({ o, className }: { o: Qty; className: string }) {
  const pct = (n: number) => (o.quantity > 0 ? Math.min(100, (n / o.quantity) * 100) : 0);
  const prior = pct(o.prior_filled);
  return (
    <span aria-hidden="true" className={cx("ml-auto flex h-1 overflow-hidden rounded-full", className)}>
      <span className="block h-full bg-pos/50" style={{ width: `${prior}%` }} />
      <span className="block h-full bg-pos" style={{ width: `${pct(o.done) - prior}%` }} />
    </span>
  );
}
