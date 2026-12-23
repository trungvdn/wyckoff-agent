"use client";

// Cột kết hợp đường và đường theo kỳ, vẽ bằng khối div và SVG (không thêm thư viện), dùng ở trò chơi Thám Tử BCTC và Vòng Quay
// Khủng Hoảng; bốn tab báo cáo của trang Phân tích cơ bản vẽ ở reports/. Chỉ vẽ con số API trả về; phép chia ở đây là tỷ lệ để vẽ, không phải số hiển thị.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtRate, fmtTy } from "@/lib/format";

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

/** Khoảng trống trên vùng vẽ để số trên đỉnh cột cao nhất không chạm mép khung. */
const TOP_PAD_PX = 24;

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
