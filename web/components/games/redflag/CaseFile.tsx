"use client";

// Cột trái của bàn điều tra (#103): tài liệu kiểm toán chia nhóm chỉ tiêu (đèn chiếu theo phương án đang soi, viền vàng
// khi dùng kính lúp, khóa vào dòng bằng chứng khi đã kết luận) và biểu đồ đối chiếu dùng lại ComboChart của trang Phân
// tích cơ bản. Có kết luận thì con dấu PHÁ ÁN THÀNH CÔNG / BỎ LỌT RỦI RO đóng lên bìa hồ sơ.
import { Paperclip } from "lucide-react";
import { ComboChart, type Series } from "@/components/fundamental/charts";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtDec2, fmtInt, fmtPct, fmtRate } from "@/lib/format";
import { CHART_SPEC, ROW_GROUPS, chartPoints, changePct, fmtCell, tableRows, type ChartPoint, type ChartSpec, type RowKey, type TableRow } from "@/lib/games/redflag";
import { METRIC_LABEL, QUARTERS, type MetricKey, type Quad, type RedFlagCase } from "@/lib/games/redflagCases";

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

/** Nhãn quý gọn cho khung hẹp: Q4/2025 -> Q4/25 */
const shortQuarter = (q: string) => q.replace("/20", "/");

export function CaseFile({ c, highlight, verdict, hidden, spot = null }: {
  c: RedFlagCase;
  /** Đã dùng kính lúp: viền vàng dòng đáng chú ý */
  highlight: boolean;
  verdict: Verdict;
  /** Tạm dừng: che số liệu */
  hidden: boolean;
  /** Dòng đang chiếu đèn (phương án người chơi đang soi), null khi không chiếu */
  spot?: RowKey[] | null;
}) {
  const rows = tableRows(c);
  const no = String(c.no).padStart(2, "0");
  // Chỉ bật đèn chiếu khi phương án có dòng trong hồ sơ này; các dòng khác lùi lại
  const lit = spot && rows.some((r) => spot.includes(r.key)) ? spot : null;
  // Đã kết luận: khóa đèn vào dòng bằng chứng. Hồ sơ sạch là dấu hiệu khỏe, không tô đỏ.
  const healthy = c.kind === "clean";
  const proofBad = verdict != null && !verdict.solved && !healthy;
  const proofLabel = healthy ? "Khỏe" : proofBad ? "Red-Flag" : "Bằng chứng";
  return (
    <section aria-label={`Hồ sơ #${no}`} className="@container relative flex animate-game-rise flex-col overflow-hidden rounded-xl border border-game-redflag/30 bg-linear-to-b from-game-paper to-sunken shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_18px_40px_-24px_var(--color-game-shadow)]">
      {/* Hồ sơ mật: dải mép bìa màu vàng đất, kẹp giấy, dấu MẬT nghiêng; chỉ trang trí */}
      <div aria-hidden className="h-1 bg-[repeating-linear-gradient(90deg,var(--color-medal-gold)_0_18px,transparent_18px_26px)] opacity-60" />
      <Paperclip aria-hidden className="pointer-events-none absolute top-1 left-1/2 size-6 -translate-x-1/2 -rotate-12 text-muted/70" />
      <header className="relative border-b border-line px-3 py-3 @lg:px-4">
        {/* Chừa lề phải cho dấu MẬT và con dấu kết luận để chữ không bị che, không nhảy dòng */}
        <div className="pr-32 @lg:pr-52">
          <p className="m-0 flex flex-wrap items-center gap-2 font-mono text-xs font-bold tracking-wider text-game-redflag">
            <span className="rounded border border-game-redflag/50 px-1.5 py-0.5 whitespace-nowrap tabular-nums">CASE #{no}</span>
            <span className="hidden text-muted uppercase @sm:inline">Tài liệu kiểm toán</span>
          </p>
          <h2 className="m-0 mt-1 text-base leading-snug font-bold text-fg @lg:text-lg">{c.caseTitle}</h2>
          <p className="m-0 text-xs font-medium text-muted">{c.industry}</p>
        </div>
        <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-fg-2">{c.brief}</p>
        {!verdict && <span aria-hidden className="pointer-events-none absolute top-4 right-4 rotate-[-10deg] rounded border-2 border-game-missed/45 px-2 py-0.5 font-mono text-sm font-black tracking-[0.3em] text-game-missed/60 select-none">MẬT</span>}
        {verdict && <Stamp verdict={verdict} />}
      </header>

      <div className={cx("flex flex-col gap-3 px-2 py-3 @lg:px-3", hidden && "pointer-events-none blur-md select-none")} aria-hidden={hidden}>
        <div>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-y-px text-xs tabular-nums @lg:text-[13px]">
              <caption className="sr-only">Số liệu 4 quý của {c.caseTitle}, đơn vị tỷ đồng</caption>
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="px-1.5 py-1 text-left font-medium">Tỷ đồng</th>
                  {QUARTERS.map((q) => (
                    <th key={q} scope="col" className="px-0.5 py-1 text-right font-medium whitespace-nowrap @lg:px-1.5">
                      <span className="@lg:hidden">{shortQuarter(q)}</span><span className="hidden @lg:inline">{q}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-0.5 py-1 text-right font-medium whitespace-nowrap @lg:px-1.5">4 quý</th>
                </tr>
              </thead>
              {ROW_GROUPS.map((g) => {
                const inGroup = g.keys.flatMap((k) => rows.filter((r) => r.key === k));
                if (!inGroup.length) return null;
                return (
                  <tbody key={g.title}>
                    <tr>
                      <th scope="rowgroup" colSpan={6} className="border-b border-line px-1.5 pt-2 pb-0.5 text-left text-xs font-bold tracking-wide text-game-redflag uppercase">{g.title}</th>
                    </tr>
                    {inGroup.map((r) => {
                      const proof = verdict != null && r.suspect;
                      const mark = !verdict && highlight && r.suspect;
                      const beam = !verdict && (lit?.includes(r.key) ?? false);
                      const dim = (lit && !beam && !verdict) || (verdict && !proof);
                      return (
                        <tr key={r.key} data-spot={beam || undefined} data-proof={proof || undefined}
                          className={cx("transition-opacity duration-200",
                            // tô từng ô, vạch 3px ở mép trái
                            beam && "[&>*]:bg-game-spotlight [&>th]:text-medal-gold [&>th]:shadow-[inset_3px_0_0_var(--color-medal-gold)]",
                            mark && "[&>*]:bg-medal-gold/10 [&>th]:text-medal-gold [&>th]:shadow-[inset_2px_0_0_var(--color-medal-gold)]",
                            proof && (proofBad
                              ? "[&>*]:bg-game-missed/15 [&>th]:shadow-[inset_3px_0_0_var(--color-game-missed)]"
                              : "[&>*]:bg-game-solved/15 [&>th]:shadow-[inset_3px_0_0_var(--color-game-solved)]"),
                            !beam && !mark && !proof && "hover:[&>*]:bg-raised",
                            dim && "opacity-55")}>
                          <th scope="row" className={cx("rounded-l-md px-1.5 py-1 text-left leading-tight font-medium text-fg-2", r.unit !== "ty" && "italic")}>
                            {beam && <span aria-hidden className="mr-1 inline-block size-1.5 animate-blink rounded-full bg-medal-gold align-middle" />}
                            {r.label}
                            {proof && (
                              <span className={cx("ml-1.5 inline-block rounded px-1 text-[11px] font-bold whitespace-nowrap not-italic", proofBad ? "bg-game-missed/20 text-game-missed" : "bg-game-solved/20 text-game-solved")}>{proofLabel}</span>
                            )}
                          </th>
                          {r.values.map((v, i) => (
                            <td key={QUARTERS[i]} className={cx("px-0.5 py-1 text-right font-mono whitespace-nowrap @lg:px-1.5", v < 0 ? "text-neg" : "text-fg")}>{fmtCell(v, r.unit)}</td>
                          ))}
                          <td className="rounded-r-md px-0.5 py-1 text-right @lg:px-1.5"><Change values={r.values} unit={r.unit} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          </div>
          <p className="m-0 mt-1.5 px-1.5 text-xs leading-relaxed text-muted">
            Cột 4 quý: thay đổi từ {QUARTERS[0]} tới {QUARTERS[3]}. Dòng in nghiêng tính từ các dòng khác.
          </p>
        </div>

        <ContrastChart c={c} spec={CHART_SPEC[c.kind]} />
      </div>
    </section>
  );
}

/** Ô thay đổi 4 quý: màu dịu theo chiều tăng giảm của con số, không phán tốt xấu (để không gợi đáp án). */
function Change({ values, unit }: { values: Quad; unit: TableRow["unit"] }) {
  const diff = values[3] - values[0];
  // % chỉ có nghĩa khi hai mốc cùng dương; đổi dấu hoặc âm thì ghi chênh lệch tỷ đồng
  const text = unit === "ty"
    ? (values[0] > 0 && values[3] > 0 ? fmtPct(changePct(values)) : `${fmtSigned0(diff)} tỷ`)
    : unit === "pct" ? `${fmtSigned(diff)} điểm` : fmtSigned(diff, true);
  return (
    <span className={cx("inline-block rounded px-0.5 font-mono text-xs @lg:px-1 whitespace-nowrap", diff > 0 ? "bg-pos-soft text-pos" : diff < 0 ? "bg-neg-soft text-neg" : "text-muted")}>
      {text}
    </span>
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
    <div aria-hidden className="pointer-events-none absolute top-2 right-2 z-10 @lg:right-3">
      <div data-stamp className={cx(
        "flex max-w-28 animate-game-stamp flex-col items-center rounded-md border-[3px] border-double px-2 py-1 text-center font-black tracking-wider uppercase backdrop-blur-[1px] @lg:max-w-48",
        ok ? "border-game-solved bg-game-solved/15 text-game-solved" : "border-game-missed bg-game-missed/15 text-game-missed",
      )}>
        <span className="text-xs leading-tight @lg:text-base">{ok ? "Phá án thành công" : "Bỏ lọt rủi ro"}</span>
        <span className="font-mono text-xs font-bold tabular-nums">+{fmtInt(verdict.points)} Hạt Mầm</span>
      </div>
    </div>
  );
}
