"use client";

// Màn hình hoàn thành lượt (#103): danh hiệu, Hạt Mầm và tỷ lệ đúng đếm dần, thành tích của lượt (tính từ kết quả
// thật, không lưu), kỷ lục, phân tích từng ván. Pháo giấy một đợt khi đúng từ 3 ván hoặc lập kỷ lục; giảm chuyển động
// thì không bắn. Thành tích là huy hiệu kèm thanh tiến độ (tính lại mỗi lượt, không lưu server); phân tích từng ván là
// accordion, mỗi ván một dòng có nhãn Đúng / Chưa đúng, mở ra xem lời giải thích.
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Award, BarChart3, Check, ChevronDown, Clock3, Flame, LoaderCircle, Lock, RotateCcw, ShieldCheck, Sprout, Trophy, Waves, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct } from "@/lib/format";
import { ACTION_LABEL, ROUNDS, achievementsOf, titleFor, type Achievement, type RoundResult } from "@/lib/games/replay";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";

/** Icon huy hiệu theo mã thành tích của achievementsOf */
const BADGE_ICON: Record<string, LucideIcon> = { streak: Flame, accumulation: Waves, distribution: ShieldCheck, patience: Award, ontime: Clock3 };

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
  const [open, setOpen] = useState<number | null>(null);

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
    <section aria-labelledby="replay-victory-title" className="game-card-hi relative mx-auto w-full max-w-[880px] animate-game-rise overflow-hidden rounded-2xl">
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
            {achievements.map((a, k) => <BadgeCard key={a.id} a={a} delay={0.5 + k * 0.09} />)}
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <p className="m-0 flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted uppercase">
            <BarChart3 className="size-4 text-game-accent" aria-hidden /> Phân tích từng ván
          </p>
          <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
            {results.map((r, i) => {
              const expanded = open === i;
              const panel = `replay-review-${i}`;
              return (
                <li key={`${r.scenario.id}-${i}`} className={cx("overflow-hidden rounded-xl border bg-sunken transition-colors", expanded ? "border-line-strong" : "border-line")}>
                  <button
                    type="button"
                    onClick={() => setOpen(expanded ? null : i)}
                    aria-expanded={expanded}
                    aria-controls={panel}
                    className="flex w-full cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-2.5 text-left hover:bg-raised/60 sm:px-4"
                  >
                    <span className={cx("inline-flex h-6 items-center gap-1 rounded-md border px-2 text-xs font-bold",
                      r.correct ? "border-pos-dim bg-pos-soft text-pos" : "border-neg-dim bg-neg-soft text-neg")}>
                      {r.correct ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
                      {r.correct ? "Đúng" : r.choice ? "Chưa đúng" : "Hết giờ"}
                    </span>
                    <span className="text-xs text-muted tabular-nums">Ván {i + 1}</span>
                    <span className="text-sm font-semibold text-event">{r.scenario.patternName}</span>
                    {r.scenario.symbol && <span className="hidden font-mono text-xs text-muted sm:inline">{r.scenario.symbol} · {r.scenario.decisionDate}</span>}
                    <span className={cx("ml-auto font-mono text-sm font-bold tabular-nums", r.scenario.priceChangePct > 0 ? "text-pos" : r.scenario.priceChangePct < 0 ? "text-neg" : "text-ref")}>
                      {fmtPct(r.scenario.priceChangePct)}
                    </span>
                    <ChevronDown className={cx("size-4 text-muted transition-transform duration-200", expanded && "rotate-180")} aria-hidden />
                  </button>
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        id={panel}
                        initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                      >
                        <div className="border-t border-line px-3 pt-2 pb-3 sm:px-4">
                          {r.scenario.symbol && <p className="m-0 font-mono text-xs text-muted sm:hidden">{r.scenario.symbol} · {r.scenario.decisionDate}</p>}
                          <p className="m-0 mt-1 text-xs text-muted">
                            Bạn chọn <span className="text-fg-2">{r.choice ? ACTION_LABEL[r.choice] : "hết giờ"}</span> · phù hợp: <span className="text-fg-2">{ACTION_LABEL[r.scenario.correctAction]}</span>
                          </p>
                          <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-fg-2">{r.scenario.explanation}</p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ol>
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

/** Huy hiệu thành tích: đạt thì sáng màu, nảy vào; chưa đạt thì mờ, có khóa và thanh tiến độ. */
function BadgeCard({ a, delay }: { a: Achievement; delay: number }) {
  const Icon = BADGE_ICON[a.id] ?? Award;
  const pct = Math.round((Math.min(a.have, a.need) / a.need) * 100);
  return (
    <motion.li
      initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 320, damping: 22 }}
      className={cx(
        "flex items-center gap-3 rounded-xl border p-3",
        a.unlocked ? "border-medal-gold/50 bg-medal-gold/8 shadow-[0_8px_24px_-14px_var(--color-medal-gold)]" : "border-line bg-sunken",
      )}
    >
      <span className={cx(
        "relative grid size-11 shrink-0 place-items-center rounded-xl",
        a.unlocked ? "bg-linear-to-b from-medal-gold to-event text-bg shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_4px_12px_-4px_var(--color-medal-gold)]" : "bg-raised text-faint",
      )}>
        <Icon className="size-5" aria-hidden />
        {!a.unlocked && <Lock className="absolute -right-1 -bottom-1 size-4 rounded-full bg-surface p-0.5 text-muted" aria-hidden />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 leading-tight">
        <span className={cx("text-sm font-semibold", a.unlocked ? "text-fg" : "text-fg-2")}>{a.title}</span>
        <span className="text-xs text-muted">{a.detail}</span>
        <span className="flex items-center gap-2" aria-label={`Tiến độ ${a.have}/${a.need}`}>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <motion.span
              className={cx("block h-full rounded-full", a.unlocked ? "bg-medal-gold" : "bg-game-accent/70")}
              initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ delay: delay + 0.15, duration: 0.6, ease: "easeOut" }}
            />
          </span>
          <span className="font-mono text-[11px] text-muted tabular-nums">{fmtInt(Math.min(a.have, a.need))}/{fmtInt(a.need)}</span>
        </span>
      </span>
    </motion.li>
  );
}
