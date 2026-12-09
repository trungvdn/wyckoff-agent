"use client";

// Popup chuỗi truyền dẫn vĩ mô sau mỗi lượt của Tín Hiệu Vĩ Mô (#103, khung `RoundResultModal`): kết luận đúng / chưa đúng /
// hết giờ, điểm cộng kèm hệ số Combo, rồi các mắt xích (Macro Transmission Chain) hiện lần lượt nối bằng mũi tên (ngang ở
// màn rộng, dọc ở màn hẹp), nhãn kiến thức, một dòng bài học, vì sao hai nhóm còn lại chưa phải đáp án và nút sang vòng sau
// (Enter). "Xem lại bản tin" thu popup để nhìn bản tin và nút đáp án đã đánh dấu.
import { ArrowDown, ArrowRight, BookOpen, Check, Clock3, Flame, Lightbulb, X } from "lucide-react";
import { motion } from "framer-motion";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { fmtCombo, type RoundResult } from "@/lib/games/macroSignal";
import { SECTORS, type SectorId } from "@/lib/games/macroSignalCases";
import { RoundResultModal } from "../common/RoundResultModal";

export function TransmissionChain({ result, index, total, isLast, onNext }: { result: RoundResult; index: number; total: number; isLast: boolean; onNext: () => void }) {
  const c = result.case;
  const timedOut = result.choice == null;
  const others = c.options.filter((o) => o !== c.answer) as SectorId[];
  return (
    <RoundResultModal
      tone={result.correct ? "pos" : timedOut ? "warn" : "neg"}
      icon={result.correct ? <Check className="size-5" aria-hidden /> : timedOut ? <Clock3 className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
      eyebrow={`Bản tin ${index + 1}/${total}`}
      title={<>{result.correct ? "Chính xác! " : timedOut ? "Hết giờ. " : "Chưa đúng. "}<span className="font-semibold text-fg-2">Nhóm hưởng lợi mạnh nhất: {SECTORS[c.answer].name}.</span></>}
      aside={result.correct ? (
        <motion.span initial={{ scale: 0.4, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}
          className="inline-flex items-center gap-2 rounded-full border border-game-signal/50 bg-surface/80 px-3 py-1 font-mono text-sm font-black tabular-nums">
          <span className="text-pos">+{fmtInt(result.points)} điểm</span>
          <span className="inline-flex items-center gap-0.5 text-game-signal"><Flame className="size-3.5" aria-hidden />Combo {fmtCombo(result.multiplier)}</span>
        </motion.span>
      ) : <span className="rounded-full bg-surface/80 px-3 py-1 text-xs font-semibold text-fg-2">Mất chuỗi Combo</span>}
      ringClass="ring-game-signal/40" width="xl" peekLabel="Xem lại bản tin"
      nextLabel={isLast ? "Xem tổng kết" : "Bản tin tiếp theo"} onNext={onNext}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="chain-title" className="m-0 text-sm font-bold tracking-wide text-fg uppercase">Chuỗi truyền dẫn vĩ mô</h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-game-signal/40 bg-game-signal/10 px-2.5 py-0.5 text-xs font-semibold text-game-signal">
            <BookOpen className="size-3.5" aria-hidden />{c.tag}
          </span>
        </div>
        <ol className="m-0 flex list-none flex-col items-stretch gap-1 p-0 md:flex-row md:items-stretch md:gap-0" aria-label="Các mắt xích truyền dẫn">
          {c.chain.map((step, i) => (
            <li key={i} className="flex flex-col items-stretch md:flex-1 md:flex-row md:items-center">
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 * i, duration: 0.3, ease: "easeOut" }}
                className={cx("flex flex-1 items-start gap-2 rounded-xl border px-3 py-2.5 md:h-full",
                  i === c.chain.length - 1 ? "border-pos/50 bg-pos-soft" : "border-line bg-sunken")}>
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full font-mono text-xs font-black tabular-nums",
                  i === c.chain.length - 1 ? "bg-pos text-on-pos" : "bg-game-signal/20 text-game-signal")}>{i + 1}</span>
                <span className="text-[13px] leading-snug font-semibold text-fg">{step}</span>
              </motion.div>
              {i < c.chain.length - 1 && (
                <motion.span aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.18 * i + 0.12 }}
                  className="grid h-5 place-items-center text-game-signal md:h-auto md:w-6">
                  <ArrowDown className="size-4 md:hidden" /><ArrowRight className="hidden size-4 md:block" />
                </motion.span>
              )}
            </li>
          ))}
        </ol>

        <p className="m-0 flex gap-2 rounded-xl border border-medal-gold/40 bg-medal-gold/8 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-medal-gold" aria-hidden />
          <span><b className="text-fg">Kiến thức: </b>{c.lesson}</span>
        </p>

        <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
          {others.map((o) => (
            <li key={o} className={cx("rounded-xl border px-3 py-2 text-[13px] leading-snug",
              o === result.choice ? "border-neg/40 bg-neg-soft" : "border-line bg-sunken")}>
              <p className="m-0 font-bold text-fg">{SECTORS[o].name}{o === result.choice && <span className="ml-1.5 text-xs font-semibold text-neg">(bạn chọn)</span>}</p>
              <p className="m-0 text-fg-2">{c.notes[o] ?? "Hưởng lợi gián tiếp, yếu hơn nhóm đáp án."}</p>
            </li>
          ))}
        </ul>

      </div>
    </RoundResultModal>
  );
}
