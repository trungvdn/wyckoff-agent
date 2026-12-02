import Image from "next/image";

type Size = "sm" | "md" | "lg";

/** Chiều cao (px) của hình mầm và của chữ theo chỗ dùng: `sm` thanh điều hướng, `md` thẻ, `lg` đầu trang đăng nhập, đăng ký.
 *  Ảnh mầm 408×331, ảnh chữ 1032×209 (cắt từ logo chính thức `public/images/logo-mamola.png`), nên rộng = cao × tỷ lệ. */
const SIZES: Record<Size, { mark: number; word: number; gap: string }> = {
  sm: { mark: 28, word: 20, gap: "gap-2" },
  md: { mark: 40, word: 28, gap: "gap-2.5" },
  lg: { mark: 56, word: 40, gap: "gap-3" },
};
const MARK_RATIO = 408 / 331;
const WORD_RATIO = 1032 / 209;

/** Logo Mamola mới (mầm hai lá xanh ngọc bóng và chữ "Mam" xanh ngọc, "ola" trắng) bằng ảnh nền trong suốt tách từ file logo
 *  chính thức. Chữ có hai bản: bản "ola" trắng cho giao diện Tối và bản "ola" tối cho giao diện Sáng; CSS (`.logo-word-*`
 *  trong globals.css) chọn bản theo `data-theme`, riêng khung tài khoản luôn Tối. `showText={false}` chỉ còn hình mầm.
 *  Ảnh mang tính trang trí (`alt=""`): chỗ đặt logo trong liên kết đã có `aria-label`; chữ thật nằm trong `sr-only`. */
export function MamolaLogo({ showText = true, size = "md", vertical = false, className = "", textClassName = "" }: {
  showText?: boolean;
  size?: Size;
  /** Hình trên, chữ dưới */
  vertical?: boolean;
  className?: string;
  /** Lớp thêm cho phần chữ (ẩn chữ khi dock thu gọn) */
  textClassName?: string;
}) {
  const s = SIZES[size];
  const word = (src: string, cls: string) => (
    <Image src={src} alt="" width={Math.round(s.word * WORD_RATIO)} height={s.word} draggable={false} unoptimized loading="eager"
      className={`${cls} flex-none select-none`} style={{ width: Math.round(s.word * WORD_RATIO), height: s.word }} />
  );
  return (
    <span className={`inline-flex min-w-0 items-center ${vertical ? "flex-col" : ""} ${s.gap} ${className}`}>
      <Image src="/images/logo-mamola-mark.png" alt="" width={Math.round(s.mark * MARK_RATIO)} height={s.mark} priority={size === "lg"}
        draggable={false} unoptimized className="flex-none select-none drop-shadow-[0_0_6px_var(--color-brand-glow)]"
        style={{ width: Math.round(s.mark * MARK_RATIO), height: s.mark }} />
      {showText && (
        <span className={`inline-flex flex-none ${textClassName}`}>
          <span className="sr-only">Mamola</span>
          {word("/images/logo-mamola-wordmark.png", "logo-word-dark")}
          {word("/images/logo-mamola-wordmark-light.png", "logo-word-light")}
        </span>
      )}
    </span>
  );
}
