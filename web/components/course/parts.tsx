// Thành phần nhỏ dùng chung của khu Khóa học: nút, thanh tiến độ, báo lỗi tải tiến độ.
import { cx } from "@/components/ui/Card";

const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150";
export const primaryBtn = cx(btn, "cursor-pointer bg-pos text-on-pos hover:bg-pos-hover disabled:cursor-default disabled:opacity-60");
export const ghostBtn = cx(btn, "cursor-pointer border border-line-strong text-fg hover:border-pos/60 hover:text-pos-hover");

export const percent = (value: number, total: number) => (total ? Math.round((value / total) * 100) : 0);

/** Thanh tiến độ; có `label` thì là progressbar cho trình đọc màn hình, không thì chỉ trang trí. */
export function ProgressBar({ value, total, label, className = "h-1.5" }: { value: number; total: number; label?: string; className?: string }) {
  const pct = percent(value, total);
  return (
    <div
      {...(label ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct } : { "aria-hidden": true })}
      className={cx("overflow-hidden rounded-full bg-line", className)}
    >
      <div className="h-full rounded-full bg-pos transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Không tải được tiến độ: nói rõ và cho thử lại, không để người học tưởng mất tiến độ. */
export function ProgressError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-neg/40 bg-neg-soft px-4 py-2 text-sm text-fg">
      <span className="min-w-0 flex-1">Không tải được tiến độ học. Bài học vẫn mở được; số đã học tạm thời chưa hiện.</span>
      <button type="button" onClick={onRetry} className={ghostBtn}>Thử lại</button>
    </div>
  );
}
