"use client";

// Màn hình hoàn thành lượt (#103): danh hiệu, Hạt Mầm và tỷ lệ đúng đếm dần, thành tích của lượt (tính từ kết quả
// thật, không lưu), kỷ lục, phân tích từng ván. Pháo giấy một đợt khi đúng từ 3 ván hoặc lập kỷ lục; giảm chuyển động
// thì không bắn. Không có XP hay huy hiệu lưu server: hệ thống chưa hỗ trợ phần thưởng cho trò chơi này.
import { ArrowRight, Award, BarChart3, Check, ChevronDown, LoaderCircle, Lock, RotateCcw, Sprout, Trophy, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct } from "@/lib/format";
import { ACTION_LABEL, ROUNDS, achievementsOf, titleFor, type RoundResult } from "@/lib/games/replay";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function ReplayVictory({ results, score, best, newRecord, bestStreak, loading, onNewRun, onReplay, receipt }: {
  results: RoundResult[];
  score: number;
  best: number;
  newRecord: boolean;
  bestStreak: number;
  /** Đang xin kịch bản cho lượt mới */
  loading: boolean;
  /** Lượt mới: 5 biểu đồ chưa chơi */
  onNewRun: () => void;
  /** Chơi lại đúng 5 kịch bản vừa xong */
  onReplay: () => void;
  /** Dòng xác nhận Hạt Mầm đã vào ví chung */
  receipt?: React.ReactNode;
}) {
  const correct = results.filter((r) => r.correct).length;
  const accuracy = (correct / ROUNDS) * 100;
  const { title, note } = titleFor(correct);
  const achievements = achievementsOf(results, bestStreak);
  const shownScore = useCountUp(score, 1000, 250);
  const shownAccuracy = useCountUp(accuracy, 1000, 250);
  const [review, setReview] = useState(false);
  const reviewId = useId();

  useEffect(() => {
    if (correct < 3 && !newRecord) return;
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
    <section aria-labelledby="replay-victory-title" className="relative mx-auto w-full max-w-[880px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-96 -translate-x-1/2 rounded-full bg-medal-gold/10 blur-3xl" />
      <div className="relative flex flex-col gap-6 p-5 sm:p-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-16 animate-game-pop place-items-center rounded-2xl border border-medal-gold/40 bg-medal-gold/10 text-medal-gold shadow-[0_12px_40px_-16px_var(--color-medal-gold)]">
            <Trophy className="size-8" aria-hidden />
          </span>
          <p className="m-0 mt-1 text-xs font-semibold tracking-[0.12em] text-muted uppercase">Hoàn thành thử thách · danh hiệu</p>
          <h1 id="replay-victory-title" className="m-0 text-2xl font-bold text-medal-gold sm:text-3xl">{title}</h1>
          <p className="m-0 max-w-[520px] text-sm text-fg-2">{note}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-6">
          <AccuracyRing value={shownAccuracy} correct={correct} />
          <dl className="m-0 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Stat label="Hạt Mầm nhận được" tone="text-medal-gold" icon={<Sprout className="size-4" aria-hidden />}>+{fmtInt(Math.round(shownScore))}</Stat>
            <Stat label="Chuỗi thắng dài nhất" icon={<Award className="size-4" aria-hidden />}>{fmtInt(bestStreak)}</Stat>
            <Stat label="Kỷ lục" icon={<Trophy className="size-4" aria-hidden />} badge={newRecord ? "Kỷ lục mới" : undefined}>{fmtInt(best)}</Stat>
          </dl>
          {receipt}
        </div>

        <div className="flex flex-col gap-2">
          <p className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Thành tích lượt này</p>
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 md:grid-cols-3">
            {achievements.map((a, i) => (
              <li
                key={a.id}
                style={{ animationDelay: `${500 + i * 90}ms` }}
                className={cx(
                  "flex animate-game-rise items-center gap-3 rounded-xl border p-3",
                  a.unlocked ? "border-pos-dim bg-pos-soft/60" : "border-line bg-sunken opacity-60",
                )}
              >
                <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", a.unlocked ? "bg-pos text-on-pos" : "bg-raised text-faint")}>
                  {a.unlocked ? <Check className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className={cx("text-sm font-semibold", a.unlocked ? "text-fg" : "text-muted")}>{a.title}</span>
                  <span className="text-xs text-muted">{a.unlocked ? a.detail : `Chưa đạt · ${a.detail}`}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setReview((v) => !v)}
            aria-expanded={review}
            aria-controls={reviewId}
            className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-line bg-raised px-4 py-3 text-sm font-semibold text-fg hover:border-line-strong"
          >
            <span className="flex items-center gap-2"><BarChart3 className="size-4 text-game-accent" aria-hidden /> Xem phân tích từng ván</span>
            <ChevronDown className={cx("size-4 text-muted transition-transform duration-200", review && "rotate-180")} aria-hidden />
          </button>
          {review && (
            <ol id={reviewId} className="m-0 flex list-none flex-col gap-2 p-0">
              {results.map((r, i) => (
                <li key={`${r.scenario.id}-${i}`} className="animate-game-rise rounded-xl border border-line bg-sunken p-3 sm:p-4" style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className={cx("grid size-6 place-items-center rounded-full", r.correct ? "bg-pos text-on-pos" : "bg-neg-soft text-neg")}>
                        {r.correct ? <Check className="size-3.5" aria-label="Đúng" /> : <X className="size-3.5" aria-label="Chưa đúng" />}
                      </span>
                      <span className="text-xs text-muted">Ván {i + 1}</span>
                      <span className="text-sm font-semibold text-event">{r.scenario.patternName}</span>
                      {r.scenario.symbol && <span className="font-mono text-xs text-muted">{r.scenario.symbol} · {r.scenario.decisionDate}</span>}
                    </span>
                    <span className={cx("font-mono text-sm font-bold tabular-nums", r.scenario.priceChangePct > 0 ? "text-pos" : r.scenario.priceChangePct < 0 ? "text-neg" : "text-ref")}>
                      {fmtPct(r.scenario.priceChangePct)}
                    </span>
                  </div>
                  <p className="m-0 mt-1.5 text-xs text-muted">
                    Bạn chọn <span className="text-fg-2">{r.choice ? ACTION_LABEL[r.choice] : "hết giờ"}</span> · phù hợp: <span className="text-fg-2">{ACTION_LABEL[r.scenario.correctAction]}</span>
                  </p>
                  <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-fg-2">{r.scenario.explanation}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Button onClick={onNewRun} disabled={loading} aria-busy={loading} autoFocus className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
            {loading
              ? <><LoaderCircle className="size-4 animate-spin" aria-hidden /> Đang chọn biểu đồ...</>
              : <>Lượt mới <ArrowRight className="size-4" aria-hidden /></>}
          </Button>
          <Button variant="ghost" onClick={onReplay} className="inline-flex h-12 items-center gap-2 px-5">
            <RotateCcw className="size-4" aria-hidden /> Chơi lại 5 ván này
          </Button>
          <Link href={GAMES_HREF} className="inline-flex h-12 items-center rounded-lg px-4 text-sm font-semibold text-muted hover:text-fg">Trò chơi khác</Link>
        </div>
      </div>
    </section>
  );
}

const R = 46;
const C = 2 * Math.PI * R;

function AccuracyRing({ value, correct }: { value: number; correct: number }) {
  return (
    <div className="mx-auto flex flex-col items-center gap-1">
      <div className="relative grid size-32 place-items-center" role="img" aria-label={`Tỷ lệ đúng ${fmtInt((correct / ROUNDS) * 100)}%, ${correct}/${ROUNDS} ván`}>
        <svg viewBox="0 0 110 110" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="55" cy="55" r={R} fill="none" className="stroke-line" strokeWidth="8" />
          <circle cx="55" cy="55" r={R} fill="none" className="stroke-pos" strokeWidth="8" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - value / 100)} />
        </svg>
        <span className="flex flex-col items-center leading-tight">
          <span className="font-mono text-[28px] font-bold tabular-nums text-fg">{fmtInt(Math.round(value))}%</span>
          <span className="text-xs text-muted">{correct}/{ROUNDS} ván đúng</span>
        </span>
      </div>
      <span className="text-xs text-muted">Tỷ lệ đoán đúng</span>
    </div>
  );
}

function Stat({ label, icon, tone = "text-fg", badge, children }: { label: string; icon: React.ReactNode; tone?: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col gap-1 rounded-xl border border-line bg-sunken px-3.5 py-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted">{icon}{label}</dt>
      <dd className={cx("m-0 font-mono text-2xl font-bold tabular-nums", tone)}>{children}</dd>
      {badge && <span className="absolute -top-2 right-2 animate-game-pop rounded-full bg-medal-gold px-2 py-0.5 text-[11px] font-bold text-bg">{badge}</span>}
    </div>
  );
}
