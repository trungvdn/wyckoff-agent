"use client";

// Hai cách xem thương vụ đã đóng của tab Lịch sử: đường đi % so với giá vốn từ lúc mua tới lúc bán, và lãi lỗ cộng dồn.
// Số do /api/paper/history tính; ở đây chỉ đặt tọa độ. Bảng Thương vụ là bản đọc được của cùng số liệu.
import { useState, type MouseEvent } from "react";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { fmtDate, fmtGrowth, fmtInt, fmtPct2, fmtPnl, fmtSignedMillions } from "@/lib/format";
import type { PaperReview, PaperTrade } from "@/lib/types";
import { Segmented, Title } from "../assets/parts";
import { markOf, niceTicks, polyline, realizedTone, useWidth } from "./parts";

type Mode = "path" | "total";
const MODES: { id: Mode; label: string }[] = [{ id: "path", label: "Từng thương vụ" }, { id: "total", label: "Cộng dồn" }];
type Tip = { x: number; y: number };
type PathTrade = PaperTrade & { path: number[] };

export function TradeChartCard({ r, hover, onHover, onOpen, dim }: {
  r: PaperReview; hover: number | null; onHover: (id: number | null) => void; onOpen: (id: number) => void; dim: boolean;
}) {
  const [mode, setMode] = useState<Mode>("path");
  const [ref, width] = useWidth<HTMLDivElement>();
  const height = width < 560 ? 280 : 340;
  const done = r.trades.filter((t) => t.sell_date);
  const drawn = done.filter((t): t is PathTrade => t.path != null && t.path.length > 1);
  const missing = done.length - drawn.length;
  return (
    <Card labelledBy="paper-trades-chart-h" className="gap-4 wide:col-span-8">
      <CardHeader className="items-start">
        <div className="min-w-0">
          <Title id="paper-trades-chart-h">{mode === "path" ? "Đường đi của từng thương vụ" : "Lãi lỗ cộng dồn"}</Title>
          <p className="m-0 text-[13px] text-muted">
            {mode === "path" ? "Lãi lỗ so với giá vốn theo giá đóng cửa, tính từ lúc mua" : "Tổng lãi lỗ đã chốt sau mỗi phiên có bán"}
          </p>
        </div>
        <Segmented label="Cách xem thương vụ" value={mode} onChange={setMode} options={MODES} />
      </CardHeader>
      <div ref={ref} className={cx("relative min-w-0 transition-opacity", dim && "opacity-60")} style={{ height }}>
        {width > 0 && (mode === "path"
          ? drawn.length
            ? <PathChart trades={drawn} width={width} height={height} hover={hover} onHover={onHover} onOpen={onOpen} />
            : <p className="m-0 grid h-full place-items-center text-center text-sm text-muted">Chưa có giá đóng cửa để vẽ các thương vụ của kỳ này.</p>
          : <TotalChart r={r} width={width} height={height} />)}
      </div>
      <div className="flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {mode === "path" ? (
          <>
            <Key cls="bg-pos">Kết thúc có lãi</Key><Key cls="bg-neg">Kết thúc lỗ</Key>
            <span>Bấm một đường để xem lại thương vụ</span>
            {missing > 0 && <span>{fmtInt(missing)} thương vụ không vẽ được vì thiếu giá hoặc giá cũ đã điều chỉnh quyền</span>}
          </>
        ) : <Key cls="bg-nav">Đã chốt, sau phí và thuế</Key>}
      </div>
    </Card>
  );
}

function Key({ cls, children }: { cls: string; children: string }) {
  return <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cx("h-0.5 w-4 rounded-full", cls)} />{children}</span>;
}

function TipBox({ at, width, children }: { at: Tip; width: number; children: React.ReactNode }) {
  const left = at.x > width / 2;
  return (
    <div role="status" className="pointer-events-none absolute z-10 rounded-lg border border-line-strong bg-raised px-3 py-2 text-[13px] whitespace-nowrap text-fg shadow-lg"
      style={{ top: Math.max(0, at.y - 20), ...(left ? { right: width - at.x + 14 } : { left: at.x + 14 }) }}>
      {children}
    </div>
  );
}

const pointer = (e: MouseEvent): Tip => {
  const box = (e.currentTarget.closest("svg") as SVGSVGElement).getBoundingClientRect();
  return { x: e.clientX - box.left, y: e.clientY - box.top };
};

function PathChart({ trades, width: W, height: H, hover, onHover, onOpen }: {
  trades: PathTrade[]; width: number; height: number; hover: number | null; onHover: (id: number | null) => void; onOpen: (id: number) => void;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [L, R, T, B] = [48, 48, 10, 30];
  const last = Math.max(4, ...trades.map((t) => t.path.length - 1));
  const lo = Math.min(-2, ...trades.map((t) => Math.min(...t.path)));
  const hi = Math.max(2, ...trades.map((t) => Math.max(...t.path)));
  const pad = (hi - lo) * 0.06;
  const x = (i: number) => L + (i / last) * (W - L - R);
  const y = (v: number) => T + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - T - B);
  const end = (t: PathTrade) => t.path[t.path.length - 1];
  // Chỉ ghi mã ở ba đường đáng chú ý (lãi nhất, lỗ nhất, giữ lâu nhất) để nhãn không đè nhau
  const pick = (f: (a: PathTrade, b: PathTrade) => boolean) => trades.reduce((a, b) => (f(b, a) ? b : a)).id;
  const named = new Set([pick((a, b) => end(a) > end(b)), pick((a, b) => end(a) < end(b)), pick((a, b) => a.path.length > b.path.length)]);
  const on = trades.find((t) => t.id === hover);
  const order = on ? [...trades.filter((t) => t !== on), on] : trades;      // đường đang chọn vẽ trên cùng
  const leave = () => { onHover(null); setTip(null); };
  return (
    <>
      <svg width={W} height={H} role="img" className="block"
        aria-label={`Đường đi lãi lỗ của ${trades.length} thương vụ theo số phiên giữ. Số liệu từng thương vụ ở bảng Thương vụ bên dưới.`}>
        {niceTicks(lo - pad, hi + pad).map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-faint" : "stroke-grid"} />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-xs tabular-nums">{fmtGrowth(v)}</text>
          </g>
        ))}
        {niceTicks(0, last).filter(Number.isInteger).map((v) => <text key={v} x={x(v)} y={H - 8} textAnchor="middle" className="fill-muted text-xs tabular-nums">{v}</text>)}
        <text x={W} y={H - 8} textAnchor="end" className="fill-muted text-xs">phiên</text>
        {order.map((t) => {
          const d = polyline(t.path.map((v, i) => [x(i), y(v)] as const));
          const tone = markOf(t.realized_vnd ?? 0);
          const lit = t === on;
          return (
            <g key={t.id} className={cx("cursor-pointer transition-opacity", on ? (lit ? "opacity-100" : "opacity-15") : trades.length > 40 ? "opacity-45" : "opacity-75")}
              onMouseEnter={(e) => { onHover(t.id); setTip(pointer(e)); }} onMouseMove={(e) => setTip(pointer(e))} onMouseLeave={leave} onClick={() => onOpen(t.id)}>
              <path d={d} fill="none" strokeWidth={lit ? 3 : 2} strokeLinejoin="round" className={tone.stroke} />
              <circle cx={x(t.path.length - 1)} cy={y(end(t))} r={4.5} strokeWidth={2} className={cx("stroke-surface", tone.fill)} />
              {(lit || named.has(t.id)) && (
                <text x={x(t.path.length - 1) + 9} y={y(end(t)) + 4} strokeWidth={4} paintOrder="stroke" className="fill-fg-2 stroke-surface font-mono text-xs font-semibold">{t.symbol}</text>
              )}
              <path d={d} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            </g>
          );
        })}
      </svg>
      {on && tip && (
        <TipBox at={tip} width={W}>
          <span className="font-mono font-semibold">{on.symbol}</span>, giữ {fmtInt(on.held)} phiên
          <br /><span className={cx("font-mono tabular-nums", realizedTone(on.realized_vnd))}>{fmtPnl(on.realized_vnd, on.realized_pct)}</span>
          <br /><span className="text-xs text-muted tabular-nums">{fmtDate(on.buy_date)} – {fmtDate(on.sell_date)}</span>
        </TipBox>
      )}
    </>
  );
}

function TotalChart({ r, width: W, height: H }: { r: PaperReview; width: number; height: number }) {
  const [hit, setHit] = useState<number | null>(null);
  const rows = r.cumulative;
  const [L, R, T, B] = [64, 12, 10, 30];
  const ms = (d: string) => Date.parse(d);
  const [t0, t1] = [ms(r.from), Math.max(ms(r.to), ms(r.from) + 86_400_000)];
  const lo = Math.min(0, ...rows.map((p) => p.total));
  const hi = Math.max(0, ...rows.map((p) => p.total));
  const pad = Math.max(hi - lo, 100_000) * 0.08;
  const x = (d: string) => L + ((ms(d) - t0) / (t1 - t0)) * (W - L - R);
  const y = (v: number) => T + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - T - B);
  const line = `M${L} ${y(0)}${rows.map((p) => `H${x(p.date).toFixed(1)}V${y(p.total).toFixed(1)}`).join("")}H${W - R}`;
  const marks = W < 560 ? 3 : 5;
  const days = Array.from({ length: marks }, (_, i) => new Date(t0 + ((t1 - t0) * i) / (marks - 1)).toISOString().slice(0, 10));
  const on = hit == null ? null : rows[hit];
  return (
    <>
      <svg width={W} height={H} role="group" className="block" aria-label={`Lãi lỗ đã chốt cộng dồn từ ${fmtDate(r.from)}, hiện ${fmtPnl(r.total.realized_vnd)}`}>
        {niceTicks(lo - pad, hi + pad).map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-faint" : "stroke-grid"} />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-xs tabular-nums">{fmtSignedMillions(v)}</text>
          </g>
        ))}
        {days.map((d, i) => <text key={i} x={x(d)} y={H - 8} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} className="fill-muted text-xs tabular-nums">{fmtDate(d).slice(0, 5)}</text>)}
        <path d={line} fill="none" strokeWidth={2} className="stroke-nav" />
        {rows.map((p, i) => (
          <g key={p.date} tabIndex={0} role="img" aria-label={`${fmtDate(p.date)}, phiên này ${fmtPnl(p.change)}, cộng dồn ${fmtPnl(p.total)}`} className="outline-none"
            onFocus={() => setHit(i)} onBlur={() => setHit(null)} onMouseEnter={() => setHit(i)} onMouseLeave={() => setHit(null)} onClick={() => setHit(i)}>
            <circle cx={x(p.date)} cy={y(p.total)} r={14} fill="transparent" />
            <circle cx={x(p.date)} cy={y(p.total)} r={i === hit ? 6 : 4.5} strokeWidth={2} className="fill-nav stroke-surface" />
          </g>
        ))}
      </svg>
      {on && (
        <TipBox at={{ x: x(on.date), y: y(on.total) }} width={W}>
          <span className="tabular-nums">{fmtDate(on.date)}</span>, bán <span className="font-mono">{on.symbols.join(", ")}</span>
          <br />Phiên này <span className={cx("font-mono tabular-nums", realizedTone(on.change))}>{fmtPnl(on.change)}</span>
          <br />Cộng dồn <span className={cx("font-mono tabular-nums", realizedTone(on.total))}>{fmtPnl(on.total)}</span>
        </TipBox>
      )}
    </>
  );
}

/** % ở mép cột Hành trình giá: đủ cho 80% số thương vụ, để một mã lỗ hay lãi quá sâu không ép các dòng khác thành một chấm. */
export function stripSpan(trades: PaperTrade[]): number {
  const far = trades.filter((t) => t.path).map((t) => Math.max(Math.abs(t.high_pct ?? 0), Math.abs(t.low_pct ?? 0))).sort((a, b) => a - b);
  return Math.max(5, far[Math.ceil(far.length * 0.8) - 1] ?? 0);
}

/**
 * Hành trình giá trong một dòng: vạch giữa là giá vốn, dải xám là khoảng giá đóng cửa đã đi qua khi giữ, chấm là lúc bán
 * (rỗng: đang giữ). `span` là % ở mép, chung cho cả bảng để các dòng so được với nhau; giá trị vượt mép thành mũi tên.
 */
export function PathStrip({ t, span }: { t: PaperTrade; span: number }) {
  const end = t.realized_pct ?? t.open_pct;
  if (!t.path || t.high_pct == null || t.low_pct == null || end == null) {
    return <span className="text-xs text-muted">{t.path_note === "adjusted" ? "Giá cũ đã điều chỉnh quyền" : "Chưa có giá đóng cửa"}</span>;
  }
  const x = (v: number) => 100 + Math.max(-1, Math.min(1, v / span)) * 92;
  const out = Math.abs(end) > span;
  const text = `Cao nhất ${fmtPct2(t.high_pct)}, thấp nhất ${fmtPct2(t.low_pct)}, ${t.sell_date ? "lúc bán" : "hiện tại"} ${fmtPct2(end)}`;
  const up = end > 0;
  const tone = markOf(end);
  return (
    <svg width={200} height={22} role="img" aria-label={text} className="block">
      <title>{text}</title>
      <line x1={x(t.low_pct)} x2={x(t.high_pct)} y1={11} y2={11} strokeWidth={6} strokeLinecap="round" className="stroke-line-strong" />
      <line x1={100} x2={100} y1={1} y2={21} className="stroke-faint" />
      <line x1={100} x2={x(end)} y1={11} y2={11} strokeWidth={2} className={tone.stroke} />
      {out ? <path d={up ? "M191 5l8 6-8 6z" : "M9 5l-8 6 8 6z"} className={tone.fill} />
        : <circle cx={x(end)} cy={11} r={4.5} strokeWidth={2} className={t.sell_date ? cx("stroke-surface", tone.fill) : cx("fill-surface", tone.stroke)} />}
    </svg>
  );
}
