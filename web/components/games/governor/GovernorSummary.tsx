"use client";

// Tổng kết nhiệm kỳ của Thống Đốc Ngân Hàng (#103): danh hiệu, Hạt Mầm, bảng tâm trạng ba người dân qua từng quý kèm nấc lãi suất
// đã gạt, một câu lịch sử ở kịch bản 2008, 2022. Pháo giấy khi giữ yên từ 4 quý và không mất ghế.
import { Sprout } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { PEOPLE, calmQuarters, fmtNotch, moodOf, rankOf, seedsOf, type QuarterLog, type Run } from "@/lib/games/governor";
import { EDGE, QUARTERS, angryOne, isCalm } from "@/lib/games/governorEvents";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";
import { AdviceCard } from "./AdviceCard";
import { Citizen } from "./Citizen";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function GovernorSummary({ run, log, best, newRecord, receipt, onAgain, onLobby }: {
  run: Run; log: QuarterLog[]; best: number; newRecord: boolean; receipt: React.ReactNode; onAgain: () => void; onLobby: () => void;
}) {
  const angry = angryOne(log[log.length - 1].levels);
  const calm = calmQuarters(log);
  const shown = useCountUp(seedsOf(log), 900, 250);
  // Mở sẵn quý đầu tiên còn cách tốt hơn
  const [picked, setPicked] = useState(() => Math.max(0, log.findIndex((q) => q.advice.yours < q.advice.best)));
  // Nút chơi tiếp nhận focus nhưng không kéo trang xuống đáy
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => again.current?.focus({ preventScroll: true }), []);
  const celebrate = angry < 0 && calm >= 4;

  useEffect(() => {
    if (!celebrate) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: 80, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200, origin: { x: 0.5, y: 0.3 },
        colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean), disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [celebrate]);

  return (
    <section aria-labelledby="governor-summary" className="game-card-hi mx-auto flex w-full max-w-[820px] animate-game-rise flex-col gap-4 rounded-2xl px-3.5 py-5 sm:p-7">
      <header className="flex flex-col items-center gap-1 text-center">
        <p className="m-0 text-sm text-muted">{run.name}</p>
        <h1 id="governor-summary" className="m-0 text-[28px] leading-tight font-bold text-balance text-fg sm:text-[38px]">{rankOf(log, angry)}</h1>
        <p className="m-0 flex items-center gap-2 text-[28px] leading-tight font-bold text-pos tabular-nums"><Sprout className="size-7" aria-hidden />+{fmtInt(Math.round(shown))}</p>
        <p className="m-0 text-base text-fg-2">
          {angry >= 0 ? `${PEOPLE[angry].name} nổi giận, nhiệm kỳ dừng ở quý ${log.length}` : <><b className="text-fg tabular-nums">{calm}/{QUARTERS}</b> quý cả ba cùng yên</>}
        </p>
        <p className={cx("m-0 text-sm", newRecord ? "font-semibold text-medal-gold" : "text-muted")}>{newRecord ? "Kỷ lục mới!" : <>Kỷ lục <span className="tabular-nums">{fmtInt(best)}</span></>}</p>
        {receipt}
      </header>

      <table className="w-full table-fixed border-separate border-spacing-1 text-[13px] sm:border-spacing-1.5 sm:text-sm">
        <caption className="sr-only">Tâm trạng từng quý</caption>
        <thead>
          <tr className="text-muted">
            <th className="w-[58px] sm:w-[110px]"><span className="sr-only">Người dân</span></th>
            {run.events.map((e, i) => <th key={e.id} scope="col" title={e.title} className="font-mono font-semibold tabular-nums">{i + 1}</th>)}
          </tr>
        </thead>
        <tbody>
          {PEOPLE.map((p, i) => (
            <tr key={p.name}>
              <th scope="row" className="text-left leading-tight font-semibold text-fg">{p.name}</th>
              {run.events.map((e, q) => {
                const x = log[q]?.levels[i];
                return x == null ? <td key={e.id} className="rounded-lg bg-sunken text-center text-muted">–</td> : (
                  <td key={e.id} title={moodOf(i, x).text} className={cx("rounded-lg p-0.5", isCalm(x) ? "bg-gov-cell-calm" : Math.abs(x) === EDGE ? "bg-gov-cell-edge" : "bg-gov-cell-warn")}>
                    <Citizen who={i} level={x} className="mx-auto block w-full max-w-[56px]" /><span className="sr-only">{moodOf(i, x).text}</span>
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" className="text-left leading-tight font-semibold text-fg">Lãi suất</th>
            {run.events.map((e, q) => <td key={e.id} className="text-center font-mono text-fg-2 tabular-nums">{log[q] ? fmtNotch(log[q].plan.notch) : "–"}</td>)}
          </tr>
        </tbody>
      </table>

      <section aria-labelledby="governor-advice" className="flex flex-col gap-3 rounded-xl bg-sunken p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="governor-advice" className="m-0 text-base font-bold text-fg">Hệ thống sẽ chọn gì?</h2>
          <div role="group" aria-label="Xem lại quý" className="flex gap-1">
            {log.map((q, i) => (
              <button key={run.events[i].id} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}
                aria-label={`Quý ${i + 1}: ${q.advice.yours < q.advice.best ? "còn cách tốt hơn" : "đã tối ưu"}`}
                className={cx("grid size-11 cursor-pointer place-items-center rounded-lg border-2 font-mono text-[15px] font-semibold tabular-nums transition-colors",
                  i === picked ? "border-game-governor bg-game-governor/20 text-fg" : "border-transparent hover:border-line-strong", i !== picked && (q.advice.yours < q.advice.best ? "text-verdict-rich" : "text-verdict-cheap"))}>{i + 1}</button>
            ))}
          </div>
        </div>
        <p className="m-0 text-sm text-muted">Tin quý {picked + 1}: <b className="text-fg">{run.events[picked].title}</b></p>
        <AdviceCard log={log[picked]} next={run.events[picked + 1]?.shock} className="sm:min-h-[290px]" />
      </section>

      {run.outcome && <p className="m-0 border-l-[3px] border-medal-gold pl-3 text-sm leading-relaxed text-fg-2"><b className="text-fg">Chuyện thật:</b> {run.outcome}</p>}

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
        <Button variant="ghost" onClick={onLobby}>Đổi kịch bản</Button>
        <Button ref={again} onClick={onAgain}>{run.mode === "random" ? "Nhiệm kỳ mới" : "Chơi lại kịch bản này"}</Button>
      </div>
    </section>
  );
}
