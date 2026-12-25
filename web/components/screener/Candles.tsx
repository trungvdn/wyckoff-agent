// Nến vẽ bằng ba nhóm nét (tăng, giảm, đứng giá) thay vì từng nến một: lưới 50 mã x 70 nến vẫn nhẹ. Chỉ tính hình, không có số.
import type { ScanCandles } from "@/lib/types";

export interface CandleShape {
  /** Nến đầu tiên được vẽ, trong mảng của `ScanCandles` */
  from: number;
  n: number;
  lo: number;
  hi: number;
  step: number;
  y: (v: number) => number;
  groups: { tone: string; wick: string; body: string }[];
}

/** `last`: số nến cuối cùng được vẽ. `extra`: các mức giá phải nằm trong khung (mức xác nhận, vô hiệu). */
export function candleShape(c: ScanCandles, last: number, w: number, h: number, pad: number, extra: number[] = []): CandleShape {
  const from = Math.max(0, c.t.length - last), n = c.t.length - from;
  const hi = Math.max(...c.h.slice(from), ...extra), lo = Math.min(...c.l.slice(from), ...extra);
  const y = (v: number) => pad + ((hi - v) / (hi - lo || 1)) * (h - 2 * pad);
  // Mã mới niêm yết có ít nến: giữ bề rộng nến như mã đủ nến, dồn về bên trái
  const step = w / Math.max(n, last / 2);
  const groups = [
    { tone: "fill-pos stroke-pos", wick: "", body: "" },
    { tone: "fill-neg stroke-neg", wick: "", body: "" },
    { tone: "fill-ref stroke-ref", wick: "", body: "" },
  ];
  for (let i = from; i < c.t.length; i++) {
    const g = groups[c.c[i] > c.o[i] ? 0 : c.c[i] < c.o[i] ? 1 : 2];
    const x = (i - from) * step, top = y(Math.max(c.o[i], c.c[i])), bodyH = Math.max(1, y(Math.min(c.o[i], c.c[i])) - top);
    g.wick += `M${(x + step / 2).toFixed(1)} ${y(c.h[i]).toFixed(1)}V${y(c.l[i]).toFixed(1)}`;
    g.body += `M${(x + step * 0.17).toFixed(1)} ${top.toFixed(1)}h${(step * 0.66).toFixed(1)}v${bodyH.toFixed(1)}h${(-step * 0.66).toFixed(1)}z`;
  }
  return { from, n, lo, hi, step, y, groups };
}

export function CandlePaths({ shape }: { shape: CandleShape }) {
  return shape.groups.map((g) => g.wick && (
    <g key={g.tone} className={g.tone}>
      <path d={g.wick} fill="none" vectorEffect="non-scaling-stroke" />
      <path d={g.body} stroke="none" />
    </g>
  ));
}
