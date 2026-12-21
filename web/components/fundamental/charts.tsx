"use client";

// Biểu đồ của trang Phân tích cơ bản, vẽ bằng khối div và SVG (không thêm thư viện): thác cộng trừ, cột theo kỳ, cột kết hợp
// đường hai trục, cột chồng tỷ trọng. Chỉ vẽ con số API trả về; phép chia ở đây là tỷ lệ để vẽ, không phải số hiển thị.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtRate, fmtTy } from "@/lib/format";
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

/** Cột của thác: mốc từ 0 tới giá trị, bước nối tiếp từ đỉnh tích lũy của cột trước. */
function waterfallBars(steps: FinancialStep[]) {
  const ends = steps.reduce<number[]>((acc, s) => [...acc, s.kind === "total" ? s.value : (acc[acc.length - 1] ?? 0) + s.value], []);
  return steps.map((s, i) => {
    const from = s.kind === "total" ? 0 : (ends[i - 1] ?? 0);
    const to = ends[i];
    return { s, lo: Math.min(from, to), hi: Math.max(from, to) };
  });
}

/** Đáy trục khi thu phóng: 85% điểm thấp nhất của mọi cột (cột mốc tính theo đỉnh), làm tròn xuống 2 chữ số có nghĩa.
 *  Điểm thấp nhất không dương (có cột âm) thì không thu phóng được -> null. */
export function waterfallZoomFloor(steps: FinancialStep[]): number | null {
  const lows = waterfallBars(steps).map((b) => (b.s.kind === "total" ? b.hi : b.lo));
  const min = Math.min(...lows);
  if (!steps.length || !(min > 0)) return null;
  const raw = min * 0.85;
  const unit = 10 ** (Math.floor(Math.log10(raw)) - 1);
  return Math.floor(raw / unit) * unit;
}

/** Thác cộng trừ: mốc (`total`) là cột từ 0, bước (`step`) nối tiếp từ đỉnh cột trước; xanh tăng, đỏ giảm. */
export function Waterfall({ steps, value, label, height = 200, totalColor, tooltip, valueTone = false, floor = null }: {
  steps: FinancialStep[];
  /** Chữ trên đầu cột */
  value: (s: FinancialStep) => string;
  label: string;
  height?: number;
  /** Màu cột mốc theo khóa (mặc định màu doanh thu) */
  totalColor?: (s: FinancialStep) => string;
  /** Nội dung hộp chú thích của từng cột (ví dụ số tuyệt đối tỷ đồng) */
  tooltip?: (s: FinancialStep) => React.ReactNode;
  /** Số trên đỉnh cột bước (ngoài lòng cột) tô xanh khi dương, đỏ khi âm thay vì màu chữ thường */
  valueTone?: boolean;
  /** Đáy trục (thay cho 0) để phóng to các bước nhỏ, lấy từ `waterfallZoomFloor`; cột bị cắt chân có dấu răng cưa */
  floor?: number | null;
}) {
  const { active, bind } = useActive();
  const bars = waterfallBars(steps);
  const top = Math.max(0, ...bars.map((b) => b.hi));
  const bottom = floor ?? Math.min(0, ...bars.map((b) => b.lo));
  const span = top - bottom || 1;
  const y = (v: number) => TOP_PAD_PX + ((top - v) / span) * height;
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-2">
      <div className="relative flex items-stretch gap-1.5 sm:gap-2.5" style={{ height: height + TOP_PAD_PX }}>
        {bottom < 0 && <div aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-line-strong" style={{ top: y(0) }} />}
        {bars.map(({ s, lo: rawLo, hi }, i) => {
          const neg = s.value < 0;
          const cut = floor != null && rawLo < floor;   // chân cột nằm dưới đáy trục khi thu phóng
          const lo = cut ? bottom : rawLo;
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
              {cut && (
                <svg aria-hidden="true" viewBox="0 0 40 6" preserveAspectRatio="none" className="absolute inset-x-0 h-1.5 w-full"
                  style={{ top: barTop + h - 6 }}>
                  <polyline points="0,3 5,0 10,3 15,0 20,3 25,0 30,3 35,0 40,3" fill="none" className="stroke-surface" strokeWidth="2.5" />
                </svg>
              )}
              <span className={cx("absolute inset-x-0 text-center font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums sm:text-xs",
                inside ? (neg ? "text-on-neg" : "text-on-pos") : valueTone && s.kind === "step" ? (neg ? "text-neg" : "text-pos") : "text-fg")}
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

/** Nhãn kỳ hai dòng ("Q4/2024" -> "Q4" trên "2024") cho biểu đồ đặt nửa chiều ngang; kỳ năm giữ một dòng. */
function PeriodLabel({ label }: { label: string }) {
  const [q, y] = label.split("/");
  return (
    <span className="flex min-w-0 flex-1 flex-col items-center text-center text-[11px] leading-tight text-muted sm:text-xs">
      <span>{q}</span>
      {/* Màn hẹp cột chỉ ~30px, năm đủ 4 chữ số dính vào nhau nên rút còn '24. */}
      {y && (
        <span className="text-faint">
          <span className="sm:hidden">&apos;{y.slice(-2)}</span>
          <span className="hidden sm:inline">{y}</span>
        </span>
      )}
    </span>
  );
}

export type Series<P> = { key: string; label: string; color: string; get: (p: P) => number | null };

/** Chỉ số đang ẩn của một biểu đồ: bấm chú giải để ẩn hoặc hiện lại, luôn giữ ít nhất một chỉ số đang hiện. */
function useHidden(keys: string[]) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const flip = (k: string) => setHidden((h) => {
    const next = new Set(h);
    if (next.has(k)) next.delete(k);
    else if (keys.filter((x) => !next.has(x)).length > 1) next.add(k);
    return next;
  });
  return { hidden, flip };
}

/** Một mục chú giải: chữ trơn, hoặc nút bật tắt chỉ số (`toggle`) có aria-pressed; chỉ số ẩn thì mờ và gạch ngang. Chỉ số
 *  cuối cùng đang hiện không ẩn được (bấm không đổi gì). */
function LegendKey({ swatch, label, on = true, toggle, last = false }: {
  swatch: React.ReactNode; label: React.ReactNode; on?: boolean; toggle?: () => void;
  /** Chỉ số duy nhất còn hiện */
  last?: boolean;
}) {
  const body = (
    <>
      <span aria-hidden="true" className={cx("inline-flex transition-opacity", !on && "opacity-30")}>{swatch}</span>
      <span className={cx(!on && "text-faint line-through decoration-1")}>{label}</span>
    </>
  );
  if (!toggle) return <span className="inline-flex items-center gap-1.5">{body}</span>;
  return (
    <button type="button" aria-pressed={on} onClick={toggle} title={last ? "Cần giữ ít nhất một chỉ số" : on ? "Bấm để ẩn" : "Bấm để hiện lại"}
      className={cx("-mx-1.5 inline-flex min-h-10 items-center gap-1.5 rounded-md px-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos sm:min-h-7",
        last ? "cursor-default" : "cursor-pointer hover:bg-sunken hover:text-fg")}>
      {body}
    </button>
  );
}

/** Mẫu màu của cột trên chú giải. */
const barSwatch = (color: string) => <span className="size-2.5 rounded-sm" style={{ background: color }} />;
/** Mẫu màu của đường trên chú giải: vạch ngang có chấm giữa, nét đứt khi `dashed`. */
const lineSwatch = (color: string, dashed = false) => (
  <span className="relative inline-block h-0.5 w-4"
    style={{ background: dashed ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 6px)` : color }}>
    <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full" style={{ background: color }} />
  </span>
);

/** Trục: đỉnh làm tròn lên mốc dễ đọc (1; 2; 2,5; 5 × 10^k). */
function niceCeil(v: number): number {
  if (v <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

type Axis = { top: number; bottom: number };

/** Hai trục đặt đường 0 ở cùng độ cao: phần dưới 0 lấy theo trục cần nhiều nhất (tối đa nửa khung). */
function dualScale(a: number[], b: number[], maxNeg = 0.5): { a: Axis; b: Axis } {
  const topA = niceCeil(Math.max(0, ...a)) || 1;
  const topB = niceCeil(Math.max(0, ...b)) || 1;
  const frac = Math.min(maxNeg, Math.max(0, ...a.map((v) => -v / (topA - v)), ...b.map((v) => -v / (topB - v))));
  const bottom = (top: number) => (frac > 0 ? (-top * frac) / (1 - frac) : 0);
  return { a: { top: topA, bottom: bottom(topA) }, b: { top: topB, bottom: bottom(topB) } };
}

/** Cột theo trục trái (một hoặc nhiều chuỗi đặt cạnh nhau) và đường có điểm nút theo trục phải, mỗi trục 3 mốc. Hai trục
 *  cùng bắt đầu từ 0 (đường 0 trùng nhau); vị trí đường so với cột không mang ý nghĩa, chỉ đọc hướng đi của từng chuỗi. */
export function ComboChart<P extends { period: string; label: string }>({
  points, bar, line: lineProp, label, height = 180, footer, tooltip, lineUnit = "tỷ đồng", lineTick = fmtTy, dashed = false, negColor = true, lineAxis = "right", maxNeg = 0.5,
  barUnit = "tỷ đồng", barTick = fmtTy, toggleable = false,
}: {
  points: P[];
  bar: Series<P> | Series<P>[];
  /** Đường theo trục phải; bỏ thì chỉ có cột và trục trái */
  line?: Series<P>;
  label: string;
  height?: number;
  footer?: (p: P) => React.ReactNode;
  tooltip?: (p: P) => React.ReactNode;
  /** Đơn vị trục phải ghi ở chú giải (mặc định tỷ đồng) và cách ghi mốc trục phải */
  lineUnit?: string;
  lineTick?: (v: number) => string;
  /** Đường nét đứt (tỷ lệ đặt trên trục phụ, khác loại với cột) */
  dashed?: boolean;
  /** Cột âm tô màu đỏ (mặc định); false thì giữ màu chuỗi (dòng tiền đầu tư thường âm, màu đỏ dễ hiểu nhầm là xấu) */
  negColor?: boolean;
  /** "left": đường cùng đơn vị với cột (tỷ đồng) nên đọc chung trục trái, vị trí đường so với cột có nghĩa; không vẽ trục phải */
  lineAxis?: "left" | "right";
  /** Phần dưới đường 0 chiếm tối đa chừng này khung (mặc định 0,5); số âm sâu hơn đỉnh dương (trò Thám Tử BCTC) thì nới lên */
  maxNeg?: number;
  /** Đơn vị trục trái ghi ở chú giải (mặc định tỷ đồng) và cách ghi mốc trục trái (ROE, ROA: `fmtRate`) */
  barUnit?: string;
  barTick?: (v: number) => string;
  /** Bấm chú giải để ẩn, hiện từng chuỗi (trục tính lại theo chuỗi đang hiện) */
  toggleable?: boolean;
}) {
  const { active, bind } = useActive();
  const allBars = Array.isArray(bar) ? bar : [bar];
  const keys = [...allBars.map((s) => s.key), ...(lineProp ? [lineProp.key] : [])];
  const { hidden, flip } = useHidden(keys);
  const canToggle = toggleable && keys.length > 1;
  const onlyOne = keys.filter((k) => !hidden.has(k)).length === 1;
  const bars = allBars.filter((s) => !hidden.has(s.key));
  const line = lineProp && !hidden.has(lineProp.key) ? lineProp : undefined;
  const multi = bars.length > 1;
  const lines = points.map((p) => (line ? line.get(p) : null));
  const barVals = points.flatMap((p) => bars.map((s) => s.get(p) ?? 0));
  const shared = lineAxis === "left";
  const both = dualScale(shared ? [...barVals, ...lines.map((v) => v ?? 0)] : barVals, lines.map((v) => v ?? 0), maxNeg);
  const sc = shared ? { a: both.a, b: both.a } : both;
  const pad = TOP_PAD_PX / 2;
  const yOf = (v: number, ax: Axis) => pad + ((ax.top - v) / (ax.top - ax.bottom)) * height;
  const box = height + TOP_PAD_PX;
  const zero = yOf(0, sc.a);
  const ticks = [1, 0.5, 0];
  const n = points.length || 1;
  const pts = lines.map((v, i) => (v == null ? null : { x: ((i + 0.5) / n) * 100, y: yOf(v, sc.b) }));
  const axis = (ax: Axis, side: "left" | "right", color: string | undefined, fmt: (v: number) => string) => (
    <div aria-hidden="true" className={cx("relative w-11 flex-none font-mono text-[10px] text-muted tabular-nums sm:w-14 sm:text-[11px]",
      side === "left" ? "text-right" : "text-left")} style={{ height: box }}>
      {ticks.map((t) => (
        <span key={t} className="absolute inset-x-0 -translate-y-1/2" style={{ top: yOf(ax.top * t, ax), color: t === 1 ? color : undefined }}>
          {fmt(ax.top * t)}
        </span>
      ))}
    </div>
  );
  const spacer = <div aria-hidden="true" className="w-11 flex-none sm:w-14" />;
  return (
    <figure aria-label={label} className="m-0 flex flex-col gap-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          {allBars.map((s) => {
            const on = !hidden.has(s.key);
            return <LegendKey key={s.key} swatch={barSwatch(s.color)} label={s.label} on={on}
              toggle={canToggle ? () => flip(s.key) : undefined} last={on && onlyOne} />;
          })}
          <span>(trục trái, {barUnit})</span>
        </span>
        {lineProp && (
          <LegendKey swatch={lineSwatch(lineProp.color, dashed)} on={line != null} last={line != null && onlyOne}
            toggle={canToggle ? () => flip(lineProp.key) : undefined}
            label={<>{lineProp.label}{shared ? "" : ` (trục phải, ${lineUnit})`}</>} />
        )}
      </figcaption>
      <div className="flex gap-1.5">
        {bars.length ? axis(sc.a, "left", multi ? undefined : bars[0].color, barTick) : spacer}
        <div className="relative min-w-0 flex-1" style={{ height: box }}>
          {ticks.map((t) => (
            <div key={t} aria-hidden="true" className={cx("absolute inset-x-0 border-t", t === 0 ? "border-line-strong" : "border-dashed border-line")}
              style={{ top: yOf(sc.a.top * t, sc.a) }} />
          ))}
          <div role="img" aria-label={label} className={cx("absolute inset-0 flex", multi ? "gap-1 sm:gap-2" : "gap-2 sm:gap-3")}>
            {points.map((p, i) => (
              <div key={p.period} {...(tooltip ? bind(i) : {})}
                className={cx("relative flex min-w-0 flex-1 justify-center rounded-sm outline-none transition-colors",
                  tooltip && "cursor-default focus-visible:ring-2 focus-visible:ring-line-strong", active === i && "bg-sunken")}>
                {/* Một chuỗi: cột rộng 3/5 kỳ; nhiều chuỗi: cụm cột đặt sát nhau chiếm 4/5 kỳ */}
                <div className={cx("relative flex h-full", multi ? "w-4/5 gap-[3px]" : "w-3/5 max-w-10 gap-0.5")}>
                  {bars.map((s) => {
                    const v = s.get(p);
                    const h = v == null ? 0 : Math.max(1, Math.abs(yOf(v, sc.a) - zero));
                    return (
                      <div key={s.key} className="relative min-w-0 flex-1">
                        {v != null && (
                          <div className={cx("absolute inset-x-0 rounded-sm transition-opacity", active != null && active !== i && "opacity-50")}
                            style={{ top: v >= 0 ? zero - h : zero, height: h, background: v >= 0 || !negColor ? s.color : "var(--color-neg)" }} />
                        )}
                      </div>
                    );
                  })}
                </div>
                {tooltip && active === i && <Tip index={i} count={points.length}>{tooltip(p)}</Tip>}
              </div>
            ))}
          </div>
          {/* Đường vẽ trong SVG co giãn theo khung; điểm nút là khối tròn đặt theo %, không méo khi khung đổi tỷ lệ */}
          {line && <svg aria-hidden="true" viewBox={`0 0 100 ${box}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible">
            {pts.slice(1).map((q, i) => {
              const a = pts[i];
              return a && q ? (
                <line key={points[i + 1].period} x1={a.x} y1={a.y} x2={q.x} y2={q.y} stroke={line.color} strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke" strokeLinecap={dashed ? "butt" : "round"} strokeDasharray={dashed ? "6 4" : undefined} />
              ) : null;
            })}
          </svg>}
          {line && pts.map((q, i) => q && (
            <span key={points[i].period} aria-hidden="true"
              className={cx("pointer-events-none absolute -translate-1/2 rounded-full border-2 border-surface transition-[width,height]", active === i ? "size-3.5" : "size-2.5")}
              style={{ left: `${q.x}%`, top: q.y, background: (lines[i] ?? 0) < 0 ? "var(--color-neg)" : line.color }} />
          ))}
        </div>
        {line && !shared ? axis(sc.b, "right", line.color, lineTick) : spacer}
      </div>
      <div className="flex gap-1.5">
        {spacer}
        <div className={cx("flex min-w-0 flex-1", multi ? "gap-1 sm:gap-2" : "gap-2 sm:gap-3")}>
          {points.map((p) => (
            <div key={p.period} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
              <PeriodLabel label={p.label} />
              {footer && <span className="font-mono text-[11px] text-fg-2 tabular-nums">{footer(p)}</span>}
            </div>
          ))}
        </div>
        {spacer}
      </div>
    </figure>
  );
}

/** Khúc từ chừng này % tổng trở lên thì ghi số % ngay giữa khúc (khúc nhỏ chỉ ghi ở chú giải). */
const STACK_LABEL_MIN_PCT = 15;

/** Cột chồng 100%: mỗi phần cao theo tỷ trọng, khúc lớn ghi % giữa khúc; chú giải bên cạnh ghi tên, tỷ trọng và số tiền.
 *  `mirror`: từ màn `sm`, cột nằm bên phải và chú giải căn phải ở bên trái (nửa trái của cán cân đối xứng gương).
 *  Rê chuột vào khúc hoặc dòng chú giải thì làm nổi cặp tương ứng. */
export function StackColumn({ title, parts, colors, money, height = 260, mirror = false }: {
  title: string; parts: FinancialPart[]; colors: Record<string, string>; money: (vnd: number) => string; height?: number;
  mirror?: boolean;
}) {
  const [active, setActive] = useState<string | null>(null);
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const color = (k: string) => colors[k] ?? "var(--color-fin-asset-3)";
  const dim = (k: string) => active != null && active !== k && "opacity-45";
  return (
    <div className="flex min-w-0 flex-col gap-2" onMouseLeave={() => setActive(null)}>
      <span className={cx("text-xs font-semibold text-fg-2", mirror && "sm:text-right")}>{title}</span>
      <div className={cx("flex gap-3", mirror && "sm:flex-row-reverse")}>
        <div role="img" aria-label={`${title}: ${parts.map((p) => `${p.label} ${fmtRate(p.pct)}`).join(", ")}`}
          className="flex w-16 flex-none flex-col overflow-hidden rounded-md sm:w-[72px]" style={{ height }}>
          {parts.map((p) => {
            const h = (p.value / total) * height;
            return (
              <div key={p.key} onMouseEnter={() => setActive(p.key)}
                className={cx("relative grid min-h-px place-items-center border-b border-surface transition-opacity last:border-b-0", dim(p.key))}
                style={{ height: h, background: color(p.key) }} title={p.label}>
                {(p.pct ?? 0) >= STACK_LABEL_MIN_PCT && (
                  <span aria-hidden="true" className="font-mono text-xs font-semibold text-white tabular-nums [text-shadow:0_1px_2px_rgb(0_0_0/0.55)]">
                    {fmtDec1(p.pct)}%
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <ul className="m-0 flex min-w-0 flex-1 list-none flex-col justify-center gap-2 p-0">
          {parts.map((p) => (
            <li key={p.key} onMouseEnter={() => setActive(p.key)}
              className={cx("flex min-w-0 items-start gap-2 text-xs transition-opacity", mirror && "sm:flex-row-reverse sm:text-right", dim(p.key))}>
              <span aria-hidden="true" className="mt-0.5 size-2.5 flex-none rounded-sm" style={{ background: color(p.key) }} />
              <span className="min-w-0 flex-1">
                <span className="block leading-tight text-fg-2">{p.label}</span>
                <span className="font-mono text-[11px] text-muted tabular-nums">{fmtRate(p.pct)} · {money(p.value)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Đường cong qua các điểm, tiếp tuyến nằm ngang tại mỗi điểm nên không vọt quá giá trị hai kỳ kề nhau. */
function smoothPath(pts: { x: number; y: number }[]): string {
  return pts.map((q, i) => {
    if (i === 0) return `M${q.x},${q.y}`;
    const a = pts[i - 1];
    const mx = (a.x + q.x) / 2;
    return `C${mx},${a.y} ${mx},${q.y} ${q.x},${q.y}`;
  }).join(" ");
}

/** Nhiều đường tỷ lệ theo kỳ (biên lợi nhuận gộp, ròng; hệ số thanh toán...): trục có lưới ngang nét đứt, điểm nút ở mỗi
 *  kỳ, rê chuột hoặc chạm vào cột kỳ để xem số của các đường. Chuỗi đứt ở kỳ thiếu số. `refLine`: đường mốc ngang nét
 *  đứt có nhãn (hệ số thanh toán 1,0 lần), trục luôn chứa mốc này. */
export function LineSeries<P extends { period: string; label: string }>({ points, series: allSeries, label, height = 180, fmt, tick = fmtRate, refLine, toggleable = false }: {
  points: P[]; series: Series<P>[]; label: string; height?: number;
  /** Định dạng số trong hộp chú thích (ví dụ `fmtWeight`: 2 chữ số thập phân) */
  fmt: (v: number | null) => string;
  /** Cách ghi mốc trục (mặc định %) */
  tick?: (v: number) => string;
  refLine?: { value: number; label: string; color: string };
  /** Bấm chú giải để ẩn, hiện từng đường (trục tính lại theo đường đang hiện) */
  toggleable?: boolean;
}) {
  const { active, bind } = useActive();
  const { hidden, flip } = useHidden(allSeries.map((s) => s.key));
  const canToggle = toggleable && allSeries.length > 1;
  const series = allSeries.filter((s) => !hidden.has(s.key));
  const vals = [...points.flatMap((p) => series.map((s) => s.get(p))), refLine?.value].filter((v): v is number => v != null);
  const hi = niceCeil(Math.max(0, ...vals)) || 1;
  const lo = Math.min(0, ...vals) < 0 ? -niceCeil(-Math.min(...vals)) : 0;
  const pad = TOP_PAD_PX / 2;
  const box = height + TOP_PAD_PX;
  const yOf = (v: number) => pad + ((hi - v) / (hi - lo)) * height;
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + ((hi - lo) * k) / 4);
  const n = points.length || 1;
  const xOf = (i: number) => ((i + 0.5) / n) * 100;
  // Mỗi chuỗi tách thành các đoạn liền nhau (bỏ kỳ thiếu số)
  const runs = (s: Series<P>) => points.reduce<{ x: number; y: number }[][]>((acc, p, i) => {
    const v = s.get(p);
    if (v == null) acc.push([]);
    else acc[acc.length - 1].push({ x: xOf(i), y: yOf(v) });
    return acc;
  }, [[]]).filter((r) => r.length);
  return (
    <figure aria-label={label} className="m-0 flex flex-col gap-2">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {allSeries.map((s) => {
          const on = !hidden.has(s.key);
          return <LegendKey key={s.key} swatch={lineSwatch(s.color)} label={s.label} on={on}
            toggle={canToggle ? () => flip(s.key) : undefined} last={on && series.length === 1} />;
        })}
      </figcaption>
      <div className="flex gap-1.5">
        <div aria-hidden="true" className="relative w-10 flex-none text-right font-mono text-[10px] text-muted tabular-nums sm:text-[11px]" style={{ height: box }}>
          {ticks.map((t) => <span key={t} className="absolute inset-x-0 -translate-y-1/2" style={{ top: yOf(t) }}>{tick(t)}</span>)}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: box }}>
          {ticks.map((t) => (
            <div key={t} aria-hidden="true" className={cx("absolute inset-x-0 border-t", t === 0 ? "border-line-strong" : "border-dashed border-line")}
              style={{ top: yOf(t) }} />
          ))}
          {refLine && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0" style={{ top: yOf(refLine.value) }}>
              <div className="border-t-2 border-dashed" style={{ borderColor: refLine.color }} />
              <span className="absolute right-1 bottom-0.5 rounded-sm bg-surface/80 px-1 text-[11px] leading-tight font-semibold" style={{ color: refLine.color }}>
                {refLine.label}
              </span>
            </div>
          )}
          <svg aria-hidden="true" viewBox={`0 0 100 ${box}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible">
            {series.flatMap((s) => runs(s).map((r, j) => (
              <path key={`${s.key}-${j}`} d={smoothPath(r)} fill="none" stroke={s.color} strokeWidth="2.5"
                vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
            )))}
          </svg>
          {series.flatMap((s) => points.map((p, i) => {
            const v = s.get(p);
            return v == null ? null : (
              <span key={`${s.key}-${p.period}`} aria-hidden="true"
                className={cx("pointer-events-none absolute -translate-1/2 rounded-full border-2 border-surface transition-[width,height]", active === i ? "size-3.5" : "size-2.5")}
                style={{ left: `${xOf(i)}%`, top: yOf(v), background: s.color }} />
            );
          }))}
          <div role="img" aria-label={label} className="absolute inset-0 flex">
            {points.map((p, i) => (
              <div key={p.period} {...bind(i)}
                className={cx("relative min-w-0 flex-1 cursor-default rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-line-strong",
                  active === i && "bg-sunken/60")}>
                {active === i && (
                  <Tip index={i} count={points.length}>
                    <span className="font-semibold text-fg">{p.label}</span>
                    {series.map((s) => (
                      <span key={s.key} className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: s.color }} />
                        <span>{s.label}: <b className="font-mono text-fg tabular-nums">{fmt(s.get(p))}</b></span>
                      </span>
                    ))}
                  </Tip>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex gap-1.5">
        <div aria-hidden="true" className="w-10 flex-none" />
        <div className="flex min-w-0 flex-1">
          {points.map((p) => <PeriodLabel key={p.period} label={p.label} />)}
        </div>
      </div>
    </figure>
  );
}

export type DonutSlice = { key: string; label: string; value: number; color: string };

/** Vòng tròn khuyết tâm: mỗi phần dài theo giá trị; giữa vòng là `center`; chú giải bên cạnh (`legend` cho từng phần).
 *  Rê chuột vào phần vòng hoặc dòng chú giải thì làm nổi phần đó. */
export function Donut({ slices, label, center, legend, size = 168 }: {
  slices: DonutSlice[]; label: string; center: React.ReactNode; legend: (s: DonutSlice) => React.ReactNode; size?: number;
}) {
  const [active, setActive] = useState<string | null>(null);
  const R = 62;
  const C = 2 * Math.PI * R;
  const total = slices.reduce((a, s) => a + s.value, 0);
  const gap = slices.length > 1 ? 2 : 0;
  const starts = slices.reduce<number[]>((acc, s, i) => [...acc, i === 0 ? 0 : acc[i - 1] + (slices[i - 1].value / (total || 1)) * C], []);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
      <div className="relative flex-none" style={{ width: size, height: size }} onMouseLeave={() => setActive(null)}>
        <svg viewBox="0 0 160 160" className="size-full -rotate-90 overflow-visible" role="img" aria-label={label}>
          <circle cx="80" cy="80" r={R} fill="none" strokeWidth="20" className="stroke-raised" />
          {total > 0 && slices.map((s, i) => {
            const len = Math.max(0, (s.value / total) * C - gap);
            return (
              <circle key={s.key} cx="80" cy="80" r={R} fill="none" stroke={s.color} strokeWidth={active === s.key ? 26 : 20}
                className={cx("transition-[stroke-width,opacity] duration-150", active && active !== s.key && "opacity-40")}
                strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-starts[i]}
                onMouseEnter={() => setActive(s.key)} />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>
      </div>
      <ul className="m-0 flex w-full min-w-0 flex-1 list-none flex-col gap-1.5 p-0">
        {slices.map((s) => (
          <li key={s.key} onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)}
            className={cx("flex min-w-0 items-start gap-2 rounded-md px-1.5 py-1 text-xs transition-opacity", active && active !== s.key && "opacity-50")}>
            <span aria-hidden="true" className="mt-0.5 size-2.5 flex-none rounded-sm" style={{ background: s.color }} />
            <span className="min-w-0 flex-1">{legend(s)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type ChangeRow = { key: string; label: string; change: number; value: number; base: number };

/** Thanh ngang thay đổi theo khoản (đồng), chung một thang: số dương sang phải, số âm sang trái của đường 0 (đường 0 ở
 *  giữa khi có số âm). Nhóm có tiêu đề (Tài sản, Nguồn vốn); rê chuột, chạm hoặc focus một dòng để xem số hai kỳ. */
export function ChangeBars({ groups, colors, label, money, tip }: {
  groups: { title: string; rows: ChangeRow[] }[];
  colors: Record<string, string>;
  label: string;
  /** Chữ số thay đổi cuối dòng (có dấu) */
  money: (vnd: number) => string;
  /** Nội dung hộp chú thích của một dòng */
  tip: (r: ChangeRow) => React.ReactNode;
}) {
  const { active, bind } = useActive();
  const all = groups.flatMap((g) => g.rows);
  const max = Math.max(1, ...all.map((r) => Math.abs(r.change)));
  const hasNeg = all.some((r) => r.change < 0);
  const zero = hasNeg ? 50 : 0;               // vị trí đường 0 theo % bề rộng vùng thanh
  const span = hasNeg ? 50 : 100;
  // Chỉ số dòng toàn biểu đồ (cho trạng thái đang chỉ): dòng đầu của mỗi nhóm
  const starts = groups.reduce<number[]>((acc, g, gi) => [...acc, gi === 0 ? 0 : acc[gi - 1] + groups[gi - 1].rows.length], []);
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-3">
      {groups.map((g, gi) => (
        <div key={g.title} className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-fg-2">{g.title}</span>
          {g.rows.map((r, ri) => {
            const idx = starts[gi] + ri;
            const w = (Math.abs(r.change) / max) * span;
            return (
              <div key={r.key} {...bind(idx)}
                className={cx("relative grid cursor-default grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 rounded-sm px-1 py-0.5 outline-none",
                  "focus-visible:ring-2 focus-visible:ring-line-strong sm:grid-cols-[minmax(0,11rem)_1fr_auto]", active === idx && "bg-sunken")}>
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-fg-2">
                  <span aria-hidden="true" className="size-2 flex-none rounded-sm" style={{ background: colors[r.key] ?? "var(--color-fin-asset-3)" }} />
                  <span title={r.label} className="line-clamp-2 leading-tight">{r.label}</span>
                </span>
                <span aria-hidden="true" className="relative h-3.5">
                  {hasNeg && <span className="absolute inset-y-[-3px] border-l border-line-strong" style={{ left: `${zero}%` }} />}
                  <span className={cx("absolute inset-y-0 rounded-sm transition-opacity", active != null && active !== idx && "opacity-50")}
                    style={{ left: `${r.change < 0 ? zero - w : zero}%`, width: `${Math.max(w, r.change ? 0.8 : 0)}%`,
                      background: colors[r.key] ?? "var(--color-fin-asset-3)" }} />
                </span>
                <span className="w-20 text-right font-mono text-xs text-fg tabular-nums">{money(r.change)}</span>
                {active === idx && <Tip index={1} count={3}>{tip(r)}</Tip>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
