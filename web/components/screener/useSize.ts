"use client";

import { useCallback, useState } from "react";

/** Kích thước thật (px) của một phần tử, đo lại khi khung đổi cỡ. Trước lần đo đầu là 0 x 0. */
export function useSize<T extends HTMLElement>(): [(el: T | null) => (() => void) | undefined, { w: number; h: number }] {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}
