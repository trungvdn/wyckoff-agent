import Image from "next/image";

/** Logo Paper2Pro: thanh điều hướng (`md`) và đầu khung đăng nhập (`lg`).
 *  Ảnh biểu tượng 395×389, ảnh chữ 1340×294 (nền trong suốt). Chữ có bản "Paper", "Pro" trắng cho giao diện Tối và bản tối
 *  cho giao diện Sáng; CSS `.logo-word-*` (globals.css) chọn theo `data-theme`. Ảnh trang trí, tên thật nằm trong `sr-only`. */
const SIZES = { md: { mark: 36, word: 22 }, lg: { mark: 48, word: 30 } };
const MARK_RATIO = 395 / 389;
const WORD_RATIO = 1340 / 294;

export function Paper2ProLogo({ size = "md", className = "" }: { size?: keyof typeof SIZES; className?: string }) {
  const MARK = SIZES[size].mark;
  const WORD = SIZES[size].word;
  const word = (src: string, cls: string) => (
    <Image src={src} alt="" width={Math.round(WORD * WORD_RATIO)} height={WORD} draggable={false} unoptimized loading="eager"
      className={`${cls} flex-none select-none`} style={{ width: Math.round(WORD * WORD_RATIO), height: WORD }} />
  );
  return (
    <span className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}>
      <Image src="/images/logo-paper2pro-mark.png" alt="" width={Math.round(MARK * MARK_RATIO)} height={MARK} draggable={false} unoptimized loading="eager"
        className="flex-none select-none" style={{ width: Math.round(MARK * MARK_RATIO), height: MARK }} />
      <span className="inline-flex flex-none">
        <span className="sr-only">Paper2Pro</span>
        {word("/images/logo-paper2pro-wordmark.png", "logo-word-dark")}
        {word("/images/logo-paper2pro-wordmark-light.png", "logo-word-light")}
      </span>
    </span>
  );
}
