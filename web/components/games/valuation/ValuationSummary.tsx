"use client";

// Tổng kết sau 5 khách của Cân Định Giá (#103): danh hiệu, Hạt Mầm, số khách cân đúng, số quả mở trung bình, số quả rỗng bắt
// được, danh sách khách kèm đáp án và bài đọc lại, dòng xác nhận ví. Pháo giấy khi đúng từ 4 khách, hoặc 3 khách mà lập kỷ lục.
import { ArrowRight, BadgeCheck, BookOpen, Check, Sprout, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtInt } from "@/lib/format";
import { rankOf, verdictMeta, type CaseResult } from "@/lib/games/valuation";
import { ROUNDS } from "@/lib/games/valuationCases";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF, lessonHref } from "@/lib/market";
import { CompanyIcon } from "./CompanyIcon";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function ValuationSummary({ results, caught, total, best, newRecord, onNewRun, receipt }: {
  results: CaseResult[];
  /** Số lần gõ trúng quả rỗng ruột */
  caught: number;
  /** Hạt Mầm của lượt, gồm thưởng tiếp đủ 5 khách */
  total: number;
  best: number;
  newRecord: boolean;
  onNewRun: () => void;
  receipt?: React.ReactNode;
}) {
  const correct = results.filter((r) => r.correct).length;
  const shown = useCountUp(total, 1000, 250);

  useEffect(() => {
    if (correct < 4 && !(newRecord && correct === 3)) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: correct === ROUNDS ? 90 : 55, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: { x: 0.5, y: 0.3 }, colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean),
        disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [correct, newRecord]);

  return (
    <section aria-labelledby="valuation-summary" className="game-card relative mx-auto flex w-full max-w-[860px] animate-game-rise flex-col overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full bg-verdict-fair/10 blur-3xl" />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-7 pb-5 text-center sm:px-8">
        <span className="relative grid size-20 place-items-center">
          <span aria-hidden className="absolute inset-0 rounded-full bg-medal-gold/25 blur-xl motion-safe:animate-pulse" />
          <span aria-hidden className="absolute inset-1 rounded-full border border-medal-gold/40" />
          <span className="relative grid size-16 animate-game-pop place-items-center rounded-full border-2 border-medal-gold bg-game-elev-2 text-medal-gold shadow-[0_0_28px_-6px_var(--color-medal-gold)]">
            <BadgeCheck className="size-8" aria-hidden />
          </span>
        </span>
        <h1 id="valuation-summary" className="m-0 text-[26px] font-bold text-balance text-fg sm:text-[34px]">{rankOf(correct)}</h1>
        <p className="m-0 flex items-center gap-2 text-[28px] leading-tight font-bold text-pos tabular-nums"><Sprout className="size-7" aria-hidden />+{fmtInt(Math.round(shown))}</p>
        <p className={cx("m-0 text-sm", newRecord ? "font-semibold text-medal-gold" : "text-muted")}>{newRecord ? "Kỷ lục mới!" : <>Kỷ lục <span className="tabular-nums">{fmtInt(best)}</span></>}</p>
        <dl className="m-0 mt-2 grid w-full max-w-lg grid-cols-3 gap-2">
          <Stat label="Khách cân đúng" value={`${fmtInt(correct)}/${fmtInt(ROUNDS)}`} />
          <Stat label="Quả mở mỗi khách" value={fmtDec1(results.reduce((n, r) => n + r.opened, 0) / Math.max(1, results.length))} />
          <Stat label="Quả rỗng bắt được" value={fmtInt(caught)} />
        </dl>
        {receipt}
      </div>

      <div className="relative border-t border-line px-4 py-4 sm:px-8">
        <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Khách đã cân</h2>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {results.map((r) => {
            return (
              <li key={r.c.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl bg-sunken px-3 py-2">
                <span className="grid size-10 place-items-center rounded-xl bg-game-valuation/15 text-game-valuation"><CompanyIcon id={r.c.id} className="size-5" /></span>
                <span className="min-w-0 text-sm leading-tight">
                  <b className="flex items-center gap-1.5 text-fg">{r.c.name}{r.correct ? <Check className="size-4 shrink-0 text-pos" aria-label="Cân đúng" /> : <X className="size-4 shrink-0 text-neg" aria-label="Cân sai" />}</b>
                  <Link href={lessonHref("co-ban", r.c.read.id)} className="inline-flex min-h-8 items-center gap-1.5 text-[13px] text-muted hover:text-fg"><BookOpen className="size-3.5 shrink-0" aria-hidden />{r.c.read.title}</Link>
                </span>
                <span className="text-right text-sm leading-tight">
                  <b className={cx("block", verdictMeta(r.truth).text)}>{verdictMeta(r.truth).label}</b>
                  {!r.correct && <span className="text-[13px] text-muted">bạn chốt {verdictMeta(r.choice).label}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-2 border-t border-line px-4 py-4 sm:justify-end sm:px-8">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
        <Button autoFocus onClick={onNewRun} className="inline-flex items-center gap-2">Năm khách mới <ArrowRight className="size-4" aria-hidden /></Button>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-raised px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="m-0 font-mono text-xl font-bold text-fg tabular-nums">{value}</dd>
    </div>
  );
}
