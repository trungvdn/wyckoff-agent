// Hình dãy núi và mặt trời ở khung đầu trang Thử nắm giữ (mockup 29/12/2026). Phần nhiều nét nằm ở file tĩnh để không nặng HTML;
// `<use>` nhận biến màu của trang nên hình đổi theo giao diện Tối, Sáng. Chỉ trang trí.
const FILE = "/images/holding-hero.svg";

export function HeroArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 900 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id="hold-halo"><stop stopColor="var(--color-pro)" stopOpacity={0.48} /><stop offset="1" stopColor="var(--color-pro)" stopOpacity={0} /></radialGradient>
        <linearGradient id="hold-sun" x2="0" y2="1"><stop stopColor="var(--color-pro-fill-hover)" /><stop offset="1" stopColor="var(--color-pro-support)" stopOpacity={0.4} /></linearGradient>
        <pattern id="hold-stripe" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0H4" stroke="var(--color-bg)" opacity={0.35} /></pattern>
      </defs>
      <ellipse cx="603" cy="127" rx="336" ry="220" fill="url(#hold-halo)" />
      <use href={`${FILE}#sky`} />
      <circle cx="603" cy="109" r="51" fill="url(#hold-sun)" />
      <circle cx="603" cy="109" r="51" fill="url(#hold-stripe)" />
      <use href={`${FILE}#ridges`} />
    </svg>
  );
}
