"use client";

// Debriefing của Thống Đốc Ngân Hàng (#103): danh hiệu nhiệm kỳ, Hạt Mầm (biên nhận ví chung), 3 biểu đồ đường của chỉ số
// qua 6 quý trên nền vùng an toàn, bảng từng quý (biến cố, quyết định của bạn, quyết định tối ưu, an toàn) và, ở kịch bản
// khủng hoảng, bài học lịch sử kèm diễn biến VN-Index. Nút chơi lại, đổi kịch bản; về Sảnh qua biên nhận và nút ở đầu trang.
import { motion } from "framer-motion";
import { Award, Check, Landmark, RotateCcw, Shuffle, X } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import {
  MAX_SEEDS, METRICS, POLICY_SHORT, QUARTERS, TITLE, TITLE_BONUS, allSafe, fmtMetric, fmtRateValue, rankOf, totalSeeds,
  type MetricKey, type QuarterResult, type Run,
} from "@/lib/games/governor";
import type { Macro } from "@/lib/games/governorEvents";
import { GAMES_HREF } from "@/lib/market";

export function GovernorDebrief({ run, results, best, newRecord, receipt, onReplay, onChangeMode }: {
  run: Run; results: QuarterResult[]; best: number; newRecord: boolean; receipt: React.ReactNode; onReplay: () => void; onChangeMode: () => void;
}) {
  const rank = rankOf(results);
  const seeds = totalSeeds(results);
  const champion = allSafe(results);
  const safe = results.filter((r) => r.safe).length;
  const optimal = results.filter((r) => r.optimal).length;
  const series: Macro[] = [run.start, ...results.map((r) => r.after)];
  const finalRate = results.at(-1)?.rate ?? run.startRate;
  return (
    <section aria-labelledby="gov-debrief" className="mx-auto flex w-full max-w-[1040px] animate-game-rise flex-col gap-4">
      <div className="game-card-hi relative overflow-hidden rounded-2xl px-4 py-5 text-center sm:px-7">
        <div aria-hidden className={cx("pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full blur-3xl", champion ? "bg-medal-gold/20" : "bg-game-governor/12")} />
        <div className="relative flex flex-col items-center gap-2">
          <motion.span initial={{ scale: 0.4, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}
            className={cx("grid size-16 place-items-center rounded-2xl border-2", champion ? "border-medal-gold bg-medal-gold/15 text-medal-gold" : "border-game-governor/60 bg-game-governor/10 text-game-governor")}>
            {champion ? <Award className="size-8" aria-hidden /> : <Landmark className="size-8" aria-hidden />}
          </motion.span>
          <p className="m-0 text-sm text-muted">{run.name} · kết thúc nhiệm kỳ</p>
          <h1 id="gov-debrief" className="m-0 text-[26px] leading-tight font-black text-fg sm:text-[32px]">{rank.title}</h1>
          <p className="m-0 max-w-[60ch] text-[15px] text-fg-2">{rank.note}</p>
          <dl className="m-0 mt-2 grid w-full max-w-[640px] grid-cols-2 gap-2 sm:grid-cols-4">
            <Num label="Hạt Mầm" value={`+${fmtInt(seeds)}`} sub={`tối đa ${fmtInt(MAX_SEEDS)}`} gold />
            <Num label="Quý an toàn" value={`${safe}/${QUARTERS}`} sub={champion ? `có thưởng +${TITLE_BONUS}` : `${TITLE}: đủ ${QUARTERS}`} />
            <Num label="Quyết định tối ưu" value={`${optimal}/${QUARTERS}`} />
            <Num label="Lãi suất cuối kỳ" value={fmtRateValue(finalRate)} sub={`đầu kỳ ${fmtRateValue(run.startRate)}`} />
          </dl>
          <p className="m-0 text-xs text-muted">
            Kỷ lục: <b className="font-mono text-fg tabular-nums">{fmtInt(best)}</b> Hạt Mầm{newRecord && <span className="ml-1.5 font-bold text-medal-gold">Kỷ lục mới</span>}
          </p>
          {receipt}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {METRICS.map((m) => <Spark key={m.key} k={m.key} values={series.map((s) => s[m.key])} />)}
      </div>

      {run.outcome && (
        <div className="flex gap-3 rounded-2xl border border-game-governor/40 bg-game-governor/8 px-4 py-3.5">
          <Landmark className="mt-0.5 size-5 shrink-0 text-game-governor" aria-hidden />
          <div>
            <p className="m-0 text-sm font-bold text-fg">Bài học {run.name}</p>
            <p className="m-0 max-w-[80ch] text-[13px] leading-relaxed text-fg-2">{run.outcome}</p>
          </div>
        </div>
      )}

      <div className="game-card overflow-x-auto rounded-2xl">
        <table className="w-full border-collapse text-left text-[13px]">
          <caption className="px-4 pt-3 pb-1 text-left text-sm font-bold text-fg">Nhật ký 6 quý</caption>
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="px-4 py-2 font-semibold">Quý</th>
              <th className="px-2 py-2 font-semibold">Biến cố</th>
              <th className="px-2 py-2 font-semibold">Bạn chọn</th>
              <th className="hidden px-2 py-2 font-semibold sm:table-cell">Tối ưu</th>
              <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">Lãi suất</th>
              <th className="px-4 py-2 text-right font-semibold">An toàn</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {results.map((r, i) => (
              <tr key={r.event.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2 align-top font-mono whitespace-nowrap text-fg-2">{r.event.when === r.event.scope ? `Q${i + 1}` : r.event.when}</td>
                <td className="px-2 py-2 text-fg">
                  {r.event.title}
                  <span className="block text-xs text-muted sm:hidden">Tối ưu: {POLICY_SHORT[r.event.best]} · lãi suất {fmtRateValue(r.rate)}</span>
                </td>
                <td className={cx("px-2 py-2 font-semibold", r.optimal ? "text-pos" : "text-notice-warn")}>{r.choice ? POLICY_SHORT[r.choice] : "Hết giờ"}</td>
                <td className="hidden px-2 py-2 text-fg-2 sm:table-cell">{POLICY_SHORT[r.event.best]}</td>
                <td className="hidden px-2 py-2 text-right font-mono text-fg-2 sm:table-cell">{fmtRateValue(r.rate)}</td>
                <td className="px-4 py-2 text-right">
                  {r.safe ? <Check className="ml-auto size-4 text-pos" aria-label="An toàn" /> : <X className="ml-auto size-4 text-neg" aria-label="Ra khỏi vùng" />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={onReplay}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-bold text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] hover:bg-pos-hover active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
          <RotateCcw className="size-4" aria-hidden />Chơi lại kịch bản này
        </button>
        <button type="button" onClick={onChangeMode}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-raised px-5 text-sm font-semibold text-fg hover:border-game-governor focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-governor">
          <Shuffle className="size-4" aria-hidden />Chọn kịch bản khác
        </button>
        <Link href={GAMES_HREF}
          className="inline-flex h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-fg-2 underline decoration-dotted underline-offset-4 hover:text-fg">
          Về Sảnh Gieo Hạt
        </Link>
      </div>
      <p className="m-0 text-center text-xs text-muted">Mô phỏng giáo dục về chính sách tiền tệ, không phải dự báo hay khuyến nghị mua bán.</p>
    </section>
  );
}

function Num({ label, value, sub, gold }: { label: string; value: string; sub?: string; gold?: boolean }) {
  return (
    <div className="rounded-xl bg-sunken px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-xl font-black tabular-nums", gold ? "text-medal-gold" : "text-fg")}>{value}</dd>
      {sub && <dd className="m-0 text-[11px] text-muted">{sub}</dd>}
    </div>
  );
}

const W = 300;
const H = 120;
const PAD = 14;

/** Biểu đồ đường nhỏ của một chỉ số: điểm đầu kỳ và 6 quý, nền vùng an toàn, điểm ra khỏi vùng tô đỏ. */
function Spark({ k, values }: { k: MetricKey; values: number[] }) {
  const m = METRICS.find((x) => x.key === k)!;
  const [lo, hi] = [Math.min(m.range[0], ...values), Math.max(m.range[1], ...values)];
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - PAD * 2);
  const x = (i: number) => PAD + (i / (values.length - 1)) * (W - PAD * 2);
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const out = (v: number) => v < m.safe[0] - 1e-9 || v > m.safe[1] + 1e-9;
  return (
    <figure className="game-card m-0 flex flex-col gap-1 rounded-2xl px-3 pt-3 pb-2">
      <figcaption className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-semibold text-fg">{m.name}</span>
        <span className={cx("font-mono font-bold tabular-nums", out(values.at(-1)!) ? "text-neg" : "text-fg")}>{fmtMetric(k, values.at(-1)!)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${m.name} qua 6 quý: ${values.map((v) => fmtMetric(k, v)).join(", ")}`}>
        <rect x={PAD} width={W - PAD * 2} y={y(m.safe[1])} height={y(m.safe[0]) - y(m.safe[1])} className="fill-pos-soft" />
        <path d={path} fill="none" className="stroke-game-governor" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === 0 ? 3 : 4} className={out(v) ? "fill-neg" : i === 0 ? "fill-muted" : "fill-game-governor"} />
        ))}
      </svg>
      <p className="m-0 flex justify-between font-mono text-[11px] text-muted tabular-nums"><span>Đầu kỳ</span><span>Q{QUARTERS}</span></p>
    </figure>
  );
}
