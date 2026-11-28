"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/** Đường cong và thời gian chung của khối sáng trượt (menu trái, hàng tab). */
export const SLIDE_EASE = "duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]";

export type SlideBox = { x: number; y: number; w: number; h: number; shown: boolean };

/** Vị trí mục đang chọn (phần tử khớp `selector`) trong `container` (phải `position: relative`), để vẽ một khối nền
 *  hoặc thanh gạch chân trượt từ mục cũ sang mục mới. Đo lại khi `deps` đổi và khi container đổi kích thước.
 *  Không có mục nào khớp thì `shown: false` nhưng giữ vị trí cũ, lần sau trượt từ đó. `animate` chỉ bật sau lần đặt đầu
 *  nên lúc tải trang khối sáng không bay từ góc trái vào. */
export function useSlidingIndicator(container: RefObject<HTMLElement | null>, selector: string, deps: unknown[]) {
  const [box, setBox] = useState<SlideBox | null>(null);
  const [animate, setAnimate] = useState(false);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const measure = () => {
      const a = el.querySelector<HTMLElement>(selector);
      setBox((prev) => a && a.offsetWidth > 0
        ? { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight, shown: true }
        : prev && { ...prev, shown: false });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    if (!box || animate) return;
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [box, animate]);
  return { box, animate };
}
