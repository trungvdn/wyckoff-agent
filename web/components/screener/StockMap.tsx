"use client";

// Bản đồ: mỗi chấm là một mã theo hai trục người dùng chọn. Mã khớp bộ lọc có màu giai đoạn, cỡ theo GTGD; mã không khớp là chấm mờ. Rê để
// xem, bấm mở khung xem nhanh, kéo chuột để khoanh vùng rồi lọc theo vùng đó (đặt đúng hai điều kiện khoảng, hoàn tác được).
// Vị trí chỉ là số liệu của từng mã, không có nghĩa tốt hay xấu.
import { memo, useMemo, useState } from "react";
import { shortName } from "@/components/paper/board/boardModel";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { FIELDS, FIELD_IDS, axisTicks, isActive, matches, numValue, regionCond, scaleOf, withRanges, type FilterContext, type Filters, type RangeCond, type RangeId } from "@/lib/screener";
import { placeLabels } from "@/lib/screenerHistory";
import { condText, fieldLabel, signedValue, tickText, zeroText, type TextContext } from "@/lib/screenerText";
import type { ScanRow, StageGroup } from "@/lib/types";
import { useSize } from "./useSize";
import { useStored } from "./useStored";

const RANGE_IDS = FIELD_IDS.filter((id): id is RangeId => FIELDS[id].type === "range");
const PAD = { l: 52, r: 18, t: 14, b: 38 };
const FILL: Record<StageGroup, string> = {
  Accumulation: "fill-event", "Re-accumulation": "fill-event", Markup: "fill-pos", Distribution: "fill-stage-dist", "Re-distribution": "fill-stage-dist", Markdown: "fill-neg", unclear: "fill-muted",
};
const LEGEND: { cls: string; label: string }[] = [
  { cls: "bg-event", label: "Tích lũy" }, { cls: "bg-pos", label: "Tăng giá" }, { cls: "bg-stage-dist", label: "Phân phối" }, { cls: "bg-neg", label: "Giảm giá" }, { cls: "bg-muted", label: "Chưa rõ" },
];

interface Dot { r: ScanRow; symbol: string; x: number; y: number; size: number; on: boolean }
interface Region { x0: number; y0: number; x1: number; y1: number }

const Dots = memo(function Dots({ dots, right }: { dots: Dot[]; right: number }) {
  const labels = useMemo(() => placeLabels(dots.filter((d) => d.on).slice(0, 60).map((d) => ({ symbol: d.symbol, x: d.x, y: d.y, r: d.size })), right), [dots, right]);
  // Chấm mờ vẽ trước; trong mã khớp, chấm lớn vẽ trước để không che chấm nhỏ
  return (
    <>
      {dots.map((d) => !d.on && <circle key={d.symbol} cx={d.x} cy={d.y} r="2.5" className="fill-faint/40" />)}
      {dots.map((d) => d.on && <circle key={d.symbol} data-dot={d.symbol} cx={d.x} cy={d.y} r={d.size} className={cx(FILL[d.r.stage_group] ?? FILL.unclear, "stroke-surface")} strokeWidth={d.size > 6 ? 2 : 1} fillOpacity="0.88" />)}
      {labels.map((l) => <text key={l.symbol} x={l.x} y={l.y} strokeWidth="3" className="fill-fg stroke-surface text-xs font-semibold [paint-order:stroke]">{l.symbol}</text>)}
    </>
  );
});

function AxisSelect({ label, value, other, text, onChange }: { label: string; value: RangeId; other: RangeId; text: TextContext; onChange: (id: RangeId) => void }) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-[13px] text-muted max-sm:w-full">
      <span className="flex-none max-sm:w-[74px]">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as RangeId)}
        className="h-8 min-w-0 rounded-md border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-attn max-sm:h-11 max-sm:flex-1 max-sm:text-base sm:w-[212px] sm:max-wide:w-[180px]">
        {RANGE_IDS.map((id) => <option key={id} value={id} disabled={id === other}>{fieldLabel(id, text)}</option>)}
      </select>
    </label>
  );
}

export function StockMap({ rows, matched, filters, ctx, text, selected, onOpen, onRegion, className }: {
  /** Mọi mã đã quét */
  rows: ScanRow[];
  /** Mã khớp bộ lọc */
  matched: ScanRow[];
  filters: Filters;
  ctx: FilterContext;
  text: TextContext;
  selected: string | null;
  onOpen: (symbol: string, keyboard: boolean) => void;
  onRegion: (next: Filters) => void;
  className?: string;
}) {
  const [ax, setAx] = useStored("wyckoff_screener_map_x", RANGE_IDS, "rs60");
  const [ay, setAy] = useStored("wyckoff_screener_map_y", RANGE_IDS, "sma_fast_pct");
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [over, setOver] = useState<string | null>(null);
  // Vùng đang kéo hoặc đã khoanh; đổi trục, đổi bộ lọc thì bỏ (so khóa lúc vẽ)
  const viewKey = `${ax}|${ay}|${JSON.stringify(filters)}|${w}x${h}|${rows[0]?.symbol ?? ""}${rows.length}`;
  const [drag, setDrag] = useState<{ key: string; region: Region; done: boolean } | null>(null);
  const area = drag?.key === viewKey ? drag : null;

  const right = w - PAD.r, bottom = h - PAD.b;
  const scale = useMemo(() => {
    const sx = scaleOf(FIELDS[ax]), sy = scaleOf(FIELDS[ay]);
    return { x: (v: number) => PAD.l + sx.pos(v) * (w - PAD.l - PAD.r), y: (v: number) => h - PAD.b - sy.pos(v) * (h - PAD.t - PAD.b) };
  }, [ax, ay, w, h]);
  const dots = useMemo<Dot[]>(() => {
    if (!w || !h) return [];
    const on = new Set(matched.map((r) => r.symbol));
    return rows.flatMap((r) => {
      const vx = numValue(r, ax), vy = numValue(r, ay);
      if (vx == null || vy == null) return [];
      const hit = on.has(r.symbol);
      return [{ r, symbol: r.symbol, x: scale.x(vx), y: scale.y(vy), on: hit, size: hit ? Math.max(4, Math.min(14, 3 + Math.sqrt(r.value20) * 0.5)) : 2.5 }];
    }).sort((a, b) => Number(a.on) - Number(b.on) || b.size - a.size);
  }, [rows, matched, ax, ay, w, h, scale]);
  const missing = matched.length - dots.filter((d) => d.on).length;

  const at = (e: { clientX: number; clientY: number }, box: DOMRect) => ({ x: e.clientX - box.left, y: e.clientY - box.top });
  const clamp = (p: { x: number; y: number }) => ({ x: Math.min(right, Math.max(PAD.l, p.x)), y: Math.min(bottom, Math.max(PAD.t, p.y)) });
  function hit(p: { x: number; y: number }, reach: number): Dot | null {
    let best: Dot | null = null, bestGap = reach;
    for (const d of dots) {
      const gap = Math.hypot(d.x - p.x, d.y - p.y) - d.size - (d.on ? 4 : 0);   // ưu tiên mã khớp khi hai chấm sát nhau
      if (gap < bestGap) { bestGap = gap; best = d; }
    }
    return best;
  }

  // Ngón tay thì vuốt là cuộn trang, chỉ chạm mới chọn mã: khoanh vùng cần chuột hoặc bút
  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || e.pointerType === "touch") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = clamp(at(e, e.currentTarget.getBoundingClientRect()));
    setDrag({ key: viewKey, region: { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, done: false });
  }
  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const p = at(e, e.currentTarget.getBoundingClientRect());
    if (area && !area.done) {
      const q = clamp(p);
      setDrag({ ...area, region: { ...area.region, x1: q.x, y1: q.y } });
      return;
    }
    if (e.pointerType !== "touch") setOver(hit(p, 4)?.symbol ?? null);
  }
  function onPointerUp() {
    if (!area || area.done) return;
    const { x0, y0, x1, y1 } = area.region;
    setOver(null);
    setDrag(Math.abs(x1 - x0) < 8 || Math.abs(y1 - y0) < 8 ? null : { ...area, done: true });
  }
  function onClick(e: React.MouseEvent<SVGSVGElement>) {
    if (area) return;     // vừa kéo xong một vùng
    const found = hit(at(e, e.currentTarget.getBoundingClientRect()), (e.nativeEvent as PointerEvent).pointerType === "touch" ? 14 : 4);
    if (found) onOpen(found.symbol, false);
  }

  const box = area && { x: Math.min(area.region.x0, area.region.x1), y: Math.min(area.region.y0, area.region.y1), w: Math.abs(area.region.x1 - area.region.x0), h: Math.abs(area.region.y1 - area.region.y0) };
  const picked = useMemo(() => {
    if (!area?.done) return null;
    const { x0, x1, y0, y1 } = area.region, px = (x: number) => (x - PAD.l) / (right - PAD.l), py = (y: number) => (bottom - y) / (bottom - PAD.t);
    const ranges: RangeCond[] = [regionCond(ax, px(Math.min(x0, x1)), px(Math.max(x0, x1))), regionCond(ay, py(Math.max(y0, y1)), py(Math.min(y0, y1)))];
    const next = withRanges(filters, ranges);
    return { ranges, next, n: rows.filter((r) => matches(r, next, ctx)).length };
  }, [area, ax, ay, right, bottom, filters, rows, ctx]);

  const tip = area ? null : dots.find((d) => d.symbol === over) ?? null;
  const ring = dots.find((d) => d.symbol === selected);
  const [fx, fy] = [FIELDS[ax], FIELDS[ay]];
  const zx = zeroText(ax, text), zy = zeroText(ay, text);
  return (
    <div className={cx("flex flex-col", className)}>
      <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-2.5 pb-1">
        <AxisSelect label="Trục ngang" value={ax} other={ay} text={text} onChange={setAx} />
        <AxisSelect label="Trục dọc" value={ay} other={ax} text={text} onChange={setAy} />
        <ul aria-label="Màu chấm theo giai đoạn" className="m-0 ml-auto flex list-none flex-wrap gap-x-3.5 gap-y-1 p-0 text-xs text-muted max-xl:ml-0">
          {LEGEND.map((l) => <li key={l.label} className="flex items-center gap-1.5 whitespace-nowrap"><span aria-hidden="true" className={cx("size-[7px] rounded-full", l.cls)} />{l.label}</li>)}
        </ul>
      </div>
      <div ref={ref} className="relative min-h-0 flex-1 overflow-hidden">
        {w > 0 && h > 0 && (
          <svg width={w} height={h} role="img" className={cx("block touch-pan-y text-[11.5px] tabular-nums select-none", tip ? "cursor-pointer" : "cursor-crosshair")}
            aria-label={`Bản đồ ${matched.length} mã khớp trên ${rows.length} mã, trục ngang ${fieldLabel(ax, text)}, trục dọc ${fieldLabel(ay, text)}. Xem dạng bảng để đọc từng mã.`}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setDrag(null)} onPointerLeave={() => setOver(null)} onClick={onClick}>
            {axisTicks(fx).map((v) => (
              <g key={v}>
                <line x1={scale.x(v)} x2={scale.x(v)} y1={PAD.t} y2={bottom} className="stroke-grid" />
                <text x={scale.x(v)} y={bottom + 16} textAnchor="middle" className="fill-muted">{tickText(ax, v)}</text>
              </g>
            ))}
            {axisTicks(fy).map((v) => (
              <g key={v}>
                <line x1={PAD.l} x2={right} y1={scale.y(v)} y2={scale.y(v)} className="stroke-grid" />
                <text x={PAD.l - 7} y={scale.y(v) + 4} textAnchor="end" className="fill-muted">{tickText(ay, v)}</text>
              </g>
            ))}
            {fx.zero && <line x1={scale.x(0)} x2={scale.x(0)} y1={PAD.t} y2={bottom} className="stroke-muted" strokeDasharray="6 4" strokeWidth="1.5" />}
            {fy.zero && <line x1={PAD.l} x2={right} y1={scale.y(0)} y2={scale.y(0)} className="stroke-muted" strokeDasharray="6 4" strokeWidth="1.5" />}
            <text x={(PAD.l + right) / 2} y={h - 6} textAnchor="middle" className="fill-muted">{fieldLabel(ax, text)}</text>
            <text transform={`translate(12 ${(PAD.t + bottom) / 2}) rotate(-90)`} textAnchor="middle" className="fill-muted">{fieldLabel(ay, text)}</text>
            <Dots dots={dots} right={right} />
            {fx.zero && zx && <text x={scale.x(0) + 6} y={PAD.t + 10} className="fill-muted stroke-surface [paint-order:stroke]" strokeWidth="3">{zx}</text>}
            {fy.zero && zy && <text x={PAD.l + 4} y={scale.y(0) - 6} className="fill-muted stroke-surface [paint-order:stroke]" strokeWidth="3">{zy}</text>}
            {ring && <circle cx={ring.x} cy={ring.y} r={ring.size + 4} fill="none" className="stroke-fg" strokeWidth="2" />}
            {tip && <circle cx={tip.x} cy={tip.y} r={tip.size + 2} fill="none" className="stroke-fg-2" strokeWidth="1.5" />}
            {box && <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="3" className="fill-attn/12 stroke-attn" strokeWidth="1.5" />}
          </svg>
        )}
        {tip && (
          <div aria-hidden="true" className="pointer-events-none absolute z-10 w-56 rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs leading-relaxed text-fg-2 tabular-nums shadow-lg"
            style={{ left: tip.x + 16 + 224 > w ? Math.max(4, tip.x - 16 - 224) : tip.x + 16, top: Math.min(Math.max(4, tip.y - 20), Math.max(4, h - 116)) }}>
            <span className="flex items-baseline gap-1.5"><b className="text-[13px] font-semibold text-fg">{tip.symbol}</b><span className="truncate text-muted">{shortName(tip.r.name)}</span></span>
            {([ax, ay] as const).map((id) => <span key={id} className="flex justify-between gap-2"><span className="truncate text-muted">{fieldLabel(id, text)}</span><span className="flex-none">{signedValue(id, numValue(tip.r, id) ?? 0)}</span></span>)}
            <span className="block truncate">{tip.r.stage}</span>
            {!tip.on && <span className="block text-muted">Không khớp bộ lọc</span>}
          </div>
        )}
        {picked && box && (
          <div role="group" aria-label="Vùng đã khoanh" className="absolute z-10 flex w-[228px] flex-col gap-2 rounded-lg border border-line-strong bg-raised p-3 text-xs text-muted tabular-nums shadow-lg"
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setDrag(null); } }}
            style={{ left: box.x + box.w + 10 + 228 < w ? box.x + box.w + 10 : Math.max(8, box.x - 238), top: Math.max(6, Math.min(h - 150, box.y)) }}>
            <b className="text-sm font-semibold text-fg">{fmtInt(picked.n)} mã trong vùng này</b>
            <span>{picked.ranges.filter(isActive).map((c) => <span key={c.id} className="block">{condText(c, text)}</span>)}</span>
            <div className="flex gap-2">
              <Button autoFocus onClick={() => { setDrag(null); onRegion(picked.next); }} className="h-9! flex-1 px-2! text-[13px]">Lọc theo vùng này</Button>
              <Button variant="ghost" onClick={() => setDrag(null)} className="h-9! px-3! text-[13px]">Bỏ</Button>
            </div>
          </div>
        )}
      </div>
      {missing > 0 && <p className="m-0 flex-none px-4 pb-1.5 text-xs text-muted tabular-nums">{fmtInt(missing)} mã khớp không có số ở một trong hai trục nên không nằm trên bản đồ.</p>}
    </div>
  );
}
