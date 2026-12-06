"use client";

// Tổng kết sau 5 vụ (#103): danh hiệu, số vụ phá được, Hạt Mầm đếm dần, kỷ lục, danh sách vụ kèm dạng rủi ro và bài học.
// Pháo giấy một đợt khi phá từ 3 vụ hoặc lập kỷ lục; giảm chuyển động thì không bắn.
import { ArrowRight, BadgeCheck, Check, FolderPlus, RotateCcw, Sprout, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { KIND_LESSON, KIND_NAME, ROUNDS, rankOf, type CaseResult } from "@/lib/games/redflag";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF, lessonHref } from "@/lib/market";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function RedFlagSummary({ results, score, best, newRecord, onNewRun, onReplay, receipt }: {
  results: CaseResult[];
  score: number;
  best: number;
  newRecord: boolean;
  onNewRun: () => void;
  onReplay: () => void;
  /** Dòng xác nhận Hạt Mầm đã vào ví chung */
  receipt?: React.ReactNode;
}) {
  const solved = results.filter((r) => r.correct).length;
  const rank = rankOf(solved);
  const shownScore = useCountUp(score, 1000, 250);
  const shownSolved = useCountUp(solved, 800, 250);

  useEffect(() => {
    if (solved < 3 && !newRecord) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: solved === ROUNDS ? 90 : 55, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: { x: 0.5, y: 0.3 }, colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean),
        disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [solved, newRecord]);

  return (
    <section aria-labelledby="redflag-summary" className="relative mx-auto flex w-full max-w-[860px] animate-game-rise flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full bg-medal-gold/10 blur-3xl" />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-7 pb-5 text-center sm:px-8">
        <span className="grid size-14 animate-game-pop place-items-center rounded-full border border-game-accent/40 bg-game-accent/10 text-game-accent">
          <BadgeCheck className="size-7" aria-hidden />
        </span>
        <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Danh hiệu đạt được</p>
        <h1 id="redflag-summary" className="m-0 text-[26px] font-bold text-fg sm:text-[30px]">{rank.title}</h1>
        <p className="m-0 max-w-md text-sm text-fg-2">{rank.hint}</p>

        <dl className="m-0 mt-3 grid w-full max-w-lg grid-cols-3 gap-2">
          <Stat label="Phá án" value={`${fmtInt(Math.round(shownSolved))}/${ROUNDS}`} />
          <Stat label="Hạt Mầm" value={fmtInt(Math.round(shownScore))} icon={<Sprout className="size-4 text-medal-gold" aria-hidden />} />
          <Stat label={newRecord ? "Kỷ lục mới" : "Kỷ lục"} value={fmtInt(best)} tone={newRecord ? "text-medal-gold" : undefined} />
        </dl>
        {receipt}
      </div>

      <div className="relative border-t border-line px-4 py-4 sm:px-8">
        <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Hồ sơ đã điều tra</h2>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {results.map((r, i) => {
            const c = r.round.c;
            const lesson = KIND_LESSON[c.kind];
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-sunken px-3 py-2 text-[13px]">
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", r.correct ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}>
                  {r.correct ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-fg">Vụ {i + 1} · {c.caseTitle}</span>
                  <span className="text-muted"> · {KIND_NAME[c.kind]}</span>
                </span>
                <span className="font-mono text-xs text-muted tabular-nums">+{fmtInt(r.points)}</span>
                <Link href={lessonHref("co-ban", lesson.id)} className="w-full py-1.5 text-xs text-fg-2 underline decoration-dotted underline-offset-[3px] hover:text-fg sm:w-auto">
                  {lesson.title}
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
          <FolderPlus className="size-4" aria-hidden />Nhận bộ hồ sơ mới <ArrowRight className="size-4" aria-hidden />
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
