"use client";

// Ngành so với VN-Index: trục ngang 60 phiên, trục dọc 20 phiên (điểm %), cỡ chấm theo GTGD phiên đã đóng, chọn hoặc rê một
// ngành thì hiện đường đi 15 phiên. Số từ `/api/market/structure` (`rotation`), GTGD từ `/api/market/breadth`.
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChange, fmtCompactVnd, fmtInt, fmtRatio, fmtSignedInt } from "@/lib/format";
import { SECTOR_STAGES_HREF } from "@/lib/market";
import type { MarketBreadth, MarketStructure, SectorRotationRow } from "@/lib/types";
import { Band, ChartTip, linePath, TipRow } from "./chartKit";
import { niceRange, PanelEmpty, PanelError, tone, useSize } from "./parts";
import type { Load } from "./useMarketData";

type Row = SectorRotationRow & { value: number | null; ratio: number | null; up: number; down: number };
const CORNERS = [
  { x: 0, y: 0, text: "Yếu 60 phiên, gần đây hồi" }, { x: 1, y: 0, text: "Mạnh cả hai khoảng" },
  { x: 0, y: 1, text: "Yếu cả hai khoảng" }, { x: 1, y: 1, text: "Mạnh 60 phiên, gần đây hụt" },
];

function RotationMap({ rows, active, onActive }: { rows: Row[]; active: string | null; onActive: (id: string | null) => void }) {
  const { ref, w: W } = useSize<HTMLDivElement>();
  const sm = W < 560;
  const H = sm ? 380 : 510;
  const m = { l: 40, r: 8, t: 10, b: 42 };
  const iw = Math.max(1, W - m.l - m.r);
  const ih = H - m.t - m.b;
  const xs = rows.map((r) => r.long);
  const ys = rows.map((r) => r.short);
  const x0 = Math.min(0, ...xs) - 3;
  const x1 = Math.max(0, ...xs) + 3;
  const y0 = Math.min(0, ...ys) - 2.5;
  const y1 = Math.max(0, ...ys) + 3.5;
  const X = (v: number) => m.l + ((v - x0) / (x1 - x0)) * iw;
  const Y = (v: number) => m.t + ((y1 - v) / (y1 - y0)) * ih;
  const maxVal = Math.max(1, ...rows.map((r) => r.value ?? 0));
  const R = (r: Row) => 4 + Math.sqrt((r.value ?? 0) / maxVal) * (sm ? 8 : 13);
  // Nhãn: thử bốn phía của chấm, bỏ nhãn nếu đè chấm hoặc nhãn khác (bảng bên cạnh có đủ tên)
  const boxes: number[][] = [];
  const labels = rows.flatMap((r) => {
    const x = X(r.long);
    const y = Y(r.short);
    const rr = R(r);
    const w = r.label.length * 6.6;
    const tries: [number, number, "start" | "end" | "middle"][] = [[x + rr + 5, y + 4, "start"], [x - rr - 5, y + 4, "end"], [x, y - rr - 6, "middle"], [x, y + rr + 14, "middle"]];
    for (const [tx, ty, anchor] of tries) {
      const left = anchor === "start" ? tx : anchor === "end" ? tx - w : tx - w / 2;
      const B = [left, ty - 11, left + w, ty + 3];
      if (B[0] < m.l || B[2] > W || B[1] < 28 || B[3] > m.t + ih - 22) continue;
      if (boxes.some((o) => B[0] < o[2] && B[2] > o[0] && B[1] < o[3] && B[3] > o[1])) continue;
      if (rows.some((o) => o !== r && X(o.long) + R(o) > B[0] && X(o.long) - R(o) < B[2] && Y(o.short) + R(o) > B[1] && Y(o.short) - R(o) < B[3])) continue;
      boxes.push(B);
      return [{ id: r.id, text: r.label, x: tx, y: ty, anchor }];
    }
    return [];
  });
  const cur = rows.find((r) => r.id === active) ?? null;
  // Hộp số đặt ngược phía đường đi để không che đường
  const tipLeft = cur ? cur.trail.reduce((a, [v]) => a + v, 0) / cur.trail.length > cur.long && X(cur.long) - R(cur) > 240 : false;
  return (
    <div ref={ref} className="relative min-w-0" style={{ height: H }} onPointerLeave={() => onActive(null)}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Bản đồ sức mạnh ngành so với VN-Index, số liệu từng ngành ở bảng bên cạnh" className="block text-xs tabular-nums">
          <defs><clipPath id="rotation-clip"><rect x={m.l} y={m.t} width={iw} height={ih} /></clipPath></defs>
          <rect x={X(0)} y={m.t} width={m.l + iw - X(0)} height={Y(0) - m.t} className="fill-surface" />
          <rect x={m.l} y={Y(0)} width={X(0) - m.l} height={m.t + ih - Y(0)} className="fill-surface" />
          {niceRange(x0, x1, sm ? 5 : 8).filter((v) => v > x0 && v < x1).map((v) => <text key={v} x={X(v)} y={m.t + ih + 18} textAnchor="middle" className="fill-muted">{fmtSignedInt(v)}</text>)}
          {niceRange(y0, y1, 6).filter((v) => v > y0 && v < y1).map((v) => <text key={v} x={m.l - 8} y={Y(v) + 4} textAnchor="end" className="fill-muted">{fmtSignedInt(v)}</text>)}
          <text x={m.l + iw} y={H - 4} textAnchor="end" className="fill-muted">{sm ? "Điểm % so VN-Index: ngang 60, dọc 20 phiên" : "So với VN-Index, điểm %: ngang 60 phiên, dọc 20 phiên"}</text>
          <line x1={X(0)} x2={X(0)} y1={m.t} y2={m.t + ih} className="stroke-line-strong" />
          <line x1={m.l} x2={m.l + iw} y1={Y(0)} y2={Y(0)} className="stroke-line-strong" />
          {!sm && CORNERS.map((c) => <text key={c.text} x={c.x ? m.l + iw - 10 : m.l + 10} y={c.y ? m.t + ih - 10 : m.t + 19} textAnchor={c.x ? "end" : "start"} className="fill-muted">{c.text}</text>)}
          {cur && <path d={linePath(cur.trail.map(([a, b]) => [X(a), Y(b)] as const))} fill="none" strokeWidth={2} strokeDasharray="3 4" clipPath="url(#rotation-clip)" className="stroke-market-rest-fg" />}
          {rows.map((r) => (
            <circle key={r.id} cx={X(r.long)} cy={Y(r.short)} r={R(r)} strokeWidth={2} opacity={!active || r.id === active ? 1 : 0.18}
              onPointerEnter={() => onActive(r.id)} onClick={() => onActive(r.id)} className="cursor-pointer fill-market-rest stroke-bg transition-opacity duration-150" />
          ))}
          {labels.map((l) => <text key={l.id} x={l.x} y={l.y} textAnchor={l.anchor} opacity={!active || l.id === active ? 1 : 0.25} className="pointer-events-none fill-fg-2 font-medium">{l.text}</text>)}
        </svg>
      )}
      {cur && W > 0 && (
        <ChartTip x={tipLeft ? X(cur.long) - R(cur) - 244 : X(cur.long) + R(cur)} y={Math.min(H - 130, Y(cur.short) - 30)} w={W}>
          <span className="font-semibold text-fg">{cur.label}</span>
          <TipRow label="60 phiên" value={`${fmtChange(cur.long)} điểm %`} className={tone(cur.long)} />
          <TipRow label="20 phiên" value={`${fmtChange(cur.short)} điểm %`} className={tone(cur.short)} />
          <TipRow label="Phiên cuối" value={`${fmtInt(cur.up)} tăng, ${fmtInt(cur.down)} giảm`} />
        </ChartTip>
      )}
    </div>
  );
}

export function SectorRotation({ structure, breadth, tag, onRetry }: {
  structure: Load<MarketStructure>; breadth: MarketBreadth | null; tag: ReactNode; onRetry: () => void;
}) {
  const [active, setActive] = useState<string | null>(null);
  const rows = useMemo<Row[]>(() => {
    const by = new Map((breadth?.sectors ?? []).map((s) => [s.id, s]));
    return (structure.data?.rotation ?? []).map((r) => {
      const s = by.get(r.id);
      return { ...r, value: s?.value ?? null, ratio: s?.value_ratio ?? null, up: s?.up ?? 0, down: s?.down ?? 0 };
    }).sort((a, b) => b.long - a.long);
  }, [structure.data, breadth]);
  const strong = rows.filter((r) => r.long > 0 && r.short > 0).length;
  return (
    <Band id="nganh" tag={tag}
      title={rows.length ? `${strong ? fmtInt(strong) : "Không có ngành nào"} trong ${fmtInt(rows.length)} ngành khỏe hơn VN-Index ở cả 60 và 20 phiên` : "Ngành so với VN-Index"}
      lead="Bên phải là ngành khỏe hơn VN-Index trong 60 phiên, phía trên là khỏe hơn trong 20 phiên gần đây. Chọn một ngành để xem đường đi 15 phiên vừa qua."
      aside={<Link href={SECTOR_STAGES_HREF} className="inline-flex min-h-10 items-center text-[13px] font-semibold text-fg-2 underline underline-offset-4 hover:text-fg">Giai đoạn Wyckoff theo ngành</Link>}>
      {structure.error && !structure.data ? <PanelError message={structure.error} onRetry={onRetry} />
        : structure.loading && !rows.length ? <Skeleton className="h-[510px]" />
        : !rows.length ? <PanelEmpty>Chưa đủ lịch sử giá để so các ngành.</PanelEmpty> : (
          <div className="grid grid-cols-1 items-start gap-8 wide:grid-cols-[minmax(0,1fr)_450px] wide:gap-11">
            <RotationMap rows={rows} active={active} onActive={setActive} />
            <div role="region" aria-label="Bảng sức mạnh ngành" tabIndex={0} className="max-h-[476px] overflow-x-hidden overflow-y-auto pr-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-pos" onPointerLeave={() => setActive(null)}>
              <table className="w-full border-collapse text-sm tabular-nums">
                <thead className="sticky top-0 z-10 bg-bg text-[13px] text-muted">
                  <tr>
                    <th scope="col" className="px-1.5 pb-2 text-left font-medium">Ngành</th>
                    <th scope="col" className="px-1.5 pb-2 text-right font-medium whitespace-nowrap">60 phiên</th>
                    <th scope="col" className="px-1.5 pb-2 text-right font-medium whitespace-nowrap">20 phiên</th>
                    <th scope="col" className="px-1.5 pb-2 text-right font-medium whitespace-nowrap max-sm:hidden">GTGD</th>
                    <th scope="col" className="px-1.5 pb-2 text-right font-medium whitespace-nowrap max-sm:hidden">So TB20</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} onPointerEnter={() => setActive(r.id)} onClick={() => setActive(r.id)} className={cx("h-[33px] border-t border-line transition-colors duration-100", active === r.id && "bg-raised")}>
                      <td className="max-w-[136px] truncate px-1.5 max-sm:max-w-[190px] text-fg" title={r.label}>
                        <button type="button" aria-pressed={active === r.id} onFocus={() => setActive(r.id)} onClick={() => setActive(r.id)} className="w-full cursor-pointer truncate rounded text-left focus-visible:outline-2 focus-visible:outline-pos">{r.label}</button>
                      </td>
                      <td className={cx("px-1.5 text-right", tone(r.long))}>{fmtChange(r.long)}</td>
                      <td className={cx("px-1.5 text-right", tone(r.short))}>{fmtChange(r.short)}</td>
                      <td className="px-1.5 text-right whitespace-nowrap text-fg-2 max-sm:hidden">{fmtCompactVnd(r.value)}</td>
                      <td className="px-1.5 text-right text-fg-2 max-sm:hidden">{r.ratio == null ? "—" : `${fmtRatio(r.ratio)}×`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
    </Band>
  );
}
