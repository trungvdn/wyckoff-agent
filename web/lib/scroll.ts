// Cuộn mượt có easing riêng (#85, Đầu tư giả lập): `scrollIntoView({behavior: "smooth"})` không chỉnh được thời lượng và
// mỗi trình duyệt một kiểu. Chừa khoảng `scroll-margin-top` của phần tử (vd. `scroll-mt-4`). Người dùng bật giảm
// chuyển động thì nhảy thẳng tới nơi.

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

let frame = 0;

/** Cuộn trang để mép trên `el` (trừ scroll-margin-top) nằm ở đầu khung nhìn trong `ms` mili giây. */
export function smoothScrollTo(el: HTMLElement, ms = 450) {
  cancelAnimationFrame(frame);
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const start = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const target = Math.max(0, Math.min(max, el.getBoundingClientRect().top + start - margin));
  const distance = target - start;
  if (Math.abs(distance) < 1) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo(0, target);
    return;
  }
  const t0 = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / ms);
    window.scrollTo(0, start + distance * easeInOutCubic(t));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
