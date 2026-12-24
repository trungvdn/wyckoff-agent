// Giọt Sương vẽ thành từng giọt (#103, tab Đổi quà): `DewPips` là giá của một món với phần đã có tô đầy, `DewDrops` là các giọt trong hộp đổi.
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";

const DROP = "M7.5 1.5C10 6 13.5 9.5 13.5 13a6 6 0 0 1-12 0C1.5 9.500 5 6 7.5 1.5z";

export function DewPips({ total, have, label, className }: { total: number; have: number; label?: string; className?: string }) {
  return (
    <span role="img" aria-label={label ?? `Có ${fmtInt(Math.min(total, have))} trên ${fmtInt(total)} giọt`} className={cx("flex flex-wrap gap-1", className)}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} viewBox="0 0 15 20" aria-hidden className={cx("h-5 w-[15px] stroke-[1.6]", i < have ? "fill-dew stroke-dew" : "fill-none stroke-line-strong")}><path d={DROP} /></svg>
      ))}
    </span>
  );
}

/** Nhiều giọt quá thì vẽ tối đa `MAX` giọt; con số bên dưới luôn là số thật */
const MAX = 40;

export function DewDrops({ count, className }: { count: number; className?: string }) {
  return (
    <span aria-hidden className={cx("flex w-0 min-w-full flex-wrap content-end gap-1", className)}>
      {Array.from({ length: Math.min(MAX, count) }, (_, i) => (
        <svg key={i} viewBox="0 0 15 20" className="h-5 w-[15px] stroke-[1.5] lg:h-6 lg:w-[18px]" style={{ transitionDelay: `${i * 26}ms` }}><path d={DROP} /></svg>
      ))}
    </span>
  );
}
