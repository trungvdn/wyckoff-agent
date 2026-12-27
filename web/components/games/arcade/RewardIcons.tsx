// Icon ở thẻ món, ô nhiệm vụ và thẻ trò chơi của Sảnh chơi (#103), vẽ cùng nét với tranh bìa (art/covers.ts): hình phẳng hai tông, sáng bên trái,
// tối bên phải, không viền. Vẽ cho cỡ 11–15px nên ít chi tiết; icon nét mảnh của ví và biên nhận ở `DewIcon.tsx`. Chỉ trang trí (aria-hidden),
// màu theo token ở app/arcade.css.
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";

/** Nhãn thông số nhỏ ở thẻ trò chơi */
export const PILL = "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] whitespace-nowrap tabular-nums";

type IconProps = { size?: number; className?: string };

function Icon({ size, className, children }: IconProps & { children: React.ReactNode }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>{children}</svg>;
}

/** Giọt Sương */
export function DewDropIcon({ size = 14, className }: IconProps) {
  return (
    <Icon size={size} className={className}>
      <path d="M8 .8C6.3 3.2 2.6 6.9 2.6 10a5.4 5.4 0 0 0 10.8 0C13.4 6.9 9.7 3.2 8 .8Z" fill="var(--color-dewdrop-1)" />
      <path d="M8 .8c1.7 2.4 5.4 6.1 5.4 9.2A5.4 5.4 0 0 1 8 15.4C11.4 12.4 11 6.2 8 .8Z" fill="var(--color-dewdrop-2)" />
      <path d="M5.2 10.4c0-1.3.6-2.6 1.4-3.8" fill="none" stroke="var(--color-dewdrop-shine)" strokeWidth="1.5" strokeLinecap="round" />
    </Icon>
  );
}

/** Hạt Mầm: hai lá non trên mô đất */
export function SeedlingIcon({ size = 14, className }: IconProps) {
  return (
    <Icon size={size} className={className}>
      <path d="M8 13c.1-2 0-3.6-.2-5.2" fill="none" stroke="var(--color-seedling-2)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M3.6 15.4c0-2 1.9-3.2 4.4-3.2s4.4 1.2 4.4 3.2Z" fill="var(--color-art-clay-45)" />
      <path d="M8 12.2c2.5 0 4.4 1.2 4.4 3.2H9.6c0-1.5-.5-2.5-1.6-3.2Z" fill="var(--color-art-clay-35)" />
      <path d="M7.7 9.3C3.6 9.7 1 7.3.7 3.2 4.9 3 7.7 5.2 7.7 9.3Z" fill="var(--color-seedling-1)" />
      <path d="M7.7 9.3C3.6 9.7 1 7.3.7 3.2Z" fill="var(--color-seedling-2)" />
      <path d="M8 7.6C7.7 3.6 10.3 1 15.2.8c.1 4.4-2.7 7-7.2 6.8Z" fill="var(--color-seedling-1)" />
      <path d="M8 7.6 15.2.8c.1 4.4-2.7 7-7.2 6.8Z" fill="var(--color-seedling-2)" />
    </Icon>
  );
}

/** Thời lượng một lượt */
export function ClockIcon({ size = 13, className }: IconProps) {
  return (
    <Icon size={size} className={className}>
      <path d="M6.4.6h3.2v2.2H6.4z" fill="var(--color-art-wood-44)" />
      <circle cx="8" cy="8.8" r="6.8" fill="var(--color-art-wood-53)" />
      <path d="M8 2a6.8 6.8 0 0 1 0 13.6c3-2 3-11.6 0-13.6Z" fill="var(--color-art-wood-44)" />
      <circle cx="8" cy="8.8" r="4.7" fill="var(--color-art-gold-95)" />
      <path d="M8 6v3l2 1.2" fill="none" stroke="var(--color-art-blue-16)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  );
}

/** Đã có thành tích */
export function TrophyIcon({ size = 15, className }: IconProps) {
  return (
    <Icon size={size} className={className}>
      <path d="M3.8 3.2H1.5c0 2.8 1.2 4.5 3.4 5M12.2 3.2h2.3c0 2.8-1.2 4.5-3.4 5" fill="none" stroke="var(--color-art-wood-44)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7 9h2v3.5H7z" fill="var(--color-art-wood-44)" />
      <path d="M3.4 1h9.2c.2 5.3-1.4 9.2-4.6 9.2S3.2 6.3 3.4 1Z" fill="var(--color-art-wood-53)" />
      <path d="M8.6 1h4c.2 5.3-1.4 9.2-4.6 9.2C10 8.2 9.6 3.8 8.6 1Z" fill="var(--color-art-wood-44)" />
      <path d="M5.3 3.2c0 1.1.1 2 .4 2.9" fill="none" stroke="var(--color-art-gold-88)" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M4 12h8v3.2H4z" fill="var(--color-art-clay-45)" />
      <path d="M8.6 12H12v3.2H8.6z" fill="var(--color-art-clay-35)" />
    </Icon>
  );
}

/** Dấu (?) mở giải thích */
export function HelpMark({ size = 14, className }: IconProps) {
  return (
    <Icon size={size} className={className}>
      <circle cx="8" cy="8" r="7.4" fill="var(--color-line-strong)" />
      <path d="M5.9 6.3a2.1 2.1 0 1 1 3.3 1.7c-.8.5-1.2.9-1.2 1.7" fill="none" stroke="var(--color-fg)" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="12" r="1" fill="var(--color-fg)" />
    </Icon>
  );
}

/** Vào chơi, theo màu chữ của nút */
export function PlayIcon({ size = 11, className }: IconProps) {
  return (
    <Icon size={size} className={className}>
      <path d="M4 3.3v9.4c0 .9 1 1.5 1.8 1l7.3-4.7c.7-.5.7-1.5 0-2L5.8 2.3c-.8-.5-1.8 0-1.8 1Z" fill="currentColor" />
    </Icon>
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
      <SeedlingIcon size={13} /><span className="sr-only">Hạt Mầm </span>{text}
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
