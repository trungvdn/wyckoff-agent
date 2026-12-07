// Thành phần nhỏ dùng chung của khu Khóa học: nút, thanh và vòng tiến độ, nhãn trạng thái, báo lỗi tải tiến độ.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";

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

/** Vòng tiến độ có số % ở giữa. `pending`: tiến độ chưa tải được, hiện `—` thay vì 0%. */
export function ProgressRing({ value, total, label, size = 112, pending }: { value: number; total: number; label: string; size?: number; pending?: boolean }) {
  const pct = percent(value, total);
  const r = 44;
  const length = 2 * Math.PI * r;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pending ? undefined : pct}
      className="relative flex-none"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full -rotate-90">
        <circle cx={50} cy={50} r={r} fill="none" strokeWidth={8} className="stroke-line" />
        {!pending && pct > 0 && (
          <circle cx={50} cy={50} r={r} fill="none" strokeWidth={8} strokeLinecap="round" strokeDasharray={length}
            strokeDashoffset={length * (1 - pct / 100)} className="stroke-pos transition-[stroke-dashoffset] duration-700 ease-out" />
        )}
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-xl font-semibold text-fg tabular-nums">
        {pending ? "—" : `${fmtInt(pct)}%`}
      </span>
    </div>
  );
}

const TAG_TONES = {
  done: "border-pos/40 bg-pos/10 text-pos-hover",
  current: "border-pos bg-pos text-on-pos",
  plain: "border-line-strong text-muted",
} as const;

export function Tag({ tone, children }: { tone: keyof typeof TAG_TONES; children: ReactNode }) {
  return (
    <span className={cx("inline-flex flex-none items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", TAG_TONES[tone])}>
      {children}
    </span>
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
