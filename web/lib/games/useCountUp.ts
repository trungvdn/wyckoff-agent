"use client";

// Số đếm dần từ 0 tới giá trị cuối (màn hình tổng kết trò chơi, #103). Người dùng chọn giảm chuyển động thì hiện ngay.
// Dùng setInterval theo đồng hồ thật thay requestAnimationFrame để tab ẩn vẫn ra đúng số cuối.
import { useEffect, useRef, useState } from "react";

const STEP_MS = 16;

export function useCountUp(target: number, durationMs = 900, delayMs = 0): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let id = 0;
    const timer = window.setTimeout(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setValue(target);
        return;
      }
      const start = Date.now();
      id = window.setInterval(() => {
        const t = Math.min(1, (Date.now() - start) / durationMs);
        setValue(target * (1 - Math.pow(1 - t, 3)));   // ease-out cubic
        if (t >= 1) window.clearInterval(id);
      }, STEP_MS);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(id);
    };
  }, [target, durationMs, delayMs]);
  return value;
}

/**
 * Số nhảy mượt từ giá trị đang hiện tới giá trị mới (ví Hạt Mầm 107 → 122 sau khi nhận thưởng). Lần đầu hiện ngay giá
 * trị cuối; giảm chuyển động thì cũng hiện ngay.
 */
export function useCountTo(target: number, durationMs = 900): number {
  const [value, setValue] = useState(target);
  const shown = useRef(target);
  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = Date.now();
    const id = window.setInterval(() => {
      const t = reduce ? 1 : Math.min(1, (Date.now() - start) / durationMs);
      shown.current = from + (target - from) * (1 - Math.pow(1 - t, 3));
      setValue(shown.current);
      if (t >= 1) window.clearInterval(id);
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [target, durationMs]);
  return value;
}
