"use client";

// Tổng kết hồ sơ sau 5 vụ (#103): danh hiệu, số vụ phá được, Hạt Mầm và XP (XP là Hạt Mầm tích lũy tính cấp ở Sảnh Gieo
// Hạt), thanh thăng hạng thám tử, 5 thẻ vụ án kèm nhãn Red-Flag và bài học. Pháo giấy một đợt khi phá từ 3 vụ hoặc lập
// kỷ lục; giảm chuyển động thì không bắn.
import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, BookOpen, Check, FolderPlus, Gamepad2, RotateCcw, Sprout, Star, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { KIND_LESSON, KIND_TAG, RANKS, ROUNDS, rankOf, type CaseResult } from "@/lib/games/redflag";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF, lessonHref } from "@/lib/market";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function RedFlagSummary({ results, score, best, newRecord, onNewRun, onReplay, receipt }: {
  results: CaseResult[];
  score: number;
  best: number;
  newRecord: boolean;
  onNewRun: () => void;
  onReplay: () => void;
  /** Kết quả cộng Hạt Mầm vào ví chung */
  receipt: Receipt | null;
}) {
  const solved = results.filter((r) => r.correct).length;
  const rank = rankOf(solved);
  const next = RANKS.find((r) => r.min > solved);
  const shownScore = useCountUp(score, 1000, 250);
  const shownSolved = useCountUp(solved, 800, 250);
  const play = receipt && typeof receipt === "object" ? receipt : null;
  // XP chỉ hiện số server đã cộng thật; đang gửi hoặc lỗi thì để trống
  const xp = play ? play.seeds : receipt === "practice" ? 0 : null;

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
    <section aria-labelledby="redflag-summary" className="game-card-hi relative mx-auto flex w-full max-w-[1000px] animate-game-rise flex-col overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full bg-game-redflag/15 blur-3xl" />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-6 pb-5 text-center sm:px-8">
        <span className="grid size-14 animate-game-pop place-items-center rounded-full border border-game-redflag/50 bg-game-redflag/12 text-game-redflag">
          <BadgeCheck className="size-7" aria-hidden />
        </span>
        <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Danh hiệu đạt được</p>
        <h1 id="redflag-summary" className="m-0 text-[26px] leading-tight font-bold text-fg sm:text-[30px]">{rank.title}</h1>
        <p className="m-0 max-w-md text-sm text-fg-2">{rank.hint}</p>

        <dl className="m-0 mt-3 grid w-full max-w-xl grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Phá án" value={`${fmtInt(Math.round(shownSolved))}/${ROUNDS} vụ`} />
          <Stat label="Hạt Mầm" value={fmtInt(Math.round(shownScore))} icon={<Sprout className="size-4 text-pos" aria-hidden />} />
          <Stat label="XP nhận được" value={xp == null ? "—" : `+${fmtInt(xp)}`} icon={<Star className="size-4 text-game-xp" aria-hidden />} />
          <Stat label={newRecord ? "Kỷ lục mới" : "Kỷ lục"} value={fmtInt(best)} tone={newRecord ? "text-medal-gold" : undefined} />
        </dl>
        <SeedReceipt receipt={receipt} challenge className="mt-1" />

        <div className="mt-2 w-full max-w-xl rounded-xl border border-line bg-sunken p-3 text-left">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
            <span className="font-semibold text-fg">{next ? `Thăng hạng: ${next.title}` : "Đã đạt hạng cao nhất"}</span>
            <span className="text-xs text-muted tabular-nums">{solved}/{next?.min ?? ROUNDS} vụ trong lượt</span>
          </div>
          <div role="progressbar" aria-label="Tiến độ thăng hạng" aria-valuemin={0} aria-valuemax={next?.min ?? ROUNDS} aria-valuenow={solved}
            className="h-2.5 overflow-hidden rounded-full bg-raised">
            <motion.div className="h-full origin-left rounded-full bg-game-redflag"
              initial={{ scaleX: 0 }} animate={{ scaleX: next ? solved / next.min : 1 }} transition={{ duration: 0.8, delay: 0.3, ease: "easeOut" }} />
          </div>
          {/* Giữ chỗ một dòng để không giật khi ví trả về */}
          <p className="m-0 mt-2 min-h-4 text-xs text-muted tabular-nums">
            {play && <>Cấp ở Sảnh Gieo Hạt: <b className="text-fg-2">{play.wallet.title}</b>
              {play.wallet.next_title ? ` · còn ${fmtInt(play.wallet.missing)} XP tới ${play.wallet.next_title}` : " · cấp cao nhất"}</>}
          </p>
        </div>
      </div>

      <div className="relative border-t border-line px-4 py-4 sm:px-6">
        <h2 className="m-0 mb-3 text-sm font-semibold text-fg">Hồ sơ đã điều tra</h2>
        <ol className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((r, i) => {
            const c = r.round.c;
            const lesson = KIND_LESSON[c.kind];
            return (
              <motion.li key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 * i }}
                className={cx("flex flex-col gap-2 rounded-xl border border-t-[3px] bg-sunken p-3", r.correct ? "border-game-solved/40 border-t-game-solved" : "border-game-missed/40 border-t-game-missed")}>
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-muted tabular-nums">
                  <span>Vụ {i + 1} · CASE #{String(c.no).padStart(2, "0")}</span>
                  <span className={r.points > 0 ? "font-bold text-medal-gold" : undefined}>+{fmtInt(r.points)}</span>
                </div>
                <h3 className="m-0 text-sm leading-snug font-bold text-fg">{c.caseTitle}</h3>
                <p className={cx("m-0 flex items-center gap-1.5 text-[13px] font-semibold", r.correct ? "text-game-solved" : "text-game-missed")}>
                  {r.correct ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
                  {r.correct ? "Phá án thành công" : "Bỏ lọt rủi ro"}
                </p>
                <span className="w-fit rounded-md border border-line-strong bg-raised px-2 py-0.5 text-xs font-medium text-fg-2">{KIND_TAG[c.kind]}</span>
                <Link href={lessonHref("co-ban", lesson.id)} className="mt-auto flex items-start gap-1.5 py-1 text-xs text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">
                  <BookOpen className="mt-px size-3.5 shrink-0" aria-hidden />{lesson.title}
                </Link>
              </motion.li>
            );
          })}
        </ol>
      </div>

      <div className="relative flex flex-col-reverse items-stretch gap-2 border-t border-line px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-6">
        <Button variant="ghost" onClick={onReplay} className="inline-flex items-center justify-center gap-2 sm:mr-auto"><RotateCcw className="size-4" aria-hidden />Chơi lại bộ này</Button>
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-fg-2 hover:border-line-strong hover:text-fg">
          <Gamepad2 className="size-4" aria-hidden />Chơi trò khác
        </Link>
        <Button autoFocus onClick={onNewRun} className="inline-flex items-center justify-center gap-2">
          <FolderPlus className="size-4" aria-hidden />Chơi lại bộ hồ sơ mới <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon?: React.ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-raised px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 flex items-center gap-1 font-mono text-xl font-bold whitespace-nowrap tabular-nums", tone ?? "text-fg")}>{icon}{value}</dd>
    </div>
  );
}
