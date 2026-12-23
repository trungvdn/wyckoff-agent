"use client";

// Phần dùng chung của bốn tab báo cáo (docs/financials.md#bốn-tab-báo-cáo): câu chuyện của kỳ đang xem (tiêu đề, bốn số), khung
// hình chính, nhóm nút chọn, đo bề rộng để vẽ SVG và khung cột theo kỳ (bấm một cột là chọn kỳ đó).
import { useCallback, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtPct2 } from "@/lib/format";
import type { FinancialPeriod, Financials, ReportFact } from "@/lib/types";
import { ChartLesson } from "../LessonDrawer";

export type ReportData = Required<Pick<Financials, "income" | "balance" | "cashflow" | "tables" | "periods">> & {
  detail: NonNullable<Financials["detail"]>; mode: NonNullable<Financials["mode"]>;
};
/** Kỳ đang xem: vị trí trong `periods` và hàm đổi kỳ, dùng chung cho cả bốn tab. */
export interface PeriodPick { at: number; pick: (i: number) => void }

export const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-muted" : x > 0 ? "text-pos" : "text-neg");
/** "quý" hoặc "năm" theo chế độ đang xem */
export const unitWord = (d: ReportData) => (d.mode === "year" ? "năm" : "quý");

/** Màu của từng khoản, giữ nguyên ở mọi hình để một khoản luôn một màu. */
export const COLORS: Record<string, string> = {
  cash: "--color-fin-tone-1", investments: "--color-fin-tone-2", receivables: "--color-fin-tone-3", inventory: "--color-fin-tone-4",
  other_short: "--color-fin-tone-5", fixed: "--color-fin-tone-6", other_long: "--color-fin-tone-7", other: "--color-fin-tone-5",
  short_liab: "--color-fin-liab-short", long_liab: "--color-fin-liab-long", liab: "--color-fin-liab-long", equity: "--color-fin-equity",
  revenue: "--color-fin-revenue", cogs: "--color-fin-tone-4", selling: "--color-fin-liab-short", admin: "--color-fin-liab-long",
  financial: "--color-fin-neutral", tax: "--color-fin-yoy", net: "--color-fin-profit",
  operating: "--color-fin-revenue", investing: "--color-fin-tone-5", financing: "--color-fin-liab-short", change: "--color-fin-profit",
};
const DEEP = new Set(["other_short", "fixed", "other_long", "other", "investing"]);
export const color = (key: string) => `var(${COLORS[key] ?? "--color-fin-neutral"})`;
/** Màu chữ đọc được trên nền của khoản đó */
export const ink = (key: string) => (DEEP.has(key) ? "var(--color-fin-ink-inv)" : "var(--color-fin-ink)");

/** Bề rộng thật của khung (px), 0 trước khi đo. SVG vẽ theo px nên chữ không bị co giãn. */
export function useWidth(): [(el: HTMLElement | null) => void | (() => void), number] {
  const [w, setW] = useState(0);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function Seg<K extends string>({ label, value, items, onChange }: {
  label: string; value: K; items: readonly (readonly [K, string])[]; onChange: (k: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-none rounded-lg border border-line-strong bg-sunken p-0.5">
      {items.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}
          className={cx("h-10 cursor-pointer rounded-md px-2.5 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-pos sm:h-[30px]",
            k === value ? "bg-raised font-semibold text-fg" : "font-medium text-fg-2 hover:text-fg")}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Tiêu đề một hình: tên, nhãn bài học, nút phụ và câu cách đọc. `id` khớp bảng FUNDAMENTAL_CHARTS (wyckoff/course.py). */
export function FigureHead({ id, title, children, extra }: { id: string; title: string; children?: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <h2 id={id} className="m-0 min-w-0 text-lg leading-snug font-semibold tracking-[-0.01em] text-balance text-fg sm:text-xl">{title}</h2>
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5"><ChartLesson chart={id} />{extra}</div>
      </div>
      {children && <p className="m-0 mt-1 max-w-[74ch] text-sm text-muted">{children}</p>}
    </div>
  );
}

/** Giữ số và đơn vị trên cùng một dòng: "2.304,9 tỷ" không bị ngắt ở giữa. */
export const glue = (s: string) => s.replace(/(\d) (tỷ|lần|đồng|điểm|ngày|tháng|quý|năm)/g, "$1\u00a0$2");

/** Khối mở, ngăn nhau bằng một đường kẻ thay cho thẻ. */
export const BAND = "border-b border-line py-7 sm:py-9";
/** Khối cuối trang: đường kẻ do phần nguồn số liệu bên dưới vẽ */
export const LAST_BAND = "py-7 sm:py-9";
export const TWO = `${BAND} grid grid-cols-1 gap-8 wide:grid-cols-2 wide:gap-13`;
export const PLOT = "min-w-0 rounded-xl border border-line bg-surface px-3 pt-3.5 pb-3 sm:px-5 sm:pt-4.5";

/** Đầu mỗi tab: bên trái là câu trả lời của kỳ đang xem và bốn số, bên phải là hình chính. */
export function Story({ title, lead, facts, children, below }: {
  title: string; lead: string; facts?: ReportFact[]; children: React.ReactNode; below?: React.ReactNode;
}) {
  return (
    <div className={`${BAND} grid grid-cols-1 gap-8 pt-5! sm:pt-7! wide:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] wide:gap-13`}>
      <div className="min-w-0">
        <h2 aria-live="polite" className="m-0 text-[clamp(26px,2.9vw,42px)] leading-[1.14] font-semibold tracking-[-0.03em] text-balance text-fg">{glue(title)}</h2>
        <p className="m-0 mt-3.5 max-w-[50ch] text-base text-fg-2">{glue(lead)}</p>
        {facts && (
          <dl className="m-0 mt-8 wide:mt-14">
            {facts.map((f) => (
              <div key={f.text} className="grid grid-cols-[104px_minmax(0,1fr)] items-baseline gap-x-4 border-t border-line py-3.5 sm:grid-cols-[118px_minmax(0,1fr)]">
                <dt className="text-sm text-fg-2 tabular-nums">
                  {glue(f.text)}{f.change != null && <> <span className={cx("font-medium", tone(f.change))}>{fmtPct2(f.change)}</span></>}{f.after && ` ${f.after}`}
                </dt>
                <dd className="order-first m-0 text-[21px] leading-[1.3] font-semibold whitespace-nowrap text-fg tabular-nums">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {below}
      </div>
      {children}
    </div>
  );
}

/** Kỳ thiếu chỉ tiêu để dựng hình: nói rõ và chỉ việc làm tiếp, bảng số bên dưới vẫn hiện. */
export function MissingPeriod({ label, what }: { label: string; what: string }) {
  return (
    <div role="status" className={BAND}>
      <h2 className="m-0 text-xl font-semibold text-fg">Báo cáo {label} thiếu số liệu để dựng hình</h2>
      <p className="m-0 mt-2 max-w-[70ch] text-sm text-fg-2">Nguồn chưa có đủ {what} của kỳ này. Chọn kỳ khác bằng nút ‹ › ở thanh trên, hoặc xem các dòng đã có trong bảng bên dưới.</p>
    </div>
  );
}

export function Missing({ children }: { children: React.ReactNode }) {
  return <p role="status" className="m-0 mt-4 rounded-lg bg-sunken px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

/** Tọa độ của khung cột theo kỳ */
export interface ColumnBox { w: number; slot: number; x: (i: number) => number; sel: number; narrow: boolean }

/** Khung vẽ theo kỳ: dải nền ở kỳ đang xem, nhãn kỳ dưới chân; bấm cột nào chọn kỳ đó (bàn phím dùng nút ‹ › hoặc đầu bảng). */
export function PeriodColumns({ periods, at, pick, height, label, children }: {
  periods: FinancialPeriod[]; height: number;
  /** Tóm tắt hình cho trình đọc màn hình; số đầy đủ ở bảng báo cáo dưới trang */
  label: string;
  children: (b: ColumnBox) => React.ReactNode;
} & PeriodPick) {
  const [ref, w] = useWidth();
  const n = periods.length;
  const slot = w / n;
  const narrow = w < 520;
  const x = (i: number) => slot * (i + 0.5);
  return (
    <div ref={ref} style={{ height }} className="mt-3 min-w-0">
      {w > 0 && (
        <svg role="img" aria-label={label} width={w} height={height} className="block overflow-visible text-[13px] tabular-nums">
          <rect x={slot * at} y={0} width={slot} height={height} rx={6} fill="var(--color-raised)" opacity={0.55} />
          {children({ w, slot, x, sel: at, narrow })}
          {periods.map((p, i) => (
            <g key={p.period}>
              <text x={x(i)} y={height - 7} textAnchor="middle" fontSize={narrow ? 11 : 12} fontWeight={i === at ? 600 : 400}
                fill={i === at ? "var(--color-fg)" : "var(--color-muted)"}>{narrow ? p.label.replace(/\/20(\d\d)$/, "/$1") : p.label}</text>
              <rect x={slot * i} y={0} width={slot} height={height} fill="transparent" className="cursor-pointer" onClick={() => pick(i)}><title>{`Xem ${p.label}`}</title></rect>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

/** Chữ có viền màu nền để không lẫn vào đường kẻ bên dưới */
export const HALO = { paintOrder: "stroke" as const, strokeWidth: 4, strokeLinejoin: "round" as const };

/** Các đoạn liền nhau có số, để thiếu số thì đứt đường */
export function runs(values: (number | null)[]): number[][] {
  const out: number[][] = [[]];
  values.forEach((v, i) => { if (v == null) out.push([]); else out[out.length - 1].push(i); });
  return out.filter((r) => r.length > 0);
}
