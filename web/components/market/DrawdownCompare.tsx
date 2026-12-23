"use client";

// Đợt giảm hiện tại đặt cạnh các đợt giảm từ 10% trước đó của VN-Index, cùng tính từ ngày lập đỉnh (giá đóng cửa). Chỉ để so
// độ sâu, độ dài, không suy ra diễn biến sắp tới. Số từ `/api/market/structure` (`drawdowns`).
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChangePct, fmtDate, fmtDec1, fmtDec2, fmtInt } from "@/lib/format";
import type { MarketDrawdown, MarketStructure } from "@/lib/types";
import { Band, linePath } from "./chartKit";
import { niceRange, PanelEmpty, PanelError, useSize } from "./parts";
import type { Load } from "./useMarketData";

function DrawdownChart({ rows, active }: { rows: MarketDrawdown[]; active: string | null }) {
  const { ref, w: W } = useSize<HTMLDivElement>();
  const sm = W < 560;
  const H = sm ? 290 : 400;
  const m = { l: 46, r: 14, t: 10, b: 42 };
  const iw = Math.max(1, W - m.l - m.r);
  const ih = H - m.t - m.b;
  const span = Math.max(20, ...rows.map((r) => r.path.length - 1));
  const lo = Math.min(...rows.flatMap((r) => r.path)) * 1.06;
  const X = (i: number) => m.l + (i / span) * iw;
  const Y = (v: number) => m.t + ((3 - v) / (3 - lo)) * ih;
  const cur = rows.find((r) => !r.recovered) ?? null;
  const cut = rows.filter((r) => r !== cur && r.sessions > r.path.length - 1).sort((a, b) => b.path.at(-1)! - a.path.at(-1)!);
  return (
    <div ref={ref} style={{ height: H }} className="min-w-0">
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Các đợt giảm của VN-Index tính từ đỉnh, số liệu từng đợt ở bảng bên cạnh" className="block text-xs tabular-nums">
          {niceRange(lo, 0, 4).filter((v) => v >= lo && v <= 0).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={m.l + iw} y1={Y(v)} y2={Y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-grid"} />
              <text x={m.l - 9} y={Y(v) + 4} textAnchor="end" className="fill-muted">{fmtInt(v)}%</text>
            </g>
          ))}
          {niceRange(0, span, 5).filter((v) => v <= span).map((v) => <text key={v} x={X(v)} y={m.t + ih + 18} textAnchor="middle" className="fill-muted">{fmtInt(v)}</text>)}
          <text x={m.l + iw} y={H - 4} textAnchor="end" className="fill-muted">Số phiên kể từ đỉnh</text>
          {[...rows].sort((a, b) => Number(a === cur) - Number(b === cur)).map((r) => {
            const on = r === cur || r.peak === active;
            return <path key={r.peak} d={linePath(r.path.map((v, i) => [X(i), Y(v)] as const))} fill="none" strokeLinejoin="round" strokeWidth={on ? 3 : 1.5} opacity={on ? 1 : 0.5}
              className={r === cur ? "stroke-fg" : r.peak === active ? "stroke-market-rest" : "stroke-muted"} />;
          })}
          {cut.map((r, i) => <text key={r.peak} x={m.l + iw} y={Y(r.path.at(-1)!) + (i ? 18 : sm ? -24 : -10)} textAnchor="end" className="fill-muted">Đỉnh {r.peak.slice(0, 4)}</text>)}
          {cur && (
            <>
              <circle cx={X(cur.path.length - 1)} cy={Y(cur.path.at(-1)!)} r={5} strokeWidth={2} className="fill-fg stroke-bg" />
              <text x={X(cur.path.length - 1) + (X(cur.path.length - 1) > W - 160 ? -10 : 10)} y={Y(cur.path.at(-1)!) + (X(cur.path.length - 1) > W - 160 ? 22 : 5)}
                textAnchor={X(cur.path.length - 1) > W - 160 ? "end" : "start"} strokeWidth={5} strokeLinejoin="round" paintOrder="stroke" className="fill-fg stroke-bg text-sm font-semibold">Hiện tại {fmtDec1(cur.path.at(-1))}%</text>
            </>
          )}
        </svg>
      )}
    </div>
  );
}

export function DrawdownCompare({ structure, onRetry }: { structure: Load<MarketStructure>; onRetry: () => void }) {
  const [active, setActive] = useState<string | null>(null);
  const rows = structure.data?.drawdowns ?? [];
  const cur = rows.find((r) => !r.recovered) ?? null;
  return (
    <Band id="dot-giam"
      title={cur ? `Đợt giảm này đã dài ${fmtInt(cur.sessions)} phiên, có lúc mất ${fmtDec2(Math.abs(cur.depth_pct))}%` : rows.length ? "VN-Index không ở trong đợt giảm từ 10% nào" : "Các đợt giảm của VN-Index"}
      lead={`Mỗi đường là một lần VN-Index giảm từ 10% trở lên so với đỉnh${structure.data?.history_from ? `, từ ${fmtDate(structure.data.history_from)}` : ""}, theo giá đóng cửa. Các đợt trước chỉ để so độ sâu và độ dài, không cho biết đợt này sẽ đi tiếp thế nào.`}>
      {structure.error && !structure.data ? <PanelError message={structure.error} onRetry={onRetry} />
        : structure.loading && !structure.data ? <Skeleton className="h-[290px] sm:h-[400px]" />
        : !rows.length ? <PanelEmpty>Chưa có đợt giảm nào từ 10% trong dữ liệu.</PanelEmpty> : (
          <div className="grid grid-cols-1 items-start gap-8 wide:grid-cols-[minmax(0,1fr)_450px] wide:gap-11">
            <DrawdownChart rows={rows} active={active} />
            <table className="w-full border-collapse text-sm tabular-nums" onPointerLeave={() => setActive(null)}>
              <thead className="text-[13px] text-muted">
                <tr>
                  <th scope="col" className="px-2 pb-2 text-left align-bottom font-medium">Ngày lập đỉnh</th>
                  <th scope="col" className="px-2 pb-2 text-right align-bottom font-medium">Sâu nhất</th>
                  <th scope="col" className="px-2 pb-2 text-right align-bottom font-medium">Phiên tới đáy</th>
                  <th scope="col" className="px-2 pb-2 text-right align-bottom font-medium">Phiên từ đáy về đỉnh</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((r) => (
                  <tr key={r.peak} onPointerEnter={() => setActive(r.peak)} onClick={() => setActive(r.peak)}
                    className={cx("h-9 border-t border-line transition-colors duration-100", active === r.peak && "bg-raised", r === cur ? "font-semibold text-fg" : "text-fg-2")}>
                    <td className="px-2">
                      <button type="button" aria-pressed={active === r.peak} onFocus={() => setActive(r.peak)} onClick={() => setActive(r.peak)} className="w-full cursor-pointer rounded text-left focus-visible:outline-2 focus-visible:outline-pos">{fmtDate(r.peak)}</button>
                    </td>
                    <td className="px-2 text-right">{fmtChangePct(r.depth_pct)}</td>
                    <td className="px-2 text-right">{fmtInt(r.to_low)}</td>
                    <td className="px-2 text-right">{r.to_recover == null ? "Chưa về" : fmtInt(r.to_recover)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </Band>
  );
}
