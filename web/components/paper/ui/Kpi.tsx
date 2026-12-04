import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Lưới thẻ số liệu: 2 cột trên điện thoại, `cols` cột từ màn vừa. */
export function KpiGrid({ children, cols = 4, label, className }: { children: ReactNode; cols?: 3 | 4 | 5; label?: string; className?: string }) {
  const lg = cols === 5 ? "lg:grid-cols-5" : cols === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4";
  return (
    <div role={label ? "group" : undefined} aria-label={label} className={cx("grid grid-cols-2 gap-2 sm:gap-3", lg, className)}>
      {children}
    </div>
  );
}

/** Thẻ một con số: nhãn nhỏ, số lớn đơn cách, dòng phụ. Chiều cao cố định để đổi số không làm nhảy lưới. */
export function KpiCard({ label, value, sub, tone, subTone, help, dim, className }: {
  label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: string; subTone?: string; help?: ReactNode; dim?: boolean; className?: string;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface px-3 py-2.5 transition-opacity sm:px-4 sm:py-3", dim && "opacity-60", className)}>
      <span className="flex min-h-4 items-center gap-1 text-xs text-muted">{label}{help}</span>
      <span className={cx("truncate font-mono text-base font-semibold tabular-nums sm:text-xl", tone ?? "text-fg")}>{value}</span>
      <span className={cx("min-h-4 truncate text-xs", subTone ?? "text-muted")}>{sub}</span>
    </div>
  );
}
