import { useEffect, useRef, useState } from "react";
import { pnlTone } from "../labels";

/** Lãi lỗ đã chốt bằng 0 thì màu chữ thường, khác 0 mới xanh / đỏ (.claude/rules/money.md). */
export const realizedTone = (x: number | null | undefined) => (x === 0 ? "text-fg" : pnlTone(x));

const MARK = { pos: { stroke: "stroke-pos", fill: "fill-pos" }, neg: { stroke: "stroke-neg", fill: "fill-neg" }, ref: { stroke: "stroke-ref", fill: "fill-ref" } };
/** Màu nét và chấm trên biểu đồ theo kết quả: lãi, lỗ, hòa vốn (vàng). */
export const markOf = (x: number) => MARK[x > 0 ? "pos" : x < 0 ? "neg" : "ref"];

/** Bề rộng thật của khung để vẽ SVG đúng tỷ lệ 1:1 (chữ không co giãn); 0 khi chưa đo hoặc tab đang ẩn. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width > 0) setWidth(Math.round(e.contentRect.width)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Mốc trục tròn số (1, 2, 5 × 10ⁿ) trong [lo, hi], khoảng `n` mốc. */
export function niceTicks(lo: number, hi: number, n = 5): number[] {
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const first = Math.ceil(lo / step);
  const last = Math.floor(hi / step);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

/** Đường gấp khúc SVG qua các điểm. */
export const polyline = (pts: (readonly [number, number])[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
