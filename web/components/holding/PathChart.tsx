"use client";

// Diễn biến của một lần mua (Thử nắm giữ, mockup 29/12/2026): mã, VN-Index cùng số tiền, vùng giữa 80% số lần mua, ngưỡng lỗ. Số liệu đọc
// được bằng chữ ở danh sách cạnh hình (HoldingView).
import { useWidth } from "@/components/reading/ReadingChart";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt, fmtRate } from "@/lib/format";
import { ticks } from "@/lib/holding";
import css from "./Holding.module.css";

const LEFT = 46, RIGHT = 18, TOP = 12, H = 166;
export const PATH_HEIGHT = 207;

export function PathChart({ label, path, index, band, loss }: { label: string; path: number[]; index: number[] | null; band: [number, number, number][]; loss: number }) {
  const { ref, width } = useWidth();
  const n = path.length - 1, all = [-loss, ...path, ...(index ?? []), ...band.flatMap((b) => [b[1], b[2]])];
  const hi = Math.max(...all), lo = Math.min(...all), right = width - RIGHT;
  const x = (t: number) => LEFT + (t / n) * (right - LEFT), y = (v: number) => TOP + ((hi - v) / (hi - lo)) * H;
  const curve = (a: number[], color: string) => (
    <>
      <path d={a.map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join("")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      <circle cx={x(n)} cy={y(a[n])} r={4} fill={color} stroke="var(--color-bg)" strokeWidth={2} />
    </>
  );
  return (
    <div ref={ref} className={css.path} style={{ height: PATH_HEIGHT }}>
      {width === 0 ? <Skeleton className="h-full w-full rounded-lg" /> : (
        <svg role="img" aria-label={label} width={width} height={PATH_HEIGHT}>
          {ticks(lo, hi, 5).map((t) => <g key={t}><path d={`M${LEFT} ${y(t)}H${right}`} stroke="var(--l)" /><text x={40} y={y(t) + 4} textAnchor="end">{fmtRate(t)}</text></g>)}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => <text key={f} x={x(n * f)} y={200} textAnchor="middle">{f ? fmtInt(n * f) : "Mua"}</text>)}
          <path d={`${band.map((b, i) => `${i ? "L" : "M"}${x(b[0])} ${y(b[2])}`).join("")}${band.toReversed().map((b) => `L${x(b[0])} ${y(b[1])}`).join("")}Z`} fill="var(--color-pro-blue)" opacity={0.11} />
          <path d={`M${LEFT} ${y(-loss)}H${right}`} stroke="var(--color-pro)" strokeDasharray="5 4" />
          {index && curve(index, "var(--m)")}
          {curve(path, "var(--color-pro-blue)")}
        </svg>
      )}
    </div>
  );
}
