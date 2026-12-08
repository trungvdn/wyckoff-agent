"use client";

// Tổng kết sau 5 doanh nghiệp của Cân Định Giá (#103), cùng kiểu tổng kết Thám Tử: danh hiệu, số câu đúng, Hạt Mầm đếm
// dần kèm cách tính (câu đúng + thưởng hoàn thành), kỷ lục, danh sách doanh nghiệp kèm bạn chốt và đáp án, dòng xác nhận ví. Pháo giấy khi đúng từ 4 câu hoặc lập kỷ lục.
import { ArrowRight, BadgeCheck, BookOpen, Check, RotateCcw, Shuffle, Sprout, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { ROUNDS, VERDICT_SHORT, VERDICT_TONE, rankOf, type CaseResult } from "@/lib/games/valuation";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF, lessonHref } from "@/lib/market";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function ValuationSummary({ results, score, bonus, practice, best, newRecord, onNewRun, onReplay, receipt }: {
  results: CaseResult[];
  /** Hạt Mầm từ câu đúng (10 mỗi câu) */
  score: number;
  /** Thưởng hoàn thành (0 khi chơi lại bộ đã biết đáp án) */
  bonus: number;
  practice: boolean;
  best: number;
  newRecord: boolean;
  onNewRun: () => void;
  onReplay: () => void;
  receipt?: React.ReactNode;
}) {
  const correct = results.filter((r) => r.correct).length;
  const rank = rankOf(correct);
  const total = practice ? 0 : score + bonus;
  const shownScore = useCountUp(total, 1000, 250);
  const shownCorrect = useCountUp(correct, 800, 250);

  useEffect(() => {
    if (correct < 4 && !newRecord) return;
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
        <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Danh hiệu đạt được</p>
        <h1 id="valuation-summary" className="m-0 text-[26px] font-bold text-fg sm:text-[30px]">{rank.title}</h1>
        <p className="m-0 max-w-md text-sm text-fg-2">{rank.hint}</p>

        <dl className="m-0 mt-3 grid w-full max-w-lg grid-cols-3 gap-2">
          <Stat label="Đoán đúng" value={`${fmtInt(Math.round(shownCorrect))}/${ROUNDS} đúng`} />
          <Stat label="Hạt Mầm kiếm được" value={fmtInt(Math.round(shownScore))} icon={<Sprout className="size-4 text-medal-gold" aria-hidden />} />
          <Stat label={newRecord ? "Kỷ lục mới" : "Kỷ lục"} value={fmtInt(best)} tone={newRecord ? "text-medal-gold" : undefined} />
        </dl>
        <p className="m-0 text-[13px] text-fg-2" aria-label="Cách tính Hạt Mầm">
          {practice ? (
            "Chơi lại bộ đã biết đáp án: không cộng Hạt Mầm."
          ) : (
            <>
              <b className="font-mono text-fg tabular-nums">{fmtInt(score)}</b> Hạt Mầm ({fmtInt(correct)} câu đúng)
              {" + "}<b className="font-mono text-fg tabular-nums">{fmtInt(bonus)}</b> Hạt Mầm (Thưởng hoàn thành)
              {" = "}<b className="font-mono text-medal-gold tabular-nums">{fmtInt(total)}</b>
            </>
          )}
        </p>
        {receipt}
      </div>

      <div className="relative border-t border-line px-4 py-4 sm:px-8">
        <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Doanh nghiệp đã cân</h2>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {results.map((r, i) => {
            const c = r.c;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-sunken px-3 py-2 text-[13px]">
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", r.correct ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}>
                  {r.correct ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-fg">{i + 1}. {c.companyAlias}</span>
                  <span className="text-muted"> · {c.industry}</span>
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  Bạn chọn
                  <b className={cx("rounded-md border px-1.5 py-0.5", r.choice ? cx(VERDICT_TONE[r.choice].text, VERDICT_TONE[r.choice].border) : "border-line text-faint")}>{r.choice ? VERDICT_SHORT[r.choice] : "Hết giờ"}</b>
                  Đáp án
                  <b className={cx("rounded-md border px-1.5 py-0.5", VERDICT_TONE[c.correctVerdict].text, VERDICT_TONE[c.correctVerdict].border)}>{VERDICT_SHORT[c.correctVerdict]}</b>
                </span>
                <span className="font-mono text-xs text-muted tabular-nums">+{fmtInt(r.points)}</span>
                <Link href={lessonHref("co-ban", c.lesson.id)} className="inline-flex min-h-8 w-full items-center gap-1.5 rounded-md border border-game-accent/40 px-2.5 text-xs font-semibold text-fg hover:border-game-accent sm:w-auto">
                  <BookOpen className="size-3.5 text-game-accent" aria-hidden />{c.lesson.title}
                </Link>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-2 border-t border-line px-4 py-4 sm:justify-end sm:px-8">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
        <Button variant="ghost" onClick={onReplay} className="inline-flex items-center gap-2"><RotateCcw className="size-4" aria-hidden />Chơi lại bộ này</Button>
        <Button autoFocus onClick={onNewRun} className="inline-flex items-center gap-2">
          <Shuffle className="size-4" aria-hidden />Bộ doanh nghiệp mới <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon?: React.ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-raised px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 flex items-center gap-1 font-mono text-xl font-bold tabular-nums", tone ?? "text-fg")}>{icon}{value}</dd>
    </div>
  );
}
