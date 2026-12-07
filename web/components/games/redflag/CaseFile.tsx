"use client";

// Cột trái của bàn điều tra (#103): bìa hồ sơ, bảng số liệu 4 quý (sáng dòng khi rê chuột, viền vàng dòng bất thường khi
// dùng kính lúp) và biểu đồ đối chiếu các chỉ số mấu chốt của dạng rủi ro. Biểu đồ dùng lại ComboChart của trang Phân tích
// cơ bản. Khi có kết luận, con dấu PHÁ ÁN THÀNH CÔNG / BỎ LỌT RỦI RO đóng lên bìa hồ sơ.
import { FolderOpen, Paperclip } from "lucide-react";
import { ComboChart, type Series } from "@/components/fundamental/charts";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtDec2, fmtInt, fmtPct, fmtRate } from "@/lib/format";
import { CHART_SPEC, chartPoints, changePct, fmtCell, tableRows, type ChartPoint, type ChartSpec, type RowKey } from "@/lib/games/redflag";
import { METRIC_LABEL, QUARTERS, type MetricKey, type RedFlagCase } from "@/lib/games/redflagCases";

/** Màu chỉ tiêu trên biểu đồ, token của trang Phân tích cơ bản. */
const COLOR: Record<MetricKey | "grossMargin" | "currentRatio", string> = {
  revenue: "var(--color-fin-revenue)",
  grossProfit: "var(--color-fin-gross-margin)",
  otherIncome: "var(--color-fin-net-margin)",
  netIncome: "var(--color-fin-profit)",
  cfo: "var(--color-fin-cf-operating)",
  receivables: "var(--color-fin-cost-selling)",
  inventory: "var(--color-fin-net-margin)",
  shortDebt: "var(--color-fin-liab-short)",
  currentAssets: "var(--color-fin-asset-2)",
  currentLiabilities: "var(--color-fin-liab-long)",
  fixedAssets: "var(--color-fin-asset-4)",
  grossMargin: "var(--color-fin-liquidity)",
  currentRatio: "var(--color-fin-liquidity)",
};

export type Verdict = { solved: boolean; points: number } | null;

export function CaseFile({ c, highlight, verdict, hidden, spot = null }: {
  c: RedFlagCase;
  /** Đã dùng kính lúp: viền vàng dòng bất thường */
  highlight: boolean;
  verdict: Verdict;
  /** Tạm dừng: che số liệu */
  hidden: boolean;
  /** Dòng đang chiếu đèn (phương án người chơi đang rê chuột), null khi không chiếu */
  spot?: RowKey[] | null;
}) {
  const rows = tableRows(c);
  // Chỉ bật đèn chiếu khi phương án có dòng trong hồ sơ này; các dòng khác lùi lại
  const lit = spot && rows.some((r) => spot.includes(r.key)) ? spot : null;
  return (
    <section aria-label={`Hồ sơ #${String(c.no).padStart(2, "0")}`} className="relative flex animate-game-rise flex-col overflow-hidden rounded-xl border border-medal-gold/25 bg-linear-to-b from-game-paper to-sunken shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_18px_40px_-24px_var(--color-game-shadow)]">
      {/* Hồ sơ mật: dải mép bìa màu vàng đất, kẹp giấy, dấu MẬT nghiêng; chỉ trang trí */}
      <div aria-hidden className="h-1 bg-[repeating-linear-gradient(90deg,var(--color-medal-gold)_0_18px,transparent_18px_26px)] opacity-60" />
      <Paperclip aria-hidden className="pointer-events-none absolute top-1 left-1/2 size-6 -translate-x-1/2 -rotate-12 text-muted/70" />
      {/* Dấu MẬT nằm ở lề phải đã chừa cho con dấu kết luận; có kết luận thì nhường chỗ */}
      {!verdict && <span aria-hidden className="pointer-events-none absolute top-5 right-4 rotate-[-10deg] rounded border-2 border-neg/45 px-2 py-0.5 font-mono text-sm font-black tracking-[0.3em] text-neg/55 select-none sm:right-8 sm:text-base">MẬT</span>}
      {/* Chừa sẵn lề phải cho con dấu (cả trước khi kết luận) để chữ không bị che và không nhảy dòng */}
      <header className="flex flex-wrap items-start gap-3 border-b border-line py-3 pr-32 pl-3 sm:pr-72 sm:pl-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-medal-gold/40 bg-medal-gold/10 text-medal-gold">
          <FolderOpen className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-mono text-xs font-semibold tracking-wider text-medal-gold">HỒ SƠ #{String(c.no).padStart(2, "0")}</p>
          <h2 className="m-0 text-base leading-snug font-bold text-fg sm:text-lg">{c.caseTitle}</h2>
          <p className="m-0 mt-0.5 text-[13px] leading-relaxed text-fg-2">
            <span className="mr-1.5 rounded bg-raised px-1.5 py-0.5 text-xs font-medium text-muted">{c.industry}</span>
            {c.brief}
          </p>
        </div>
      </header>

      <div className={cx("flex flex-col gap-4 px-3 py-3 sm:px-4", hidden && "pointer-events-none blur-md select-none")} aria-hidden={hidden}>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs text-muted">
            <span className="font-semibold tracking-wide text-fg-2 uppercase">Bằng chứng số liệu</span>
            <span>Đơn vị: tỷ đồng</span>
          </div>
          <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[520px] border-separate border-spacing-y-0.5 text-[13px]">
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="px-2 py-1 text-left font-medium">Chỉ tiêu</th>
                  {QUARTERS.map((q) => <th key={q} scope="col" className="px-2 py-1 text-right font-medium tabular-nums">{q}</th>)}
                  <th scope="col" className="px-2 py-1 text-right font-medium">4 quý</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const mark = highlight && r.suspect;
                  const beam = lit?.includes(r.key) ?? false;
                  // % chỉ có nghĩa khi hai mốc cùng dương; đổi dấu hoặc âm thì ghi chênh lệch tỷ đồng
                  const both = r.values[0] > 0 && r.values[3] > 0;
                  const ch = r.unit === "ty" && both ? changePct(r.values) : null;
                  return (
                    <tr key={r.key} data-spot={beam || undefined}
                      className={cx("group transition-[background-color,opacity,box-shadow] duration-200",
                        // đèn chiếu tô từng ô (nền của <tr> không vẽ viền bo), mép trái vạch vàng 3px
                        beam ? "[&>*]:bg-game-spotlight [&>th]:text-medal-gold [&>th]:shadow-[inset_3px_0_0_var(--color-medal-gold)]"
                          : mark ? "bg-medal-gold/10" : "hover:bg-raised",
                        lit && !beam && "opacity-45")}>
                      <th scope="row" className={cx("rounded-l-md px-2 py-1 text-left font-medium whitespace-nowrap", mark ? "text-medal-gold shadow-[inset_2px_0_0_var(--color-medal-gold)]" : "text-fg-2 group-hover:text-fg",
                        r.unit !== "ty" && "italic")}>
                        {r.label}
                      </th>
                      {r.values.map((v, i) => (
                        <td key={QUARTERS[i]} className={cx("px-2 py-1 text-right font-mono tabular-nums", v < 0 ? "text-neg" : "text-fg")}>{fmtCell(v, r.unit)}</td>
                      ))}
                      <td className="rounded-r-md px-2 py-1 text-right font-mono text-xs text-muted tabular-nums">
                        {r.unit === "ty"
                          ? (both ? fmtPct(ch) : `${fmtSigned0(r.values[3] - r.values[0])} tỷ`)
                          : r.unit === "pct" ? `${fmtSigned(r.values[3] - r.values[0])} điểm` : fmtSigned(r.values[3] - r.values[0], true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="m-0 mt-1 text-xs text-muted">Cột 4 quý: thay đổi từ {QUARTERS[0]} tới {QUARTERS[3]}. Dòng in nghiêng là tỷ lệ tính từ các dòng trên.</p>
        </div>

        <ContrastChart c={c} spec={CHART_SPEC[c.kind]} />
      </div>

      {verdict && <Stamp verdict={verdict} />}
    </section>
  );
}

const fmtSigned = (v: number, x = false) => `${v > 0 ? "+" : ""}${x ? fmtDec2(v) : fmtDec1(v)}`;
const fmtSigned0 = (v: number) => `${v > 0 ? "+" : ""}${fmtInt(v)}`;

function ContrastChart({ c, spec }: { c: RedFlagCase; spec: ChartSpec }) {
  const points = chartPoints(c);
  const bars: Series<ChartPoint>[] = spec.bars.map((k) => ({ key: k, label: METRIC_LABEL[k], color: COLOR[k], get: (p) => p[k] ?? null }));
  const ln = spec.line;
  const line: Series<ChartPoint> = { key: ln.key, label: ln.label, color: COLOR[ln.key], get: (p) => p[ln.key] ?? null };
  const lineFmt = ln.unit === "pct" ? (v: number) => `${fmtDec1(v)}%` : ln.unit === "x" ? (v: number) => `${fmtDec2(v)} lần` : (v: number) => `${fmtInt(v)} tỷ`;
  return (
    <div className="rounded-lg border border-line bg-surface/60 px-2.5 pt-2.5 pb-2 sm:px-3">
      <p className="m-0 mb-2 text-xs font-semibold tracking-wide text-fg-2 uppercase">Biểu đồ đối chiếu · {spec.title}</p>
      <ComboChart
        points={points} bar={bars} line={line} label={spec.title} height={130} negColor={false} maxNeg={0.8}
        lineAxis={ln.shared ? "left" : "right"}
        lineUnit={ln.unit === "pct" ? "%" : ln.unit === "x" ? "lần" : "tỷ đồng"}
        lineTick={ln.unit === "pct" ? fmtRate : ln.unit === "x" ? fmtDec2 : (v) => fmtInt(v)}
        barTick={(v) => fmtInt(v)}
        tooltip={(p) => (
          <>
            <span className="font-semibold text-fg">{p.label}</span>
            {bars.map((s) => <span key={s.key}>{s.label}: <b className="font-mono">{fmtInt(s.get(p))} tỷ</b></span>)}
            <span>{ln.label}: <b className="font-mono">{lineFmt(line.get(p) ?? 0)}</b></span>
          </>
        )}
      />
    </div>
  );
}

function Stamp({ verdict }: { verdict: NonNullable<Verdict> }) {
  const ok = verdict.solved;
  return (
    <div aria-hidden className="pointer-events-none absolute top-3 right-2 z-10 sm:top-4 sm:right-4">
      <div className={cx(
        "flex animate-game-stamp flex-col items-center rounded-md border-[3px] border-double px-2 py-1 sm:px-3 sm:py-1.5 font-black tracking-wider uppercase backdrop-blur-[1px]",
        ok ? "border-pos bg-pos-soft/80 text-pos" : "border-neg bg-neg-soft/80 text-neg",
      )}>
        <span className="max-w-24 text-center text-xs leading-tight sm:max-w-none sm:text-xl">{ok ? "Phá án thành công" : "Bỏ lọt rủi ro"}</span>
        {ok && <span className="font-mono text-xs font-bold sm:text-sm">+{fmtInt(verdict.points)} Hạt Mầm</span>}
        {!ok && verdict.points === 0 && <span className="font-mono text-xs font-bold opacity-80 sm:text-sm">+0 Hạt Mầm</span>}
      </div>
    </div>
  );
}
