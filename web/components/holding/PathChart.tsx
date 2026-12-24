"use client";

// Đường đi của một lần mua (Thử nắm giữ): mã, VN-Index cùng số tiền, vùng 8 trong 10 lần mua, mức lỗ chịu được. Số liệu đọc được
// bằng chữ ở danh sách cạnh hình (HoldingView).
import { useWidth } from "@/components/reading/ReadingChart";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtPctInt, fmtSignedPctInt } from "@/lib/format";
import { ticks } from "@/lib/holding";

const LEFT = 52, RIGHT = 58, TOP = 12, H = 250;
export const PATH_HEIGHT = TOP + H + 28;

export function PathChart({ label, path, index, band, lowAt, loss }: {
  label: string; path: number[]; index: number[] | null; band: [number, number, number][]; lowAt: number; loss: number;
}) {
  const { ref, width } = useWidth();
  const n = path.length - 1, all = [...path, ...(index ?? []), ...band.flatMap((b) => [b[1], b[2]]), -loss];
  const hi = Math.max(...all), lo = Math.min(...all), right = width - RIGHT;
  const x = (t: number) => LEFT + (t / n) * (right - LEFT), y = (v: number) => TOP + ((hi - v) / (hi - lo)) * H;
  const line = (a: number[]) => a.map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const end = path[n], indexEnd = index?.[n];
  return (
    <div ref={ref} style={{ height: PATH_HEIGHT }}>
      {width === 0 ? <Skeleton className="h-full w-full rounded-lg" /> : (
        <svg role="img" aria-label={label} width={width} height={PATH_HEIGHT} className="block text-xs tabular-nums select-none">
          {ticks(lo, hi, 5).map((t) => (
            <g key={t}>
              <line x1={LEFT} x2={right} y1={y(t)} y2={y(t)} stroke={t ? "var(--color-grid)" : "var(--color-line-strong)"} />
              <text x={LEFT - 8} y={y(t) + 4} textAnchor="end" className="fill-muted">{fmtSignedPctInt(t)}</text>
            </g>
          ))}
          {(width < 480 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((f) => <text key={f} x={x(n * f)} y={TOP + H + 20} textAnchor="middle" className="fill-muted">{f ? `phiên ${Math.round(n * f)}` : "mua"}</text>)}
          <path d={`${band.map((b, i) => `${i ? "L" : "M"}${x(b[0])} ${y(b[2])}`).join("")}${band.toReversed().map((b) => `L${x(b[0])} ${y(b[1])}`).join("")}Z`} fill="var(--color-market-rest)" opacity={0.13} />
          <line x1={LEFT} x2={right} y1={y(-loss)} y2={y(-loss)} stroke="var(--color-fg-2)" strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={LEFT + 6} y={y(-loss) + (y(-loss) + 18 > TOP + H ? -6 : 16)} className="fill-fg-2" stroke="var(--color-bg)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">Mức chịu được {fmtPctInt(loss)}</text>
          {index && <path d={line(index)} fill="none" stroke="var(--color-muted)" strokeWidth={2} strokeLinejoin="round" />}
          <path d={line(path)} fill="none" stroke="var(--color-market-rest)" strokeWidth={2} strokeLinejoin="round" />
          <circle cx={x(lowAt)} cy={y(path[lowAt])} r={4.5} fill="var(--color-neg)" stroke="var(--color-bg)" strokeWidth={2} />
          <text x={right + 7} y={y(end) + 4} className="fill-fg-2">{fmtSignedPctInt(end)}</text>
          {indexEnd != null && Math.abs(y(end) - y(indexEnd)) > 14 && <text x={right + 7} y={y(indexEnd) + 4} className="fill-muted">{fmtSignedPctInt(indexEnd)}</text>}
        </svg>
      )}
    </div>
  );
}
