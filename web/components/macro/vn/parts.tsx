"use client";

// Mảnh dùng chung của trang Vĩ mô Việt Nam (#83, bản nâng cấp 12/2026): số kèm đơn vị nhỏ, mũi tên thay đổi trung tính,
// nhãn trạng thái dữ liệu (Đang hiệu lực, Chậm cập nhật, Mới) và đường diễn biến có khoảng dao động 12 tháng, chú thích
// khi rê chuột. Chỉ định dạng số API trả (wyckoff/macro_view.py), không tính chỉ báo.
//
// Màu: chiều tăng giảm của số vĩ mô không mặc định tốt hay xấu (tỷ giá tăng có lợi cho nhóm này, bất lợi cho nhóm kia),
// nên mũi tên dùng màu chữ trung tính; màu trạng thái chỉ dùng cho tình trạng dữ liệu, luôn kèm chữ.
import { useId, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { REASON_LABEL, macroChange, macroPeriodShort, macroValue } from "@/lib/macro";
import type { MacroChangeKind, MacroFreq, MacroIndicator } from "@/lib/types";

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

/** Thuật ngữ có giải thích khi rê chuột hoặc focus (người mới): gạch chân chấm. */
export function Term({ tip, children }: { tip: string; children: ReactNode }) {
  return (
    <abbr title={tip} className="cursor-help no-underline decoration-line-strong decoration-dotted underline-offset-2 hover:underline">
      {children}
    </abbr>
  );
}
