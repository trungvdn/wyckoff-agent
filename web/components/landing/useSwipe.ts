import { useRef, type TouchEvent } from "react";

/** Chỉ đổi mục khi vuốt ngang rõ ràng, nhường cuộn dọc và các điều khiển nhập liệu. */
export function useSwipe(index: number, length: number, select: (next: number) => void) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const touch = e.touches[0];
      origin.current = e.touches.length === 1 && e.target instanceof Element &&
        !e.target.closest("input, select, button, a, summary, [role=slider]")
        ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchCancel() { origin.current = null; },
    onTouchEnd(e: TouchEvent) {
      const start = origin.current;
      origin.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) < Math.max(56, 2 * Math.abs(dy))) return;
      const next = index + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < length) select(next);
    },
  };
}
