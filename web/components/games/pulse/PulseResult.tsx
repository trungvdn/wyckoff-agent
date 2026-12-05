"use client";

// Màn Trả kết quả của Dự Đoán Phiên Mai (#103), cùng kiểu tổng kết của Thám Tử Báo Cáo Tài Chính: số câu đúng, Hạt Mầm đếm
// dần, tổng mới, huy hiệu khi đúng cả 3 câu, bảng đối chiếu từng câu (bạn chọn, thị trường). Pháo giấy một đợt khi đúng từ
// 2 câu; giảm chuyển động thì không bắn. Dùng cho phiếu đã chấm thật và bản giả lập của máy phát triển.
import { ArrowRight, Award, Check, Sprout, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import { optionLabel, QUESTION_IDS, type PulseOutcome, type PulseQuestion } from "@/lib/games/pulse";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];
const SHORT: Record<string, string> = { index: "VN-Index", sector: "Dòng tiền", volume: "Thanh khoản HOSE" };
const TITLE = ["Hẹn phiên sau", "Mầm vừa nhú", "Nhà phân tích nhạy bén", "Jackpot!"];
const HINT = [
  "Thị trường đi khác dự đoán của bạn. Đọc lại bản tin và gieo hạt mới tối nay.",
  "Đúng 1 câu. Mỗi phiên đọc nhịp là một lần luyện mắt.",
  "Đúng 2 câu. Bạn đang bắt nhịp thị trường khá tốt.",
  "Đúng cả 3 câu, đọc trúng nhịp thị trường phiên này.",
];

export function PulseResult({ outcome, questions, total, badge, onClose }: {
  outcome: PulseOutcome;
  questions: PulseQuestion[];
  /** Tổng Hạt Mầm sau khi cộng */
  total: number;
  badge: string;
  onClose: () => void;
}) {
  const k = outcome.correct;
  const jackpot = k === 3;
  const shownSeeds = useCountUp(outcome.seeds, 1000, 250);
  const shownCorrect = useCountUp(k, 800, 250);

  useEffect(() => {
    if (k < 2) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: jackpot ? 100 : 55, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: { x: 0.5, y: 0.3 }, colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean),
        disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [k, jackpot]);

  return (
    <section aria-labelledby="pulse-result" className="relative mx-auto flex w-full max-w-[860px] animate-game-rise flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className={cx("pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full blur-3xl", jackpot ? "bg-medal-gold/15" : "bg-pos/10")} />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-7 pb-5 text-center sm:px-8">
        <span className={cx("grid size-14 animate-game-pop place-items-center rounded-full border",
          jackpot ? "border-medal-gold/50 bg-medal-gold/10 text-medal-gold" : "border-pos/40 bg-pos/10 text-pos")}>
          {jackpot ? <Award className="size-7" aria-hidden /> : <Sprout className="size-7" aria-hidden />}
        </span>
        <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">
          {outcome.simulated ? "[Test] Kết quả giả lập · " : "Kết quả phiên "}{fmtDate(outcome.day)}
        </p>
        <h1 id="pulse-result" className={cx("m-0 text-[26px] font-bold sm:text-[30px]", jackpot ? "text-medal-gold" : "text-fg")}>{TITLE[k]}</h1>
        <p className="m-0 max-w-md text-sm text-fg-2">{HINT[k]}</p>

        <dl className="m-0 mt-3 grid w-full max-w-lg grid-cols-3 gap-2">
          <Stat label="Đoán đúng" value={`${fmtInt(Math.round(shownCorrect))}/3`} />
          <Stat label="Hạt Mầm nhận" value={`+${fmtInt(Math.round(shownSeeds))}`} icon={<Sprout className="size-4 text-medal-gold" aria-hidden />}
            tone={outcome.seeds ? "text-medal-gold" : undefined} />
          <Stat label="Tổng Hạt Mầm" value={fmtInt(total)} />
        </dl>
        {jackpot && (
          <p className="m-0 mt-2 inline-flex items-center gap-2 rounded-full border border-medal-gold/40 bg-medal-gold/10 px-3 py-1.5 text-sm text-fg">
            <Award aria-hidden className="size-4 text-medal-gold" />Nhận huy hiệu <b className="text-medal-gold">{badge}</b>
          </p>
        )}
      </div>

      <div className="relative border-t border-line px-4 py-4 sm:px-8">
        <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Đối chiếu từng câu</h2>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {QUESTION_IDS.map((q) => {
            const ok = outcome.hits[q];
            return (
              <li key={q} className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-lg bg-sunken px-3 py-2 text-[13px] sm:grid-cols-[auto_8rem_1fr_1fr]">
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", ok ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}>
                  {ok ? <Check className="size-3.5" aria-label="Đúng" /> : <X className="size-3.5" aria-label="Sai" />}
                </span>
                <span className="font-semibold text-fg sm:pt-0.5">{SHORT[q]}</span>
                <span className="col-start-2 sm:col-start-auto sm:pt-0.5">
                  <span className="text-muted">Bạn chọn: </span><span className={ok ? "text-pos" : "text-fg"}>{optionLabel(questions, q, outcome.picks[q])}</span>
                </span>
                <span className="col-start-2 sm:col-start-auto sm:pt-0.5">
                  <span className="text-muted">Thị trường: </span><span className="text-fg">{optionLabel(questions, q, outcome.answers[q])}</span>
                </span>
              </li>
            );
          })}
        </ol>
        {outcome.simulated && <p className="m-0 mt-2 text-xs text-faint">Kết quả giả lập để thử luồng trả thưởng: không vào bảng xếp hạng, phiếu thật vẫn chờ chấm.</p>}
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-2 border-t border-line px-4 py-4 sm:justify-end sm:px-8">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
        <Button autoFocus onClick={onClose} className="inline-flex items-center gap-2">Tiếp tục <ArrowRight className="size-4" aria-hidden /></Button>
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
