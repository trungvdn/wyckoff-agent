"use client";

// Biểu đồ nến của Đấu Trường Nến Mù (#103), SVG tự vẽ để đặt nhân vật và lưới vào đúng mức giá. Cửa sổ trượt theo nến đang hiện
// (52 nến, điện thoại 34) hoặc cả trận (`full`). `draw` vẽ thêm lên trên bằng thang của biểu đồ. Chỉ nhận các nến đã hiện để vẽ.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { roundStart, type NetBar, type NetRules } from "@/lib/games/duelNet";

export type Scale = { x: (i: number) => number; y: (vnd: number) => number; bar: number; width: number; height: number; top: number; ground: number; small: boolean };

export function NetChart({ bars, rules, cur, full = false, levels = [], label, className, draw }: {
  bars: NetBar[]; rules: NetRules; cur: number; full?: boolean;
  /** Mức giá (đồng) phải nằm trong khung: lưới đang giăng, vạch chọn */
  levels?: number[];
  label: string;
  /** Chiều cao khung */
  className: string;
  draw: (s: Scale) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ob = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return <div ref={box} className={cx("w-full overflow-hidden", className)}>{size && size.w > 0 && plot(size.w, size.h)}</div>;

  function plot(width: number, height: number) {
    const total = bars.length, small = width < 700;
    const padRight = full ? 14 : small ? 80 : 110, padLeft = 8, volume = small ? 34 : 46, top = small ? 52 : 46;
    const n = full ? total : small ? 34 : 52;
    const from = Math.max(0, Math.min(total - n, cur + 1 - (n - 7)));
    const g = (width - padLeft - padRight) / n;
    const seen = bars.slice(from, cur + 1);
    const prices = [...seen.flatMap((b) => [b.h * 1000, b.l * 1000]), ...levels];
    const hi = Math.max(...prices), lo = Math.min(...prices), maxVolume = Math.max(1, ...seen.map((b) => b.v));
    const x = (i: number) => padLeft + (i - from + 0.5) * g;
    const y = (p: number) => top + ((hi - p) / (hi - lo || 1)) * (height - top - volume - (full ? 40 : 78));
    const body = Math.max(2, g * 0.66), base = height - 8;
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block">
        {Array.from({ length: rules.rounds + 1 }, (_, r) => {
          const at = x(roundStart(rules, r)) + g / 2;
          if (at <= padLeft || roundStart(rules, r) - from >= n) return null;
          return (
            <g key={r}>
              <path d={`M${at} ${top - 22}V${base}`} className="stroke-line-strong" strokeDasharray="2 6" />
              {full && r < rules.rounds && (
                <text x={at + (rules.roundBars * g) / 2} y={top - 28} textAnchor="middle" className="fill-muted tabular-nums" fontSize={small ? 11 : 13}>{small ? r + 1 : `Hiệp ${r + 1}`}</text>
              )}
            </g>
          );
        })}
        {seen.map((b, k) => {
          const i = from + k, up = b.c >= b.o, topY = y(Math.max(b.o, b.c) * 1000), h = Math.max(1.5, y(Math.min(b.o, b.c) * 1000) - topY), v = (b.v / maxVolume) * volume;
          return (
            <g key={i} className={up ? "fill-pos stroke-pos" : "fill-neg stroke-neg"}>
              <path d={`M${x(i)} ${y(b.h * 1000)}V${y(b.l * 1000)}`} strokeWidth={1.5} />
              <rect x={x(i) - body / 2} y={topY} width={body} height={h} rx={1} stroke="none" />
              <rect x={x(i) - body / 2} y={base - v} width={body} height={v} opacity={0.35} stroke="none" />
            </g>
          );
        })}
        {draw({ x, y, bar: g, width, height, top, ground: height - volume - 14, small })}
      </svg>
    );
  }
}
