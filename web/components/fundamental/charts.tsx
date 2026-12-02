"use client";

// Biểu đồ của trang Phân tích cơ bản, vẽ bằng khối div và SVG (không thêm thư viện): thác cộng trừ, cột theo kỳ, cột kết hợp
// đường hai trục, cột chồng tỷ trọng. Chỉ vẽ con số API trả về; phép chia ở đây là tỷ lệ để vẽ, không phải số hiển thị.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtRate, fmtTy } from "@/lib/format";
import type { FinancialPart, FinancialStep } from "@/lib/types";

/** Hộp chú thích khi rê chuột, chạm hoặc focus vào một cột: neo trên cột, cột đầu và cuối canh theo mép để không tràn khung. */
function Tip({ index, count, children }: { index: number; count: number; children: React.ReactNode }) {
  const align = index === 0 ? "left-0" : index === count - 1 ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span role="tooltip"
      className={cx("pointer-events-none absolute bottom-full z-20 mb-1.5 flex w-max max-w-56 flex-col gap-0.5 rounded-md border border-line-strong",
        "bg-raised px-2.5 py-1.5 text-left text-xs whitespace-normal text-fg-2 shadow-lg", align)}>
      {children}
    </span>
  );
}

/** Cột đang chỉ (rê chuột, chạm, focus bàn phím); chạm lần nữa thì đóng. */
function useActive() {
  const [active, setActive] = useState<number | null>(null);
  const bind = (i: number) => ({
    tabIndex: 0,
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setActive(i); },
    onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setActive(null); },
    onClick: () => setActive((a) => (a === i ? null : i)),
    onFocus: () => setActive(i),
    onBlur: () => setActive(null),
  });
  return { active, bind };
}

/** Cột cao từ chừng này (px) thì ghi số trong lòng cột, thấp hơn thì ghi ngay trên đỉnh cột. */
const INSIDE_MIN_PX = 28;
/** Khoảng trống trên vùng vẽ để số trên đỉnh cột cao nhất không chạm mép khung. */
const TOP_PAD_PX = 24;

/** Thác cộng trừ: mốc (`total`) là cột từ 0, bước (`step`) nối tiếp từ đỉnh cột trước; xanh tăng, đỏ giảm. */
export function Waterfall({ steps, value, label, height = 200, totalColor, tooltip }: {
  steps: FinancialStep[];
  /** Chữ trên đầu cột */
  value: (s: FinancialStep) => string;
  label: string;
  height?: number;
  /** Màu cột mốc theo khóa (mặc định màu doanh thu) */
  totalColor?: (s: FinancialStep) => string;
  /** Nội dung hộp chú thích của từng cột (ví dụ số tuyệt đối tỷ đồng) */
  tooltip?: (s: FinancialStep) => React.ReactNode;
}) {
  const { active, bind } = useActive();
  // Đỉnh tích lũy sau mỗi bước: mốc thì bằng chính nó, bước thì cộng vào đỉnh trước
  const ends = steps.reduce<number[]>((acc, s) => [...acc, s.kind === "total" ? s.value : (acc[acc.length - 1] ?? 0) + s.value], []);
  const bars = steps.map((s, i) => {
    const from = s.kind === "total" ? 0 : (ends[i - 1] ?? 0);
    const to = ends[i];
    return { s, lo: Math.min(from, to), hi: Math.max(from, to) };
  });
  const top = Math.max(0, ...bars.map((b) => b.hi));
  const bottom = Math.min(0, ...bars.map((b) => b.lo));
  const span = top - bottom || 1;
  const y = (v: number) => TOP_PAD_PX + ((top - v) / span) * height;
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-2">
      <div className="relative flex items-stretch gap-1.5 sm:gap-2.5" style={{ height: height + TOP_PAD_PX }}>
        {bottom < 0 && <div aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-line-strong" style={{ top: y(0) }} />}
        {bars.map(({ s, lo, hi }, i) => {
          const neg = s.value < 0;
          const color = s.kind === "total"
            ? (neg ? "var(--color-neg)" : totalColor?.(s) ?? "var(--color-fin-revenue)")
            : neg ? "var(--color-neg)" : "var(--color-pos)";
          const barTop = y(hi);
          const h = Math.max(2, y(lo) - barTop);
          const inside = h >= INSIDE_MIN_PX;
          return (
            <div key={s.key} {...(tooltip ? bind(i) : {})}
              className={cx("relative min-w-0 flex-1 rounded-sm outline-none", tooltip && "cursor-default focus-visible:ring-2 focus-visible:ring-line-strong")}>
              <div className={cx("absolute inset-x-0 rounded-sm transition-opacity", active != null && active !== i && "opacity-50")}
                style={{ top: barTop, height: h, background: color }} />
              <span className={cx("absolute inset-x-0 text-center font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums sm:text-xs",
                inside ? (neg ? "text-on-neg" : "text-on-pos") : "text-fg")}
                style={{ top: inside ? barTop + h / 2 - 8 : barTop - 18 }}>{value(s)}</span>
              {tooltip && active === i && <Tip index={i} count={bars.length}>{tooltip(s)}</Tip>}
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 sm:gap-2.5">
        {steps.map((s) => (
          <span key={s.key} className={cx("min-w-0 flex-1 text-center text-[11px] leading-tight sm:text-xs", s.kind === "total" ? "font-semibold text-fg" : "text-muted")}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export type Series<P> = { key: string; label: string; color: string; get: (p: P) => number | null };

/** Cột theo kỳ, nhiều chuỗi đặt cạnh nhau; có số âm thì cột đi xuống dưới đường 0. */
export function BarSeries<P extends { period: string; label: string }>({ points, series, label, height = 160, footer }: {
  points: P[]; series: Series<P>[]; label: string; height?: number;
  /** Dòng nhỏ dưới nhãn kỳ (biên lợi nhuận, tỷ lệ...) */
  footer?: (p: P) => React.ReactNode;
}) {
  const vals = points.flatMap((p) => series.map((s) => s.get(p) ?? 0));
  const top = Math.max(0, ...vals);
  const bottom = Math.min(0, ...vals);
  const span = top - bottom || 1;
  const zero = (top / span) * height;
  return (
    <figure aria-label={label} className="m-0 flex flex-col gap-2">
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.label}
          </span>
        ))}
      </figcaption>
      <div role="img" aria-label={label} className="relative flex items-stretch gap-2 sm:gap-3" style={{ height }}>
        <div aria-hidden="true" className="absolute inset-x-0 border-t border-line-strong" style={{ top: zero }} />
        {points.map((p) => (
          <div key={p.period} className="relative flex min-w-0 flex-1 justify-center gap-0.5">
            {series.map((s) => {
              const v = s.get(p);
              if (v == null) return <div key={s.key} className="flex-1" />;
              const h = Math.max(1, (Math.abs(v) / span) * height);
              return (
                <div key={s.key} className="relative max-w-6 flex-1">
                  <div className="absolute inset-x-0 rounded-sm"
                    style={{ top: v >= 0 ? zero - h : zero, height: h, background: v >= 0 ? s.color : "var(--color-neg)" }} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex gap-2 sm:gap-3">
        {points.map((p) => (
          <div key={p.period} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
            <span className="text-[11px] text-muted sm:text-xs">{p.label}</span>
            {footer && <span className="font-mono text-[11px] text-fg-2 tabular-nums">{footer(p)}</span>}
          </div>
        ))}
      </div>
    </figure>
  );
}

/** Trục: đỉnh làm tròn lên mốc dễ đọc (1; 2; 2,5; 5 × 10^k). */
function niceCeil(v: number): number {
  if (v <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

type Axis = { top: number; bottom: number };

/** Hai trục đặt đường 0 ở cùng độ cao: phần dưới 0 lấy theo trục cần nhiều nhất (tối đa nửa khung). */
function dualScale(a: number[], b: number[]): { a: Axis; b: Axis } {
  const topA = niceCeil(Math.max(0, ...a)) || 1;
  const topB = niceCeil(Math.max(0, ...b)) || 1;
  const frac = Math.min(0.5, Math.max(0, ...a.map((v) => -v / (topA - v)), ...b.map((v) => -v / (topB - v))));
  const bottom = (top: number) => (frac > 0 ? (-top * frac) / (1 - frac) : 0);
  return { a: { top: topA, bottom: bottom(topA) }, b: { top: topB, bottom: bottom(topB) } };
}

/** Cột theo trục trái và đường có điểm nút theo trục phải, mỗi trục 3 mốc tỷ đồng. Hai trục cùng bắt đầu từ 0 (đường 0
 *  trùng nhau); vị trí đường so với cột không mang ý nghĩa, chỉ đọc hướng đi của từng chuỗi. */
export function ComboChart<P extends { period: string; label: string }>({ points, bar, line, label, height = 180, footer, tooltip }: {
  points: P[];
  bar: Series<P>;
  line: Series<P>;
  label: string;
  height?: number;
  footer?: (p: P) => React.ReactNode;
  tooltip?: (p: P) => React.ReactNode;
}) {
  const { active, bind } = useActive();
  const bars = points.map((p) => bar.get(p));
  const lines = points.map((p) => line.get(p));
  const sc = dualScale(bars.map((v) => v ?? 0), lines.map((v) => v ?? 0));
  const pad = TOP_PAD_PX / 2;
  const yOf = (v: number, ax: Axis) => pad + ((ax.top - v) / (ax.top - ax.bottom)) * height;
  const box = height + TOP_PAD_PX;
  const zero = yOf(0, sc.a);
  const ticks = [1, 0.5, 0];
  const n = points.length || 1;
  const pts = lines.map((v, i) => (v == null ? null : { x: ((i + 0.5) / n) * 100, y: yOf(v, sc.b) }));
  const axis = (ax: Axis, side: "left" | "right", color: string) => (
    <div aria-hidden="true" className={cx("relative w-11 flex-none font-mono text-[10px] text-muted tabular-nums sm:w-14 sm:text-[11px]",
      side === "left" ? "text-right" : "text-left")} style={{ height: box }}>
      {ticks.map((t) => (
        <span key={t} className="absolute inset-x-0 -translate-y-1/2" style={{ top: yOf(ax.top * t, ax), color: t === 1 ? color : undefined }}>
          {fmtTy(ax.top * t)}
        </span>
      ))}
    </div>
  );
  const spacer = <div aria-hidden="true" className="w-11 flex-none sm:w-14" />;
  return (
    <figure aria-label={label} className="m-0 flex flex-col gap-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: bar.color }} />{bar.label} (trục trái, tỷ đồng)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="relative inline-block h-0.5 w-4" style={{ background: line.color }}>
            <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full" style={{ background: line.color }} />
          </span>
          {line.label} (trục phải, tỷ đồng)
        </span>
      </figcaption>
      <div className="flex gap-1.5">
        {axis(sc.a, "left", bar.color)}
        <div className="relative min-w-0 flex-1" style={{ height: box }}>
          {ticks.map((t) => (
            <div key={t} aria-hidden="true" className={cx("absolute inset-x-0 border-t", t === 0 ? "border-line-strong" : "border-dashed border-line")}
              style={{ top: yOf(sc.a.top * t, sc.a) }} />
          ))}
          <div role="img" aria-label={label} className="absolute inset-0 flex gap-2 sm:gap-3">
            {points.map((p, i) => {
              const v = bars[i];
              const h = v == null ? 0 : Math.max(1, Math.abs(yOf(v, sc.a) - zero));
              return (
                <div key={p.period} {...(tooltip ? bind(i) : {})}
                  className={cx("relative flex min-w-0 flex-1 justify-center rounded-sm outline-none transition-colors",
                    tooltip && "cursor-default focus-visible:ring-2 focus-visible:ring-line-strong", active === i && "bg-sunken")}>
                  {v != null && (
                    <div className={cx("absolute w-3/5 max-w-10 rounded-sm transition-opacity", active != null && active !== i && "opacity-50")}
                      style={{ top: v >= 0 ? zero - h : zero, height: h, background: v >= 0 ? bar.color : "var(--color-neg)" }} />
                  )}
                  {tooltip && active === i && <Tip index={i} count={points.length}>{tooltip(p)}</Tip>}
                </div>
              );
            })}
          </div>
          {/* Đường vẽ trong SVG co giãn theo khung; điểm nút là khối tròn đặt theo %, không méo khi khung đổi tỷ lệ */}
          <svg aria-hidden="true" viewBox={`0 0 100 ${box}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible">
            {pts.slice(1).map((q, i) => {
              const a = pts[i];
              return a && q ? (
                <line key={points[i + 1].period} x1={a.x} y1={a.y} x2={q.x} y2={q.y} stroke={line.color} strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              ) : null;
            })}
          </svg>
          {pts.map((q, i) => q && (
            <span key={points[i].period} aria-hidden="true"
              className={cx("pointer-events-none absolute -translate-1/2 rounded-full border-2 border-surface transition-[width,height]", active === i ? "size-3.5" : "size-2.5")}
              style={{ left: `${q.x}%`, top: q.y, background: (lines[i] ?? 0) < 0 ? "var(--color-neg)" : line.color }} />
          ))}
        </div>
        {axis(sc.b, "right", line.color)}
      </div>
      <div className="flex gap-1.5">
        {spacer}
        <div className="flex min-w-0 flex-1 gap-2 sm:gap-3">
          {points.map((p) => (
            <div key={p.period} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
              <span className="text-[11px] text-muted sm:text-xs">{p.label}</span>
              {footer && <span className="font-mono text-[11px] text-fg-2 tabular-nums">{footer(p)}</span>}
            </div>
          ))}
        </div>
        {spacer}
      </div>
    </figure>
  );
}

/** Cột chồng 100%: mỗi phần cao theo tỷ trọng; chú giải bên cạnh ghi tên, tỷ trọng và số tiền. */
export function StackColumn({ title, parts, colors, money, height = 260 }: {
  title: string; parts: FinancialPart[]; colors: Record<string, string>; money: (vnd: number) => string; height?: number;
}) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="text-xs font-semibold text-fg-2">{title}</span>
      <div className="flex gap-3">
        <div role="img" aria-label={`${title}: ${parts.map((p) => `${p.label} ${fmtRate(p.pct)}`).join(", ")}`}
          className="flex w-12 flex-none flex-col overflow-hidden rounded-md sm:w-16" style={{ height }}>
          {parts.map((p) => (
            <div key={p.key} className="min-h-px border-b border-surface last:border-b-0"
              style={{ height: (p.value / total) * height, background: colors[p.key] ?? "var(--color-fin-asset-3)" }} title={p.label} />
          ))}
        </div>
        <ul className="m-0 flex min-w-0 flex-1 list-none flex-col justify-center gap-2 p-0">
          {parts.map((p) => (
            <li key={p.key} className="flex min-w-0 items-start gap-2 text-xs">
              <span aria-hidden="true" className="mt-0.5 size-2.5 flex-none rounded-sm" style={{ background: colors[p.key] ?? "var(--color-fin-asset-3)" }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-fg-2">{p.label}</span>
                <span className="font-mono text-muted tabular-nums">{fmtRate(p.pct)} · {money(p.value)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
