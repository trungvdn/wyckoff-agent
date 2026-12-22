"use client";

// Chu kỳ trước đó của bước Bối cảnh: đường giá đóng cửa qua vài nền gần nhất, mỗi nền là một khung có số thứ tự và tên.
// Bấm một khung (hoặc một dòng ở khung đọc) để làm nổi chặng đó. Dùng đường giá thay nến vì có thể dài hơn 600 phiên.
import { useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtInt, fmtPrice } from "@/lib/format";
import type { Chapter, History, Lean } from "@/lib/reading";
import { AXIS, C, Label, priceTicks, useWidth } from "./ReadingChart";

const TONE: Record<Lean, string> = { "-1": C.neg, 0: C.attn, 1: C.pos };

export function HistoryChart({ symbol, history, active, onPick }: { symbol: string; history: History; active: number | null; onPick: (k: number | null) => void }) {
  const { ref, width: w } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const { bars, rows, trend } = history, n = bars.length;
  const h = w < 560 ? 400 : w < 800 ? 580 : 680, pw = w - AXIS, bw = pw / (n + 2);
  const at = (clientX: number) => Math.max(0, Math.min(n - 1, Math.round((clientX - (ref.current?.getBoundingClientRect().left ?? 0)) / bw - 0.5)));
  const chapterAt = (i: number) => {
    const k = rows.findIndex((r) => r.kind === "base" && i >= r.i0 && i <= r.i1);
    return k >= 0 ? k : rows.findIndex((r) => i >= r.i0 && i <= r.i1);
  };
  const shown = bars[hover ?? n - 1], over = hover == null ? -1 : chapterAt(hover);
  return (
    <div>
      <p className="m-0 flex h-5 gap-x-3 overflow-hidden text-xs whitespace-nowrap text-muted tabular-nums">
        <b className="font-medium text-fg">{fmtDate(shown[0])}</b>
        <span>Đóng <b className="font-medium text-fg">{fmtPrice(shown[1])}</b></span>
        {over >= 0 && <span className="truncate text-fg-2">{rows[over].name}</span>}
      </p>
      <div ref={ref} className="@container relative mt-1.5">
        <div className="h-[400px] cursor-pointer @min-[560px]:h-[580px] @min-[800px]:h-[680px]"
          onPointerMove={(e) => { if (w) setHover(at(e.clientX)); }} onPointerLeave={() => setHover(null)}
          onClick={(e) => { if (!w) return; const k = chapterAt(at(e.clientX)); onPick(k < 0 || k === active ? null : k); }}>
          {w === 0 ? <Skeleton className="h-full w-full rounded-md" /> : <Plot {...{ symbol, bars, rows, trend, active, hover, w, h, pw, bw }} />}
        </div>
      </div>
    </div>
  );
}

function Plot({ symbol, bars, rows, trend, active, hover, w, h, pw, bw }: Pick<History, "bars" | "rows" | "trend"> & { symbol: string; active: number | null; hover: number | null; w: number; h: number; pw: number; bw: number }) {
  const n = bars.length, bottom = h - 24, small = w < 560;
  const prices = [...bars.map((b) => b[1]), ...rows.flatMap((r) => (r.support != null && r.resistance != null ? [r.support, r.resistance] : [])), ...(trend.from != null && trend.i != null ? [trend.from] : [])];
  const lo0 = Math.min(...prices), hi0 = Math.max(...prices), pad = (hi0 - lo0) * 0.08 || 1, lo = lo0 - pad, hi = hi0 + pad;
  const X = (i: number) => (i + 0.5) * bw, Y = (p: number) => 6 + ((hi - p) / (hi - lo)) * (bottom - 12);
  const last = bars[n - 1][1];
  const line = (a: number, b: number) => bars.slice(a, b + 1).map((x, k) => `${X(a + k).toFixed(1)},${Y(x[1]).toFixed(1)}`).join(" ");
  const bases = rows.map((r, k) => ({ r, k })).filter((x): x is { r: Chapter & { support: number; resistance: number }; k: number } => x.r.support != null && x.r.resistance != null);
  // Nhãn nằm trên khung, chồng nhau thì dời lên; màn hẹp chỉ ghi số thứ tự, tên ở danh sách bên dưới
  const boxes: { x0: number; x1: number; y: number }[] = [];
  const labels = bases.map(({ r, k }) => {
    const text = small ? `${k + 1}` : `${k + 1}. ${r.name}`, half = text.length * 3.6 + 4;
    const x = Math.max(half, Math.min(pw - half, (X(r.i0) + X(r.i1)) / 2));
    const peak = Math.max(r.resistance, ...bars.slice(r.i0, r.i1 + 1).map((b) => b[1]));
    let y = Y(peak) - 9;
    while (y > 14 && boxes.some((q) => x - half < q.x1 && x + half > q.x0 && Math.abs(q.y - y) < 15)) y -= 15;
    boxes.push({ x0: x - half, x1: x + half, y });
    return { k, x, y: Math.max(13, y), text, fill: r.live ? C.fg : TONE[r.side] };
  });
  // Mốc thời gian: đầu mỗi quý, bỏ bớt khi chật
  const marks: { x: number; text: string }[] = [];
  bars.forEach(([t], i) => {
    const m = Number(t.slice(5, 7)), prev = i ? Number(bars[i - 1][0].slice(5, 7)) : m;
    if (m !== prev && m % 3 === 1 && X(i) > 26 && X(i) < pw - 26 && X(i) - (marks[marks.length - 1]?.x ?? -99) > 58) marks.push({ x: X(i), text: `T${m}/${t.slice(0, 4)}` });
  });
  const sel = active == null ? null : rows[active];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" className="block tabular-nums"
      aria-label={`Biểu đồ giá đóng cửa của ${symbol} qua ${fmtInt(bases.length)} nền, từ ${fmtDate(bars[0][0])} tới ${fmtDate(bars[n - 1][0])}. ${trend.text}`}>
      {priceTicks(lo, hi).map((p) => (
        <g key={p}>
          <line x1={0} x2={pw} y1={Y(p)} y2={Y(p)} stroke={C.grid} />
          {Math.abs(Y(p) - Y(last)) > 16 && Y(p) > 8 && <text x={pw + 8} y={Y(p) + 4} fontSize={11} fill={C.muted}>{fmtPrice(p)}</text>}
        </g>
      ))}
      {bases.map(({ r, k }) => (
        <rect key={k} x={X(r.i0)} y={Y(r.resistance)} width={Math.max(2, X(r.i1) - X(r.i0))} height={Math.max(2, Y(r.support) - Y(r.resistance))} rx={3}
          fill={r.live ? C.fg : TONE[r.side]} fillOpacity={k === active ? 0.3 : 0.12} stroke={r.live ? C.fg : TONE[r.side]} strokeOpacity={k === active ? 1 : 0.5} />
      ))}
      {trend.i != null && trend.from != null && trend.way !== 0 && (
        <line x1={X(trend.i)} y1={Y(trend.from)} x2={X(rows.find((r) => r.kind === "base" && r.live)?.i0 ?? n - 1)} y2={Y(bars[rows.find((r) => r.kind === "base" && r.live)?.i0 ?? n - 1][1])}
          stroke={TONE[trend.way]} strokeWidth={1.6} strokeDasharray="6 5" />
      )}
      <polyline fill="none" stroke={C.fg} strokeWidth={1.4} strokeLinejoin="round" points={line(0, n - 1)} />
      {sel && <polyline fill="none" stroke={sel.live && sel.kind === "base" ? C.fg : TONE[sel.side]} strokeWidth={3} strokeLinejoin="round" points={line(sel.i0, sel.i1)} />}
      {labels.map((l) => <Label key={l.k} x={l.x} y={l.y} fill={l.fill}>{l.text}</Label>)}
      <rect x={pw + 2} y={Y(last) - 9} width={AXIS - 4} height={18} rx={3} fill={C.fg} />
      <text x={pw + AXIS / 2} y={Y(last) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.surface}>{fmtPrice(last)}</text>
      <line x1={0} x2={pw} y1={bottom} y2={bottom} stroke={C.line} />
      {marks.map((m) => <text key={m.x} x={m.x} y={h - 6} textAnchor="middle" fontSize={11} fill={C.faint}>{m.text}</text>)}
      {hover != null && <line x1={X(hover)} x2={X(hover)} y1={0} y2={bottom} stroke={C.faint} strokeDasharray="3 3" />}
    </svg>
  );
}
