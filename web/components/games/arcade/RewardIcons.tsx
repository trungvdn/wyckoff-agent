// Icon có khối cho phần thưởng và giá ở Sảnh chơi (#103): giọt sương trong có đốm sáng, hạt mầm nảy hai lá. Vẽ cho cỡ 14–15px nên hình đặc,
// ít nét; icon nét mảnh của ví và biên nhận ở `DewIcon.tsx`. Chỉ trang trí (aria-hidden), màu theo token ở app/arcade.css.
import { useId } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";

/** Nhãn thông số nhỏ ở thẻ trò chơi */
export const PILL = "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] whitespace-nowrap tabular-nums";

type IconProps = { size?: number; className?: string };

export function DewDropIcon({ size = 14, className }: IconProps) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      <linearGradient id={id} x1="0.25" y1="0" x2="0.75" y2="1">
        <stop offset="0.1" style={{ stopColor: "var(--color-dewdrop-1)" }} />
        <stop offset="1" style={{ stopColor: "var(--color-dewdrop-2)" }} />
      </linearGradient>
      <path d="M8 .8C6.3 3.2 2.6 6.9 2.6 10a5.4 5.4 0 0 0 10.8 0C13.4 6.9 9.7 3.2 8 .8Z" fill={`url(#${id})`} />
      {/* đốm sáng bên trái, ánh hắt ở đáy phải */}
      <path d="M5.1 8.2c.5-1.2 1.2-2.2 1.9-3.1.4-.4 1 0 .7.5-.6 1-1 2-1.2 3.2-.2 1-1.8.5-1.4-.6Z" style={{ fill: "var(--color-dewdrop-shine)" }} />
      <path d="M11.4 10.6a3.4 3.4 0 0 1-2.6 2.8" fill="none" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" style={{ stroke: "var(--color-dewdrop-shine)" }} />
    </svg>
  );
}

export function SeedlingIcon({ size = 14, className }: IconProps) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      <linearGradient id={id} x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0.15" style={{ stopColor: "var(--color-seedling-1)" }} />
        <stop offset="1" style={{ stopColor: "var(--color-seedling-2)" }} />
      </linearGradient>
      {/* thân và hạt */}
      <path d="M8 12.6c.1-1.9 0-3.4-.2-4.8" fill="none" strokeWidth="1.5" strokeLinecap="round" style={{ stroke: "var(--color-seedling-2)" }} />
      <ellipse cx="8" cy="13.6" rx="3.1" ry="1.8" style={{ fill: "var(--color-seedling-2)" }} />
      {/* hai lá non: lá phải cao hơn, mỗi lá một gân sáng */}
      <path d="M7.7 9.3C3.6 9.7 1 7.3.7 3.2 4.9 3 7.7 5.2 7.7 9.3Z" fill={`url(#${id})`} />
      <path d="M8 7.6C7.7 3.6 10.3 1 15.2.8c.1 4.4-2.7 7-7.2 6.8Z" fill={`url(#${id})`} />
      <path d="M2.7 5c1.4.6 2.5 1.4 3.4 2.6M12.9 2.8C11.3 3.6 10.2 4.6 9.4 6" fill="none" strokeWidth="0.8" strokeLinecap="round" opacity="0.7" style={{ stroke: "var(--color-seedling-shine)" }} />
    </svg>
  );
}

/** Giá một món quà */
export function DewPrice({ amount }: { amount: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dewdrop/20 bg-dewdrop/10 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-dewdrop tabular-nums">
      <DewDropIcon />{fmtInt(amount)} giọt
    </span>
  );
}

/** Thưởng Hạt Mầm của một trò: "Tối đa 90", "+30/phiên" */
export function SeedPill({ text }: { text: string }) {
  return (
    <span className={cx(PILL, "border-seedling/25 bg-seedling/10 font-medium text-seedling")}>
      <SeedlingIcon size={12} /><span className="sr-only">Hạt Mầm </span>{text}
    </span>
  );
}

/** Thưởng của một việc */
export function SeedReward({ amount }: { amount: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-seedling tabular-nums">
      <SeedlingIcon size={15} />+{fmtInt(amount)} hạt
    </span>
  );
}
