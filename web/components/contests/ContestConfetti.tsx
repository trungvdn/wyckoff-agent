"use client";

// Pháo hoa chúc mừng ở trang chi tiết giải đã trao thưởng (#86): một đợt nổ duy nhất bắn thẳng lên từ tâm thẻ Quán quân
// của bục vinh danh, bung gọn phía trên thẻ, một lần mỗi lượt vào trang. Màu lấy từ token `confetti-*`
// (app/globals.css); người dùng chọn giảm chuyển động thì không bắn (`disableForReducedMotion`).
import { useEffect, useRef } from "react";

const DELAY_MS = 350; // chờ trang vẽ xong bục vinh danh
const FALLBACK = { x: 0.38, y: 0.45 }; // không tìm thấy thẻ Quán quân
const TOKENS = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

function tokenColors(): string[] {
  const css = getComputedStyle(document.documentElement);
  return TOKENS.map((t) => css.getPropertyValue(t).trim()).filter(Boolean);
}

/** Tâm (0–1 theo khung nhìn) của thẻ Quán quân: phần tử con đầu của bục vinh danh là Hạng 1 (thứ tự 2/1/3 chỉ do CSS) */
function originOf(targetId: string): { x: number; y: number } {
  const el = document.querySelector(`#${targetId} > :first-child`);
  if (!el) return FALLBACK;
  const r = el.getBoundingClientRect();
  if (r.bottom < 0 || r.top > window.innerHeight) return FALLBACK;
  return { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight };
}

export function ContestConfetti({ targetId }: { targetId: string }) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    // Hẹn giờ rồi mới đánh dấu đã bắn: StrictMode chạy effect hai lần ở dev, lần đầu bị hủy trước khi kịp bắn
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      fired.current = true;
      reset = () => confetti.reset();
      confetti({ particleCount: 65, angle: 90, spread: 60, startVelocity: 30, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: originOf(targetId), colors: tokenColors(), disableForReducedMotion: true, zIndex: 60 });
    }, DELAY_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [targetId]);

  return null;
}
