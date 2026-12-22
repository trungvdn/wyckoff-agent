"use client";

// Biểu đồ của Hồ sơ Wyckoff: nến, nền, pha và một lớp chú giải theo bước đang đọc; khung dưới đổi theo bước (chỉ số, RS,
// khối lượng cộng dồn từng sóng, khối lượng). Vẽ SVG từ số liệu API, không tự tính chỉ báo. Công cụ vẽ, realtime nằm ở
// biểu đồ đầy đủ `/co-phieu/<mã>`.
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtDateShort, fmtInt, fmtPct, fmtPrice, fmtVolume } from "@/lib/format";
import type { ChartMode, SystemPlan, WyckoffReading } from "@/lib/reading";
import { indexName } from "./readingText";

export const C = {
  pos: "var(--color-pos)", neg: "var(--color-neg)", fg: "var(--color-fg)", muted: "var(--color-muted)", faint: "var(--color-faint)",
  line: "var(--color-line)", line2: "var(--color-line-strong)", grid: "var(--color-grid)", attn: "var(--color-attn)", event: "var(--color-event)",
  surface: "var(--color-surface)",
};
export const AXIS = 54;

interface Props {
  data: WyckoffReading; mode: ChartMode;
  /** nến đang đọc (bước 4) và sự kiện đang mở (bước 2), chỉ số trong `bars` */
  bar: number; eventBar: number | null; role: "buying" | "selling"; plan: SystemPlan | null;
  /** Tự đọc trước: chưa cho xem pha (đáp án bước 2) và mức xác nhận, vô hiệu */
  hidePhases: boolean; hideLevels: boolean;
  onPick: (i: number) => void;
}

/** Chữ trên nền nến: viền màu thẻ để đọc được khi đè lên nến */
export function Label({ x, y, fill, anchor = "middle", children }: { x: number; y: number; fill: string; anchor?: "start" | "middle" | "end"; children: ReactNode }) {
  return <text x={x} y={y} textAnchor={anchor} fontSize={12} fontWeight={600} fill={fill} stroke={C.surface} strokeWidth={5} paintOrder="stroke">{children}</text>;
}

export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/** Lưới giá: bước tròn 1, 2, 5 x 10^k, khoảng 4-6 vạch */
export function priceTicks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 6, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  return Array.from({ length: Math.floor(hi / step) - Math.ceil(lo / step) + 1 }, (_, k) => (Math.ceil(lo / step) + k) * step);
}

interface Geo { w: number; h: number; pw: number; h1: number; y0: number; h2: number; first: number; bw: number }

function geometry(w: number, n: number, mode: ChartMode): Geo {
  const small = w < 560;
  const h = small ? 400 : 580;
  const pw = w - AXIS;
  // Màn hẹp: bỏ bớt nến cũ cho nến còn lại đủ rộng, trừ bước Bối cảnh cần thấy nhịp giá trước nền
  const first = small && mode !== "index" ? Math.max(0, n - 90) : 0;
  return { w, h, pw, h1: h * 0.7, y0: h * 0.765, h2: h * 0.19, first, bw: pw / (n - first + 3) };
}

export function ReadingChart(props: Props) {
  const { data, mode, onPick } = props;
  const { ref, width } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const n = data.bars.length;
  const g = useMemo(() => geometry(width, n, mode), [width, n, mode]);
  const pickable = mode === "effort" || mode === "events";
  const at = (clientX: number) => {
    const left = ref.current?.getBoundingClientRect().left ?? 0;
    return Math.max(g.first, Math.min(n - 1, Math.round((clientX - left) / g.bw - 0.5) + g.first));
  };
  const shown = data.bars[hover ?? (mode === "effort" ? props.bar : n - 1)] ?? data.bars[n - 1];
  const x = hover == null ? 0 : (hover - g.first + 0.5) * g.bw;
  return (
    <div className="@container">
      <p className="m-0 flex h-5 gap-x-2 overflow-hidden text-[11px] sm:gap-x-3 sm:text-xs whitespace-nowrap text-muted tabular-nums">
        <b className="font-medium text-fg">{fmtDate(shown.t)}</b>
        <span className="max-sm:hidden">Mở <b className="font-medium text-fg">{fmtPrice(shown.o)}</b></span>
        <span>Cao <b className="font-medium text-fg">{fmtPrice(shown.h)}</b></span>
        <span>Thấp <b className="font-medium text-fg">{fmtPrice(shown.l)}</b></span>
        <span>Đóng <b className="font-medium text-fg">{fmtPrice(shown.c)}</b></span>
        <span className="max-sm:hidden">KL <b className="font-medium text-fg">{fmtVolume(shown.v)}</b></span>
      </p>
      <div
        ref={ref}
        className={`relative mt-1.5 h-[400px] @min-[560px]:h-[580px] ${pickable ? "cursor-pointer" : ""}`}
        onPointerMove={(e) => { if (width) setHover(at(e.clientX)); }}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => { if (width && pickable) onPick(at(e.clientX)); }}
      >
        {width === 0 ? <Skeleton className="h-full w-full rounded-md" /> : (
          <>
            <Layers {...props} g={g} />
            {hover != null && (
              <svg aria-hidden="true" width={width} height={g.h} className="pointer-events-none absolute inset-0">
                <line x1={x} x2={x} y1={0} y2={g.h - 18} stroke={C.faint} strokeDasharray="3 3" />
              </svg>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const Layers = memo(function Layers({ data, mode, bar, eventBar, role, plan, hidePhases, hideLevels, g }: Props & { g: Geo }) {
  const { bars, range: r } = data, decision = hideLevels ? null : data.decision;
  const { w, h, pw, h1, y0, first, bw } = g;
  const view = bars.slice(first);
  const last = bars[bars.length - 1];
  const cause = mode === "cause" ? data.structure.cause : null;
  const prices = view.flatMap((b) => [b.h, b.l]);
  if (r) prices.push(r.support, r.resistance);
  if (mode === "plan" && plan) prices.push(plan.stop, plan.to);
  if ((mode === "wait" || mode === "plan") && decision?.confirm != null) prices.push(decision.confirm);
  if (mode === "wait" && decision?.invalidate != null) prices.push(decision.invalidate);
  if (cause?.aggressive != null && cause.conservative != null) prices.push(cause.aggressive, cause.conservative);
  const lo0 = Math.min(...prices), hi0 = Math.max(...prices), pad = (hi0 - lo0) * 0.07 || 1;
  const lo = lo0 - pad, hi = hi0 + pad;
  const X = (i: number) => (i - first + 0.5) * bw;
  const Y = (p: number) => 6 + ((hi - p) / (hi - lo)) * (h1 - 12);
  const from = (i: number) => Math.max(i, first);

  const ticks = priceTicks(lo, hi);
  const tagged = [last.c, ...(mode === "wait" ? [decision?.confirm, decision?.invalidate] : mode === "plan" ? [plan?.stop, decision?.confirm] : [])].filter((p): p is number => p != null);
  const tag = (p: number, color: string, key: string) => (
    <g key={key}>
      <rect x={pw + 2} y={Y(p) - 9} width={AXIS - 4} height={18} rx={3} fill={color} />
      <text x={pw + AXIS / 2} y={Y(p) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.surface}>{fmtPrice(p)}</text>
    </g>
  );
  const level = (p: number, color: string, text: string, below: boolean) => (
    <g key={text}>
      <line x1={X(from(r?.i0 ?? 0))} x2={pw} y1={Y(p)} y2={Y(p)} stroke={color} strokeWidth={1.4} strokeDasharray="5 4" />
      {tag(p, color, text)}
      <Label x={pw - 6} y={Y(p) + (below ? 17 : -7)} fill={color} anchor="end">{text}</Label>
    </g>
  );
  const months: { x: number; m: number }[] = [];
  view.forEach((b, j) => {
    const m = Number(b.t.slice(5, 7)), prev = j ? Number(view[j - 1].t.slice(5, 7)) : m;
    const at = X(j + first);
    if (m !== prev && at > 24 && at < pw - 24 && at - (months[months.length - 1]?.x ?? -99) > 34) months.push({ x: at, m });
  });
  const labelled = data.structure.events.filter((e): e is typeof e & { i: number } => e.i != null && e.i >= first);
  const showEvents = mode === "events";
  // Đặt nhãn không đè nhau: kẹp trong vùng vẽ, thử lần lượt các độ lệch dọc, hết chỗ thì bỏ nhãn
  const boxes: { x0: number; x1: number; y: number }[] = [];
  const put = (key: string, text: string, x: number, y: number, fill: string, shifts: number[] = [0, -15, -30]) => {
    const half = text.length * 3.6 + 3, cx = Math.max(half, Math.min(pw - half, x));
    for (const d of shifts) {
      const yy = y + d;
      if (yy < 12 || yy > h1 - 2 || boxes.some((q) => cx - half < q.x1 && cx + half > q.x0 && Math.abs(q.y - yy) < 14)) continue;
      boxes.push({ x0: cx - half, x1: cx + half, y: yy });
      return <Label key={key} x={cx} y={yy} fill={fill}>{text}</Label>;
    }
    return null;
  };
  const prior = data.context.prior_pct;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Biểu đồ nến của ${data.symbol}, ${fmtInt(view.length)} nến tới ${fmtDate(last.t)}`} className="block tabular-nums">
      {ticks.map((p) => (
        <g key={p}>
          <line x1={0} x2={pw} y1={Y(p)} y2={Y(p)} stroke={C.grid} />
          {!tagged.some((q) => Math.abs(Y(q) - Y(p)) < 16) && Y(p) > 8 && <text x={pw + 8} y={Y(p) + 4} fontSize={11} fill={C.muted}>{fmtPrice(p)}</text>}
        </g>
      ))}
      {r && (
        <>
          <rect x={X(from(r.i0)) - bw / 2} y={Y(r.resistance)} width={X(r.i1) - X(from(r.i0)) + bw} height={Y(r.support) - Y(r.resistance)} fill={C.attn} opacity={cause ? 0.16 : 0.07} />
          {[r.resistance, r.support].map((p) => <line key={p} x1={X(from(r.i0))} x2={pw} y1={Y(p)} y2={Y(p)} stroke={C.attn} opacity={0.55} />)}
        </>
      )}
      <line x1={0} x2={pw} y1={h1 + 2} y2={h1 + 2} stroke={C.line} />
      {!hidePhases && data.phases.filter((p) => p.i1 >= first).slice(-4).map((p) => {
        const a = X(from(p.i0));
        return (
          <g key={`${p.phase}-${p.i0}`}>
            <line x1={a} x2={a} y1={h1 + 3} y2={h1 + 15} stroke={C.line2} />
            {X(p.i1) - a > 42 && <text x={a + 5} y={h1 + 14} fontSize={11} fill={C.muted}>Pha {p.phase}</text>}
          </g>
        );
      })}

      {mode === "effort" && <rect x={X(bar) - bw / 2} y={4} width={bw} height={h1 - 8} fill={C.attn} opacity={0.24} />}
      {mode === "events" && eventBar != null && eventBar >= first && <rect x={X(eventBar) - bw / 2} y={4} width={bw} height={h1 - 8} fill={C.attn} opacity={0.24} />}
      {(mode === "supply" || (mode === "composite" && role === "buying")) && r && data.supply?.visits.filter((v) => v.b >= first).map((v) => (
        <g key={v.a}>
          <rect x={X(from(v.a)) - bw / 2 - 1} y={Y(r.support)} width={X(v.b) - X(from(v.a)) + bw + 2} height={Y(v.low) - Y(r.support) + 3} fill={mode === "supply" ? C.event : C.pos} opacity={0.24} />
        </g>
      ))}

      {view.map((b, j) => {
        const i = j + first, c = b.c >= b.o ? C.pos : C.neg;
        return (
          <g key={b.t}>
            <line x1={X(i)} x2={X(i)} y1={Y(b.h)} y2={Y(b.l)} stroke={c} />
            <rect x={X(i) - bw * 0.34} y={Y(Math.max(b.o, b.c))} width={bw * 0.68} height={Math.max(1, Math.abs(Y(b.o) - Y(b.c)))} fill={c} />
          </g>
        );
      })}

      {(mode === "index" || mode === "rs") && r && (
        <>
          {prior != null && r.i0 - first > 12 && first === 0 && (
            <>
              <line x1={X(0)} y1={Y(bars[0].h) - 8} x2={X(r.i0) - bw} y2={Y(bars[r.i0].h) - 14} stroke={prior < 0 ? C.neg : C.pos} strokeWidth={2} />
              <circle cx={X(r.i0) - bw} cy={Y(bars[r.i0].h) - 14} r={3.5} fill={prior < 0 ? C.neg : C.pos} />
            </>
          )}
          {put("base", `Nền ${fmtInt(r.i1 - r.i0 + 1)} nến`, (X(from(r.i0)) + X(r.i1)) / 2, Y(r.resistance) - 10, C.attn)}
          {prior != null && r.i0 - first > 12 && first === 0 && put("prior", `${fmtPct(prior)} trước nền`, (X(0) + X(r.i0)) / 2 + 55, (Y(bars[0].h) + Y(bars[r.i0].h)) / 2 - 24, prior < 0 ? C.neg : C.pos, [0, -15, -30, 45, 60])}
        </>
      )}
      {cause && r && (
        <>
          {cause.conservative != null && cause.aggressive != null && (
            <>
              <rect x={X(from(r.i0))} y={Math.min(Y(cause.aggressive), Y(cause.conservative))} width={pw - X(from(r.i0))} height={Math.max(4, Math.abs(Y(cause.conservative) - Y(cause.aggressive)))} fill={C.attn} opacity={0.28} />
              <Label x={pw - 6} y={cause.direction === "up" ? Math.min(Y(cause.aggressive), Y(cause.conservative)) - 7 : Math.max(Y(cause.aggressive), Y(cause.conservative)) + 17} fill={C.attn} anchor="end">Vùng P&amp;F nếu thoát {cause.direction === "up" ? "lên" : "xuống"}</Label>
            </>
          )}
          <Label x={(X(from(r.i0)) + X(r.i1)) / 2} y={(Y(r.support) + Y(r.resistance)) / 2} fill={C.attn}>{fmtInt(cause.bars)} nến xây nguyên nhân</Label>
        </>
      )}
      {mode === "supply" && data.supply?.waves.filter((z) => z.b > first).slice(w < 560 ? -5 : 0).reverse().map((z) => {
        const a = from(z.a), color = z.live ? C.event : z.pct > 0 ? C.pos : C.neg, mid = (X(a) + X(z.b)) / 2;
        return (
          <g key={z.a}>
            <line x1={X(a)} y1={Y(bars[a].c)} x2={X(z.b)} y2={Y(bars[z.b].c)} stroke={color} strokeWidth={2.2} strokeDasharray={z.live ? "6 4" : undefined} />
            {put(`p${z.a}`, fmtPct(z.pct), mid, Math.max(16, Math.min(Y(bars[a].c), Y(bars[z.b].c)) - 24), color, [0, -15])}
          </g>
        );
      })}
      {mode === "supply" && data.supply?.visits.filter((v) => v.b >= first).map((v) => (
        put(`v${v.a}`, `${fmtInt(v.n)} nến`, (X(from(v.a)) + X(v.b)) / 2, Math.min(h1 - 4, Y(v.low) + 19), C.event, [0, 15])
      ))}
      {mode === "composite" && role === "selling" && data.composite?.sell_marks?.filter((i) => i >= first).map((i) => (
        <g key={i}>
          <circle cx={X(i)} cy={Y(bars[i].h)} r={6} fill="none" stroke={C.neg} strokeWidth={2} />
          {put(`s${i}`, fmtDateShort(bars[i].t), X(i), Y(bars[i].h) - 12, C.neg)}
        </g>
      ))}
      {mode === "effort" && data.notable?.filter((i) => i >= first).map((i) => <circle key={i} cx={X(i)} cy={Y(bars[i].h) - 8} r={i === bar ? 4 : 2.5} fill={i === bar ? C.attn : C.event} />)}
      {mode === "wait" && decision?.confirm != null && level(decision.confirm, C.pos, decision.confirm_label ?? "Mức xác nhận", false)}
      {mode === "wait" && decision?.invalidate != null && level(decision.invalidate, C.neg, decision.invalidate_label ?? "Mức vô hiệu", true)}
      {showEvents && [...labelled].sort((a, b) => Number(b.i === eventBar) - Number(a.i === eventBar) || b.i - a.i).map((e) =>
        put(`${e.kind}-${e.i}`, e.kind, X(e.i), e.above ? Math.max(12, Y(bars[e.i].h) - 9) : Math.min(h1 - 3, Y(bars[e.i].l) + 17),
          e.i === eventBar ? C.attn : C.fg, e.above ? [0, -15, -30, -45] : [0, 15, 30, 45]))}
      {mode === "plan" && plan && (() => {
        const x0 = X(from(bars.length - (w < 560 ? 22 : 46)));
        return (
          <>
            <rect x={x0} y={Y(plan.to)} width={pw - x0} height={Math.max(4, Y(plan.from) - Y(plan.to))} fill={C.pos} fillOpacity={0.3} stroke={C.pos} />
            <Label x={x0 - 8} y={(Y(plan.from) + Y(plan.to)) / 2 + 4} fill={C.pos} anchor="end">Vùng mua {fmtPrice(plan.from)}–{fmtPrice(plan.to)}</Label>
            <line x1={x0} x2={pw} y1={Y(plan.stop)} y2={Y(plan.stop)} stroke={C.neg} strokeWidth={1.6} />
            {tag(plan.stop, C.neg, "stop")}
            <Label x={x0 - 8} y={Y(plan.stop) + (Y(plan.stop) - Y(plan.from) < 16 ? 16 : 4)} fill={C.neg} anchor="end">Cắt lỗ</Label>
            {plan.id === "spring" && decision?.confirm != null && level(decision.confirm, C.pos, decision.confirm_label ?? "Mức xác nhận", false)}
          </>
        );
      })()}
      {tag(last.c, C.fg, "last")}

      <line x1={0} x2={pw} y1={y0 - 8} y2={y0 - 8} stroke={C.line} />
      <LowerPane data={data} mode={mode} bar={bar} g={g} X={X} />
      {months.map((m) => <text key={m.x} x={m.x} y={h - 4} fontSize={11} fill={C.faint}>T{m.m}</text>)}
    </svg>
  );
});

function LowerPane({ data, mode, bar, g, X }: { data: WyckoffReading; mode: ChartMode; bar: number; g: Geo; X: (i: number) => number }) {
  const { y0, h2, first, bw, pw } = g;
  const { bars } = data;
  const name = indexName(data.context.benchmark);
  const caption = (children: ReactNode) => <text x={2} y={y0 + 8} fontSize={11} fill={C.muted}>{children}</text>;
  const series = (rows: (number | null)[][], colors: { stroke: string; width: number }[], label: ReactNode, lastValue: boolean) => {
    const vals = rows.slice(first).flat().filter((v): v is number => v != null);
    if (!vals.length) return caption("Chưa có dữ liệu chỉ số");
    const mn = Math.min(...vals), mx = Math.max(...vals), yy = (v: number) => y0 + 16 + ((mx - v) / (mx - mn || 1)) * (h2 - 20);
    const end = rows[rows.length - 1]?.[0];
    return (
      <>
        {colors.map((c, k) => (
          <polyline key={c.stroke} fill="none" stroke={c.stroke} strokeWidth={c.width}
            points={rows.map((row, i) => (i < first || row[k] == null ? "" : `${X(i).toFixed(1)},${yy(row[k] as number).toFixed(1)}`)).filter(Boolean).join(" ")} />
        ))}
        {caption(label)}
        {lastValue && end != null && <text x={pw + 8} y={yy(end) + 4} fontSize={11} fill={C.fg}>{fmtInt(end)}</text>}
      </>
    );
  };
  if (mode === "index") {
    return series((data.index ?? []).map((x) => x ?? [null, null, null]), [{ stroke: C.fg, width: 1.8 }, { stroke: C.event, width: 1.3 }, { stroke: C.attn, width: 1.3 }],
      <>{name}, <tspan fill={C.event}>SMA50</tspan>, <tspan fill={C.attn}>SMA200</tspan></>, true);
  }
  if (mode === "rs") {
    return series(bars.map((b) => [b.rs, b.rs_sma]), [{ stroke: C.pos, width: 1.8 }, { stroke: C.faint, width: 1.2 }],
      <>Giá {data.symbol} chia cho {name}, <tspan fill={C.faint}>đường trung bình</tspan></>, false);
  }
  if (mode === "supply" && data.supply?.waves.length) {
    const waves = data.supply.waves, mx = Math.max(...waves.map((z) => z.vol)) || 1;
    return (
      <>
        {waves.map((z) => {
          const color = z.live ? C.event : z.pct > 0 ? C.pos : C.neg;
          let sum = 0;
          const cols = [];
          for (let i = z.a + 1; i <= z.b; i++) {
            sum += bars[i].v;
            const hh = (sum / mx) * (h2 - 30);
            if (i >= first) cols.push(<rect key={i} x={X(i) - bw * 0.34} y={y0 + h2 - hh} width={bw * 0.68} height={hh} fill={color} opacity={0.55} />);
          }
          return (
            <g key={z.a}>
              {cols}
              {z.b >= first && X(z.b) - X(Math.max(z.a, first)) > 34 && <Label x={Math.max(52, X(z.b))} y={y0 + h2 - (z.vol / mx) * (h2 - 30) - 5} fill={C.fg} anchor="end">{fmtVolume(z.vol)}</Label>}
            </g>
          );
        })}
        {caption("Khối lượng cộng dồn từng sóng")}
      </>
    );
  }
  const view = bars.slice(first), mx = Math.max(...view.map((b) => b.v)) || 1;
  return (
    <>
      {view.map((b, j) => {
        const i = j + first, hh = (b.v / mx) * (h2 - 14);
        const op = mode !== "effort" ? 0.5 : i === bar ? 1 : data.notable?.includes(i) ? 0.6 : 0.25;
        return <rect key={b.t} x={X(i) - bw * 0.34} y={y0 + h2 - hh} width={bw * 0.68} height={hh} fill={b.c >= b.o ? C.pos : C.neg} opacity={op} />;
      })}
      <polyline fill="none" stroke={C.event} points={view.map((b, j) => (b.vma == null ? "" : `${X(j + first).toFixed(1)},${(y0 + h2 - (b.vma / mx) * (h2 - 14)).toFixed(1)}`)).filter(Boolean).join(" ")} />
      {caption(<>Khối lượng, <tspan fill={C.event}>trung bình 20 nến</tspan></>)}
    </>
  );
}
