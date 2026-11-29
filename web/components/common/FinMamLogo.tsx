import { useId } from "react";

type Size = "sm" | "md" | "lg";

/** Kích thước theo chỗ dùng: `sm` thanh điều hướng, `md` thẻ, `lg` cột thương hiệu ở trang đăng nhập, đăng ký. */
const SIZES: Record<Size, { icon: number; text: string; gap: string }> = {
  sm: { icon: 28, text: "text-[20px]", gap: "gap-2" },
  md: { icon: 40, text: "text-[28px]", gap: "gap-2.5" },
  lg: { icon: 88, text: "text-[48px]", gap: "gap-3" },
};

/** Logo FinMầm: mầm cây hai lá xanh ngọc (gradient #10B981 sang #34D399, phát sáng nhẹ) và chữ "Fin" trắng, "Mầm" xanh ngọc.
 *  `showText={false}` chỉ còn hình mầm (dock thu gọn). Màu lấy từ token `--color-brand*` (globals.css); ở giao diện Sáng chữ "Fin" chuyển sang màu chữ tối để đọc được. */
export function FinMamLogo({ showText = true, size = "md", vertical = false, className = "", textClassName = "" }: {
  showText?: boolean;
  size?: Size;
  /** Hình trên, chữ dưới (cột thương hiệu ở trang đăng nhập) */
  vertical?: boolean;
  className?: string;
  /** Lớp thêm cho phần chữ (ẩn chữ khi dock thu gọn) */
  textClassName?: string;
}) {
  // id cho gradient: bỏ ký tự đặc biệt của useId để url(#...) luôn khớp
  const gid = `fm${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const s = SIZES[size];
  return (
    <span className={`inline-flex min-w-0 items-center ${vertical ? "flex-col" : ""} ${s.gap} ${className}`}>
      <svg
        width={s.icon}
        height={s.icon}
        viewBox="0 0 48 48"
        aria-hidden="true"
        className="flex-none drop-shadow-[0_0_6px_var(--color-brand-glow)]"
      >
        <defs>
          <linearGradient id={`${gid}-l`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: "var(--color-brand)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-brand-light)" }} />
          </linearGradient>
          <linearGradient id={`${gid}-r`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: "var(--color-brand-light)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-brand-pale)" }} />
          </linearGradient>
        </defs>
        {/* Thân mầm cong nhẹ */}
        <path d="M24 44 C24 36 22.5 30 24 23" fill="none" stroke={`url(#${gid}-l)`} strokeWidth="3" strokeLinecap="round" />
        {/* Lá trái */}
        <path d="M23 24 C14 25 6 19 5 8 C15 8 23 13 23 24 Z" fill={`url(#${gid}-l)`} />
        <path d="M22 22 C16 19 11 15 8.5 11" fill="none" className="stroke-brand-deep" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
        {/* Lá phải */}
        <path d="M25 23 C25 11 32 4 44 4 C44 16 36 23 25 23 Z" fill={`url(#${gid}-r)`} />
        <path d="M26.5 21.5 C31 17 35 12 40.5 7.5" fill="none" className="stroke-brand-deep" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      {showText && (
        <span className={`font-brand leading-none font-extrabold tracking-tight whitespace-nowrap ${s.text} ${textClassName}`}>
          <span className="text-brand-fin">Fin</span>
          <span className="text-brand">Mầm</span>
        </span>
      )}
    </span>
  );
}
