"use client";

import { useState } from "react";

/**
 * Nháy nền khi một số đổi (#89): tăng thì `animate-flash-up` (xanh), giảm thì `animate-flash-down` (đỏ). Gắn `key` vào
 * phần tử để React dựng lại, hiệu ứng chạy lại mỗi lần đổi. Lần đầu có số, hoặc số mất đi, thì không nháy.
 */
export function useFlash(value: number | null | undefined) {
  const v = value ?? null;
  const [seen, setSeen] = useState<{ value: number | null; n: number; dir: "up" | "down" | null }>({ value: v, n: 0, dir: null });
  if (seen.value !== v) {
    const dir = v == null || seen.value == null ? null : v > seen.value ? "up" : "down";
    setSeen({ value: v, n: seen.n + 1, dir });
  }
  return { key: seen.n, cls: seen.dir === "up" ? "animate-flash-up" : seen.dir === "down" ? "animate-flash-down" : undefined };
}
