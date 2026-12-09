"use client";

import { useEffect, useState } from "react";

export const DAY_MS = 86_400_000;
const VN_OFFSET_MS = 7 * 3_600_000;

/** Số mili giây còn lại tới 00:00 giờ Việt Nam (UTC+7, không giờ mùa hè), cập nhật mỗi giây; null khi chưa bật hoặc trước khi gắn vào trình duyệt (tránh lệch hydration). */
export function useMsToMidnight(active = true): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const tick = () => setLeft(DAY_MS - ((Date.now() + VN_OFFSET_MS) % DAY_MS));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return left;
}

/** 12345000 -> "03:25:45" */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
