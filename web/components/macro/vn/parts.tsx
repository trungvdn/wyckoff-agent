"use client";

// Mảnh dùng chung của trang Vĩ mô Việt Nam (#83, bản nâng cấp 12/2026): số kèm đơn vị nhỏ, mũi tên thay đổi trung tính,
// nhãn trạng thái dữ liệu (Đang hiệu lực, Chậm cập nhật, Mới) và đường diễn biến có khoảng dao động 12 tháng, chú thích
// khi rê chuột. Chỉ định dạng số API trả (wyckoff/macro_view.py), không tính chỉ báo.
//
// Màu: chiều tăng giảm của số vĩ mô không mặc định tốt hay xấu (tỷ giá tăng có lợi cho nhóm này, bất lợi cho nhóm kia),
// nên mũi tên dùng màu chữ trung tính; màu trạng thái chỉ dùng cho tình trạng dữ liệu, luôn kèm chữ.
import { Info } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import { REASON_LABEL, macroChange, macroParts, macroPeriodLong, macroPeriodShort, macroValue } from "@/lib/macro";
import type { MacroChangeKind, MacroFreq, MacroIndicator } from "@/lib/types";

/** Số lớn kèm đơn vị nhỏ hơn: `5,09` `%`. */
export function ValueText({ v, unit, className, unitClass }: { v: number | null | undefined; unit: string; className?: string; unitClass?: string }) {
  const p = macroParts(v, unit);
  return (
    <span className={cx("font-mono font-semibold tracking-tight whitespace-nowrap text-fg tabular-nums", className)}>
      {p.num}
      {p.unit && <span className={cx("ml-1 font-sans text-[0.55em] font-medium tracking-normal text-muted", unitClass)}>{p.unit}</span>}
    </span>
  );
}

/** Thay đổi kèm mũi tên, màu trung tính: `▲ +0,01 điểm %`, `▼ -1,45%`, `= Không đổi`. */
export function Delta({ c, kind, unit, className, suffix }: {
  c: number | null | undefined; kind: MacroChangeKind; unit: string; className?: string; suffix?: ReactNode;
}) {
  if (c == null) return <span className={cx("text-muted", className)}>—</span>;
  const arrow = c > 0 ? "▲" : c < 0 ? "▼" : "=";
  return (
    <span className={cx("inline-flex items-baseline gap-1 whitespace-nowrap text-fg-2 tabular-nums", className)}>
      <span aria-hidden="true" className="text-[0.75em] text-muted">{arrow}</span>
      <span className="font-mono">{c === 0 ? "Không đổi" : macroChange(c, kind, unit)}</span>
      {suffix && <span className="font-sans text-muted">{suffix}</span>}
    </span>
  );
}

export type DataStatus = { label: string; tone: "macro" | "warn" | "muted"; title: string };

/** Tình trạng dữ liệu của chỉ số theo tần suất công bố (`freshness` do server tính): chậm cập nhật (kỳ sau lẽ ra đã có,
 *  chuỗi ngày quá hạn), đang hiệu lực (lãi suất điều hành), mới cập nhật. Bản API cũ chưa có `freshness` thì dùng
 *  `late`, `stale`, `fresh`. */
export function dataStatus(c: MacroIndicator): DataStatus | null {
  if (!c.latest) return null;
  const f = c.freshness;
  if (f) {
    const why = f.reason && f.reason !== "on_time" ? ` Lý do: ${REASON_LABEL[f.reason].toLowerCase()}.` : "";
    if (f.state === "late")
      return { label: "Chậm cập nhật", tone: "warn",
        title: `Chưa có số ${f.next_period ? macroPeriodShort(f.next_period, c.freq) : "kỳ mới"}: thường công bố khoảng ${f.expected ? fmtDate(f.expected) : "—"}. Số đang hiện là ${macroPeriodShort(c.latest.period, c.freq)}.${why}` };
    if (f.state === "stale")
      return { label: "Chậm cập nhật", tone: "warn", title: `Số mới nhất ngày ${fmtDate(c.latest.period)}, ${c.age_days ?? "—"} ngày chưa có số mới.${why}` };
    if (f.state === "waiting")
      return { label: "Chờ nguồn", tone: "muted", title: `Kỳ ${f.next_period ? macroPeriodShort(f.next_period, c.freq) : "mới"} đã kết thúc, nguồn thường công bố khoảng ${f.expected ? fmtDate(f.expected) : "—"}. Số đang hiện là ${macroPeriodShort(c.latest.period, c.freq)}.` };
    if (f.state === "effective") return { label: "Đang hiệu lực", tone: "macro", title: `Mức này áp dụng từ ${fmtDate(c.latest.period)} tới nay` };
    if (f.state === "new") return { label: "Mới cập nhật", tone: "macro", title: `Công bố ${c.latest.published_est ? "khoảng " : ""}${fmtDate(c.latest.published)}` };
    return null;
  }
  if (c.late)
    return { label: "Chậm cập nhật", tone: "warn",
      title: `Kỳ ${c.late.period ? macroPeriodShort(c.late.period, c.freq) : "mới"} dự kiến công bố ${c.late.estimated ? "khoảng " : ""}${fmtDate(c.late.date)}, hệ thống chưa có số` };
  if (c.stale)
    return { label: "Chậm cập nhật", tone: "warn", title: `Số mới nhất ngày ${fmtDate(c.latest.period)}, ${c.age_days} ngày chưa có số mới` };
  if (c.step) return { label: "Đang hiệu lực", tone: "macro", title: `Mức này áp dụng từ ${fmtDate(c.latest.period)} tới nay` };
  if (c.fresh) return { label: "Mới", tone: "macro", title: `Công bố ${fmtDate(c.latest.published)}` };
  return null;
}

export function StatusBadge({ s, className }: { s: DataStatus | null; className?: string }) {
  if (!s) return null;
  return (
    <span title={s.title} className={cx(
      "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-1.5 text-[10px] leading-4 font-semibold whitespace-nowrap",
      s.tone === "warn" ? "border-notice-warn/40 bg-notice-warn/10 text-notice-warn"
        : s.tone === "macro" ? "border-macro/40 bg-macro/10 text-macro" : "border-line-strong text-muted",
      className,
    )}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", s.tone === "warn" ? "bg-notice-warn" : s.tone === "macro" ? "bg-macro" : "bg-muted")} />
      {s.label}
      <span className="sr-only">: {s.title}</span>
    </span>
  );
}

/** Kỳ của số mới nhất: "Tháng 10/2026"; chỉ số giữ mức: "Hiệu lực từ 19/06/2023". */
export const cardPeriod = (c: MacroIndicator) =>
  !c.latest ? "Chưa có số liệu" : c.step ? `Hiệu lực từ ${fmtDate(c.latest.period)}` : macroPeriodLong(c.latest.period, c.freq);

/** Đường diễn biến: nét `macro`, dải khoảng dao động 12 kỳ (`band`), đường ngưỡng (`line`, PMI 50), chú thích kỳ và giá
 *  trị khi rê chuột hoặc chạm. Chỉ vẽ số API trả, không làm mượt. */
export function Spark({ values, periods, freq, unit, band, line, label, className, interactive = true, color = "var(--color-macro)" }: {
  values: number[]; periods?: string[]; freq: MacroFreq; unit: string; label: string; className?: string;
  band?: { min: number; max: number } | null; line?: number | null; interactive?: boolean; color?: string;
}) {
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  if (values.length < 2) {
    return (
      <div aria-hidden="true" className={cx("grid place-items-center rounded-md border border-dashed border-line text-[11px] text-faint", className)}>
        Chưa đủ kỳ để vẽ
      </div>
    );
  }
  const W = 200, H = 48, PAD = 4;
  const all = [...values, ...(band ? [band.min, band.max] : []), ...(line != null ? [line] : [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
  const x = (i: number) => (i / (values.length - 1)) * W;
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  const i = hover ?? values.length - 1;
  const bandX = x(Math.max(0, values.length - 12));
  return (
    <div className={cx("relative", className)}
      onPointerMove={interactive ? (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setHover(Math.max(0, Math.min(values.length - 1, Math.round(((e.clientX - r.left) / r.width) * (values.length - 1)))));
      } : undefined}
      onPointerLeave={interactive ? () => setHover(null) : undefined}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className="block size-full overflow-visible">
        <defs>
          <linearGradient id={`vs-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.2" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {band && band.max > band.min && (
          <rect x={bandX} width={W - bandX} y={y(band.max)} height={Math.max(1, y(band.min) - y(band.max))} fill={color} fillOpacity="0.07" />
        )}
        {line != null && (
          <line x1="0" x2={W} y1={y(line)} y2={y(line)} stroke="var(--color-line-strong)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        )}
        <path d={`${path} L${W},${H} L0,${H} Z`} fill={`url(#vs-${gid})`} />
        <path d={path} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {hover != null && <line x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="var(--color-fg-2)" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />}
      </svg>
      <span aria-hidden="true" className="pointer-events-none absolute size-1.5 -translate-1/2 rounded-full ring-2 ring-surface"
        style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(values[i]) / H) * 100}%`, background: color }} />
      {hover != null && periods?.[hover] && (
        <span aria-hidden="true"
          className={cx("pointer-events-none absolute -top-7 z-10 rounded border border-line-strong bg-raised px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-fg tabular-nums shadow-sm",
            hover > values.length / 2 ? "right-0" : "left-0")}>
          {macroPeriodShort(periods[hover], freq === "D" ? "M" : freq)} · {macroValue(values[hover], unit)}
        </span>
      )}
    </div>
  );
}

/** Vị trí kỳ hiện tại trong khoảng dao động 12 kỳ gần nhất: thanh từ thấp nhất tới cao nhất, chấm tròn là kỳ hiện tại.
 *  Rê chuột hoặc focus hiện thấp nhất, cao nhất, hiện tại kèm kỳ (`periods`: kỳ của từng số, để tìm kỳ của min, max). */
export function RangeBar({ value, range, unit, freq, values, periods, period }: {
  value: number; range: { min: number; max: number; n: number }; unit: string; freq: MacroFreq;
  values?: number[]; periods?: string[]; period?: string;
}) {
  const span = range.max - range.min;
  const pos = span > 0 ? Math.min(1, Math.max(0, (value - range.min) / span)) : 0.5;
  const word = freq === "Q" ? "quý" : "tháng";
  const f = freq === "D" ? "M" : freq;
  // kỳ của mức thấp nhất, cao nhất trong n kỳ cuối của đường diễn biến (cùng nguồn số với range12)
  const tail = values && periods ? values.slice(-range.n).map((v, i) => ({ v, p: periods.slice(-range.n)[i] })) : [];
  const at = (x: number) => tail.findLast((t) => t.v === x)?.p;
  const pMin = at(range.min), pMax = at(range.max);
  const tip = `Vị trí kỳ hiện tại trong ${range.n} ${word} gần nhất`;
  return (
    <div tabIndex={0} aria-label={`${tip}: thấp nhất ${macroValue(range.min, unit)}, cao nhất ${macroValue(range.max, unit)}, hiện tại ${macroValue(value, unit)}`}
      className="group/rb relative z-10 flex flex-col gap-1 rounded focus-visible:outline-2 focus-visible:outline-macro">
      <div className="relative h-1 rounded-full bg-sunken">
        <span aria-hidden="true" className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-fg-2 ring-2 ring-surface" style={{ left: `${pos * 100}%` }} />
      </div>
      <div className="flex justify-between gap-2 font-mono text-[11px] text-muted tabular-nums">
        <span>{macroValue(range.min, unit)}</span>
        <span className="font-sans text-muted"><span aria-hidden="true" className="mr-1 inline-block size-1.5 rounded-full bg-fg-2 align-middle" />kỳ này trong {range.n} {word}</span>
        <span>{macroValue(range.max, unit)}</span>
      </div>
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-20 mb-1.5 hidden w-full min-w-52 flex-col gap-0.5 rounded-md border border-line-strong bg-raised px-2.5 py-2 text-[11px] text-fg-2 shadow-lg tabular-nums group-hover/rb:flex group-focus-visible/rb:flex">
        <span className="font-semibold text-fg">{tip}</span>
        <span className="flex justify-between gap-3"><span className="text-muted">Thấp nhất{pMin ? ` (${macroPeriodShort(pMin, f)})` : ""}</span><span className="font-mono">{macroValue(range.min, unit)}</span></span>
        <span className="flex justify-between gap-3"><span className="text-muted">Cao nhất{pMax ? ` (${macroPeriodShort(pMax, f)})` : ""}</span><span className="font-mono">{macroValue(range.max, unit)}</span></span>
        <span className="flex justify-between gap-3"><span className="text-muted">Hiện tại{period ? ` (${macroPeriodShort(period, f)})` : ""}</span><span className="font-mono font-semibold text-fg">{macroValue(value, unit)}</span></span>
        <span className="flex justify-between gap-3"><span className="text-muted">Vị trí trong biên</span><span className="font-mono">{span > 0 ? `${fmtInt(Math.round(pos * 100))}%` : "—"}</span></span>
        <span className="text-faint">Chấm tròn trên thanh là kỳ hiện tại; 0% là mức thấp nhất, 100% là mức cao nhất của {range.n} {word}.</span>
      </span>
    </div>
  );
}

/** Biểu tượng "i" có chú thích khi rê chuột hoặc focus (cách tính, chi tiết thống kê). `align` canh chú thích. */
export function InfoTip({ text, label = "Chi tiết", align = "left", className }: { text: string; label?: string; align?: "left" | "right"; className?: string }) {
  return (
    <span className={cx("group/it relative z-10 inline-flex", className)}>
      <button type="button" aria-label={`${label}: ${text}`} onClick={(e) => e.stopPropagation()}
        className="grid size-5 cursor-help place-items-center rounded text-faint transition-colors duration-150 hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-macro">
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      <span role="tooltip" className={cx("pointer-events-none absolute top-full z-30 mt-1 hidden w-64 rounded-md border border-line-strong bg-raised px-2.5 py-2 text-left text-xs leading-snug font-normal text-fg-2 shadow-lg group-hover/it:block group-focus-within/it:block",
        align === "right" ? "right-0" : "left-0")}>
        {text}
      </span>
    </span>
  );
}

/** Thuật ngữ có giải thích khi rê chuột hoặc focus (người mới): gạch chân chấm. */
export function Term({ tip, children }: { tip: string; children: ReactNode }) {
  return (
    <abbr title={tip} className="cursor-help no-underline decoration-line-strong decoration-dotted underline-offset-2 hover:underline">
      {children}
    </abbr>
  );
}
