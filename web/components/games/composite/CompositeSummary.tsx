"use client";

// Tổng kết ván của Thám tử Composite Man (#103): danh hiệu, Hạt Mầm đã cộng vào ví, bước hay lỡ nhất, và biểu đồ từng vụ với bốn dấu
// đúng kèm lý do để đọc lại.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { TIPS, reason } from "@/lib/games/composite";
import { STEPS, hitsOf, isHit, rankOf, type Case } from "@/lib/games/compositeCases";
import { GAMES_HREF } from "@/lib/market";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { CaseChart } from "./CaseChart";
import { CTA } from "./styles";

export function CompositeSummary({ run, picks, seeds, best, newRecord, receipt, onAgain }: {
  run: Case[]; picks: number[][]; seeds: number; best: number; newRecord: boolean; receipt: Receipt | null; onAgain: () => void;
}) {
  const hits = run.map((k, i) => hitsOf(k, picks[i])), total = hits.reduce((n, h) => n + h, 0), rank = rankOf(total);
  // Mở sẵn vụ đầu tiên còn lỡ dấu
  const [view, setView] = useState(() => Math.max(0, hits.findIndex((h) => h < STEPS.length)));
  const byStep = STEPS.map((_, s) => run.filter((k, i) => isHit(k, picks[i], s)).length);
  const weak = byStep.indexOf(Math.min(...byStep));
  const k = run[view];
  // Nút vừa bấm ở bàn chơi đã biến mất: đưa con trỏ tới danh hiệu để người dùng bàn phím, trình đọc màn hình biết đã sang tổng kết
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mx-auto grid w-full max-w-[1240px] gap-3.5">
      <section aria-labelledby="composite-rank" className="game-card grid animate-game-rise gap-[18px] rounded-2xl p-5 md:grid-cols-[1.1fr_1fr] md:gap-11 md:p-[30px]">
        <div className="flex flex-col items-start">
          <h1 ref={title} id="composite-rank" tabIndex={-1} className="m-0 focus:outline-none text-[30px] leading-[1.06] font-bold tracking-[-0.02em] text-balance text-fg sm:text-[44px]">{rank.title}</h1>
          <p className="m-0 mt-2 max-w-[46ch] text-[17px] text-fg-2 tabular-nums">
            Tìm đúng {fmtInt(total)} trên {fmtInt(run.length * STEPS.length)} dấu, trọn vẹn {fmtInt(hits.filter((h) => h === STEPS.length).length)} vụ. {rank.note}
          </p>
          <p className="m-0 mt-4 text-[30px] leading-tight font-bold text-game-composite tabular-nums">+{fmtInt(seeds)} Hạt Mầm</p>
          <p className={cx("m-0 mb-1 text-sm tabular-nums", newRecord ? "font-semibold text-medal-gold-fg" : "text-muted")}>{newRecord ? "Kỷ lục mới của bạn" : `Kỷ lục ${fmtInt(best)}`}</p>
          <SeedReceipt receipt={receipt} className="items-start! [&_p]:justify-start [&_p]:text-left" />
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button type="button" onClick={onAgain} className={CTA}>Chơi ván khác</button>
            <Link href={GAMES_HREF} className="inline-flex h-[52px] items-center rounded-xl border border-line-strong px-5 font-semibold whitespace-nowrap text-fg hover:border-muted">Về Sảnh Gieo Hạt</Link>
          </div>
        </div>
        <div>
          <h2 className="m-0 text-[19px] font-bold text-fg">Số vụ tìm đúng từng dấu</h2>
          <ul className="m-0 mt-1 list-none p-0">
            {STEPS.map((name, s) => (
              <li key={name} className="grid grid-cols-[62px_1fr_34px] items-center gap-3 py-[7px] font-semibold text-fg tabular-nums">
                {name}
                <span aria-hidden className="block h-3 overflow-hidden rounded-full bg-game-elev-3"><span className="block h-full rounded-full bg-game-composite" style={{ width: `${(byStep[s] / run.length) * 100}%` }} /></span>
                <span>{byStep[s]}/{run.length}</span>
              </li>
            ))}
          </ul>
          <p className="m-0 mt-1.5 text-[15px] text-fg-2">{byStep[weak] === run.length ? "Ván này bạn không lạc dấu nào." : TIPS[weak]}</p>
        </div>
      </section>

      <section aria-labelledby="composite-review" className="game-card rounded-2xl p-4 md:p-[22px]">
        <h2 id="composite-review" className="m-0 text-[19px] font-bold text-fg">Xem lại năm vụ</h2>
        <div role="group" aria-label="Chọn vụ" className="my-3 grid grid-cols-5 gap-1.5">
          {run.map((c, i) => (
            <button key={c.id} type="button" aria-pressed={i === view} onClick={() => setView(i)}
              className={cx("min-h-14 cursor-pointer rounded-[10px] border-[1.5px] px-1 py-1.5 text-[15px] leading-tight font-bold text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-game-composite",
                i === view ? "border-game-composite bg-game-elev-1" : "border-line bg-sunken hover:border-line-strong")}>
              Vụ {i + 1}<small className="block text-[13px] font-medium text-muted">đúng {hits[i]}/{STEPS.length}</small>
            </button>
          ))}
        </div>
        <p className="m-0 mb-2 max-w-[88ch] text-base text-fg">Vụ {view + 1}, {k.name}. {k.lesson}</p>
        <CaseChart k={k} shown={k.steps[STEPS.length - 1].stop + 1} range className="h-[320px] md:h-[460px]"
          marks={k.steps.flatMap((s, step) => (s.truth < 0 ? [] : [{ bar: s.truth, step, hit: isHit(k, picks[view], step) }]))} />
        <ul className="m-0 mt-3 grid list-none gap-2 p-0 tabular-nums md:grid-cols-2 md:gap-x-8 md:gap-y-3">
          {k.steps.map((s, step) => (
            <li key={STEPS[step]} className="grid grid-cols-[62px_1fr] gap-2.5 text-[15px] leading-normal text-fg-2">
              <b className={isHit(k, picks[view], step) ? "text-game-composite" : "text-neg"}>{STEPS[step]}<span className="sr-only">{isHit(k, picks[view], step) ? ", tìm đúng" : ", đã lỡ"}</span></b>
              <span>{reason(k, step, s.truth)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
