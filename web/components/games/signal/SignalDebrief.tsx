"use client";

// Debriefing của Tín Hiệu Vĩ Mô (#103): danh hiệu, điểm, Hạt Mầm (biên nhận ví chung), số câu đúng, Combo dài nhất, kỷ lục,
// nhật ký 5 vòng (bản tin, bạn chọn, đáp án, nhãn kiến thức, điểm) và nút chơi lại, về Sảnh Gieo Hạt.
import { motion } from "framer-motion";
import { Award, Check, Clock3, RotateCcw, Radio, X } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import {
  MAX_SEEDS, PERFECT_BONUS, ROUNDS, bestStreak, fmtCombo, hits, isPerfect, rankOf, seedsOf, totalPoints, type RoundResult,
} from "@/lib/games/macroSignal";
import { SECTORS } from "@/lib/games/macroSignalCases";
import { GAMES_HREF } from "@/lib/market";

export function SignalDebrief({ results, best, newRecord, receipt, onReplay }: {
  results: RoundResult[]; best: number; newRecord: boolean; receipt: React.ReactNode; onReplay: () => void;
}) {
  const rank = rankOf(results);
  const perfect = isPerfect(results);
  return (
    <section aria-labelledby="signal-debrief" className="mx-auto flex w-full max-w-[1040px] animate-game-rise flex-col gap-4">
      <div className="game-card-hi relative overflow-hidden rounded-2xl px-4 py-5 text-center sm:px-7">
        <div aria-hidden className={cx("pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full blur-3xl", perfect ? "bg-medal-gold/20" : "bg-game-signal/12")} />
        <div className="relative flex flex-col items-center gap-2">
          <motion.span initial={{ scale: 0.4, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}
            className={cx("grid size-16 place-items-center rounded-2xl border-2", perfect ? "border-medal-gold bg-medal-gold/15 text-medal-gold" : "border-game-signal/60 bg-game-signal/10 text-game-signal")}>
            {perfect ? <Award className="size-8" aria-hidden /> : <Radio className="size-8" aria-hidden />}
          </motion.span>
          <p className="m-0 text-sm text-muted">Tín Hiệu Vĩ Mô · kết thúc {ROUNDS} bản tin</p>
          <h1 id="signal-debrief" className="m-0 text-[26px] leading-tight font-black text-fg sm:text-[32px]">{rank.title}</h1>
          <p className="m-0 max-w-[60ch] text-[15px] text-fg-2">{rank.note}</p>
          <dl className="m-0 mt-2 grid w-full max-w-[640px] grid-cols-2 gap-2 sm:grid-cols-4">
            <Num label="Điểm" value={fmtInt(totalPoints(results))} />
            <Num label="Hạt Mầm" value={`+${fmtInt(seedsOf(results))}`} sub={`tối đa ${fmtInt(MAX_SEEDS)}`} gold />
            <Num label="Câu đúng" value={`${hits(results)}/${ROUNDS}`} sub={perfect ? `có thưởng +${PERFECT_BONUS}` : `đủ ${ROUNDS}/${ROUNDS} thêm +${PERFECT_BONUS}`} />
            <Num label="Combo dài nhất" value={fmtInt(bestStreak(results))} sub="câu liên tiếp" />
          </dl>
          <p className="m-0 text-xs text-muted">
            Kỷ lục: <b className="font-mono text-fg tabular-nums">{fmtInt(best)}</b> điểm{newRecord && <span className="ml-1.5 font-bold text-medal-gold">Kỷ lục mới</span>}
          </p>
          {receipt}
        </div>
      </div>

      <div className="game-card overflow-hidden rounded-2xl">
        <h2 className="m-0 px-4 pt-3 pb-1 text-sm font-bold text-fg">Nhật ký {ROUNDS} bản tin</h2>
        <ol className="m-0 flex list-none flex-col p-0">
          {results.map((r, i) => (
            <li key={r.case.id} className="flex items-start gap-3 border-t border-line px-4 py-3 first:border-t-0">
              <span className={cx("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full", r.correct ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}
                aria-label={r.correct ? "Đúng" : r.choice ? "Chưa đúng" : "Hết giờ"}>
                {r.correct ? <Check className="size-4" aria-hidden /> : r.choice ? <X className="size-4" aria-hidden /> : <Clock3 className="size-4" aria-hidden />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="m-0 text-[13px] font-semibold text-fg"><span className="font-mono text-muted tabular-nums">Vòng {i + 1} · </span>{r.case.headline}</p>
                <p className="m-0 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-fg-2">
                  <span>Bạn chọn: <b className={r.correct ? "text-pos" : "text-neg"}>{r.choice ? SECTORS[r.choice].name : "Hết giờ"}</b></span>
                  {!r.correct && <span>Đáp án: <b className="text-fg">{SECTORS[r.case.answer].name}</b></span>}
                  <span className="text-game-signal">{r.case.tag}</span>
                </p>
              </div>
              <span className="shrink-0 text-right font-mono text-sm font-bold tabular-nums">
                <span className={r.points > 0 ? "text-pos" : "text-muted"}>{r.points > 0 ? `+${fmtInt(r.points)}` : "0"}</span>
                {r.correct && <span className="block text-[11px] font-semibold text-game-signal">{fmtCombo(r.multiplier)}</span>}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={onReplay} autoFocus
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-bold text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] hover:bg-pos-hover active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
          <RotateCcw className="size-4" aria-hidden />Chơi ván mới
        </button>
        <Link href={GAMES_HREF}
          className="inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-raised px-5 text-sm font-semibold text-fg hover:border-game-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-signal">
          Về Sảnh Gieo Hạt
        </Link>
      </div>
      <p className="m-0 text-center text-xs text-muted">Bài học về cơ chế truyền dẫn vĩ mô, không phải dự báo hay khuyến nghị mua bán.</p>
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
