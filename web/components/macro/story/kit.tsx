"use client";

// Đồ nghề chung của biểu đồ kể chuyện ở Tổng quan vĩ mô (docs/macro.md#vĩ-mô-20): đo bề ngang thật để chữ trong SVG luôn
// đúng cỡ px, vạch chia trục tròn số, và thanh dò (chuột, chạm, phím mũi tên) có lời đọc cho trình đọc màn hình.
// Chỉ đổi số API trả thành tọa độ, không tính chỉ báo.
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtDec2, fmtInt } from "@/lib/format";

/** Bề ngang của khung (px). Khung bị ẩn (tab khác đang mở) thì giữ số đo cũ để quay lại không phải vẽ lại từ đầu. */
export function useWidth(): [(el: HTMLElement | null) => void, number] {
  const [ref, box] = useBox();
  return [ref, box.w];
}
/** Bề ngang và chiều cao của khung (px), cho biểu đồ giãn theo khung bên cạnh; cùng cách giữ số đo khi khung bị ẩn. */
export function useBox(): [(el: HTMLElement | null) => void, { w: number; h: number }] {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    const on = () => { const w = el.clientWidth, h = el.clientHeight; if (w > 0) setBox((b) => (b.w === w && b.h === h ? b : { w, h })); };
    ro.current = new ResizeObserver(on);
    ro.current.observe(el);
    on();
  }, []);
  return [ref, box];
}

/** Vạch chia tròn số phủ hết [min, max]: `ticks(2.87, 5.25)` -> [2, 3, 4, 5, 6] với `step` 1. */
export function niceTicks(min: number, max: number, count = 5): { ticks: number[]; step: number } {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count, pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw * 0.999) ?? 10 * pow;
  const lo = Math.floor(min / step + 1e-9), hi = Math.ceil(max / step - 1e-9);
  return { ticks: Array.from({ length: hi - lo + 1 }, (_, i) => (lo + i) * step), step };
}
/** Chữ của vạch chia: số chữ số thập phân vừa đủ theo bước chia. */
export const tickText = (v: number, step: number) =>
  Number.isInteger(step) ? fmtInt(v) : Number.isInteger(step * 10) ? fmtDec1(v) : fmtDec2(v);

export const linePath = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");

/** Chữ trong SVG 12px, màu theo token. */
export function Tx({ x, y, a = "start", tone = "fill-muted", bold, halo, children }: {
  x: number; y: number; a?: "start" | "middle" | "end"; tone?: string; bold?: boolean;
  /** viền màu nền quanh chữ, khi chữ có thể nằm trên đường kẻ */
  halo?: boolean; children: ReactNode;
}) {
  return <text x={x} y={y} textAnchor={a} className={cx("text-xs tabular-nums", tone, bold && "font-semibold", halo && "stroke-surface")}
    strokeWidth={halo ? 4 : undefined} strokeLinejoin="round" style={halo ? { paintOrder: "stroke" } : undefined}>{children}</text>;
}

/** Dò từng kỳ trên biểu đồ: rê chuột, chạm, hoặc phím mũi tên, Home, End khi đang focus. `at` null là đang nghỉ (kỳ
 *  mới nhất). `props` đặt lên <svg>: thanh trượt có lời đọc của kỳ đang chọn. */
export function useScrub(n: number, x: (i: number) => number, text: (i: number) => string, label: string) {
  const [at, setAt] = useState<number | null>(null);
  const safe = at != null && at < n ? at : null;
  const cur = safe ?? n - 1;
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setAt(best);
  };
  const props = {
    role: "slider", tabIndex: 0, "aria-label": label, "aria-valuemin": 1, "aria-valuemax": n, "aria-valuenow": cur + 1, "aria-valuetext": text(cur),
    onPointerMove: move, onPointerDown: move,
    onPointerLeave: (e: PointerEvent<SVGSVGElement>) => { if (e.pointerType === "mouse") setAt(null); },
    onBlur: () => setAt(null),
    onKeyDown: (e: KeyboardEvent<SVGSVGElement>) => {
      const to = { ArrowLeft: cur - 1, ArrowDown: cur - 1, ArrowRight: cur + 1, ArrowUp: cur + 1, Home: 0, End: n - 1 }[e.key];
      if (to == null) return;
      e.preventDefault();
      setAt(Math.min(n - 1, Math.max(0, to)));
    },
    className: "block touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-macro",
  } as const;
  return { at: safe, cur, props };
}

export const LINK = "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded text-sm font-medium text-macro transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro max-sm:min-h-10";

/** Đầu một mục của Tổng quan: kết luận là tiêu đề, một câu giải thích, thao tác bên phải. */
export function StoryHead({ id, title, children, action }: { id: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={id} className="m-0 text-[22px] leading-tight font-semibold tracking-tight text-balance text-fg tabular-nums max-sm:text-xl">{title}</h2>
        {children && <p className="m-0 max-w-[72ch] text-sm leading-relaxed text-muted tabular-nums">{children}</p>}
      </div>
      {action}
    </div>
  );
}

/** Chỗ của biểu đồ chưa đủ số: cùng chiều cao với biểu đồ, nói rõ thiếu gì. */
export function ChartEmpty({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cx("m-0 grid place-items-center rounded-lg bg-sunken px-6 text-center text-sm text-muted", className)}>{children}</p>;
}
