"use client";

// Kết quả của Bản Lĩnh Vào Lệnh (#103): một phiên (so giá với hệ thống trên cùng một trục, xem lại từng nhịp) và tổng kết ván.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtPrice } from "@/lib/format";
import { signOf, titleOfRun, titleOfSession, worstBeat, type OrderRun, type SessionReview } from "@/lib/games/order";
import { DewIcon } from "../arcade/DewIcon";
import { CARD, PRIMARY } from "./art";
import { Disclaimer } from "./OrderLobby";

const HEAD = "m-0 text-[26px] leading-tight font-bold text-fg lg:text-[32px]";
const PANEL = `${CARD} grid items-center gap-x-6 gap-y-3.5 p-4 sm:grid-cols-[1fr_auto] sm:px-6 sm:py-5`;
const choice = (on: boolean) => cx("cursor-pointer rounded-xl border-2 bg-surface px-1 py-2 text-center leading-snug hover:border-ride-me", on ? "border-ride-me" : "border-line-strong");

export function SessionResult({ review, last, onNext }: { review: SessionReview; last: boolean; onNext: () => void }) {
  const { mission: m, bell } = review;
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="order-session" className={PANEL}>
        <div>
          <h1 id="order-session" className={HEAD}>{titleOfSession(review)}</h1>
          <p className="m-0 mt-1 text-fg-2 tabular-nums">
            {m.name}. {bell ? `Còn ${bell.qty} thùng lúc chuông reo, ${m.forced ? "bị bán giải chấp" : "khớp giá chung ATC"}.` : "Xong trước chuông."}{" "}
            <span className="inline-flex items-center gap-1.5 align-bottom"><DewIcon className={cx("size-5", !review.ok && "opacity-40")} />{review.ok ? "Đạt" : "Chưa đạt"}</span>
          </p>
        </div>
        <button type="button" autoFocus onClick={onNext} className={PRIMARY}>{last ? "Xem tổng kết" : "Phiên tiếp"}</button>
        <Compare review={review} />
      </section>
      <Beats key={m.id} review={review} />
      <Disclaimer />
    </div>
  );
}

export function RunSummary({ run, receipt, busy, error, onAgain }: { run: OrderRun; receipt: React.ReactNode; busy: boolean; error: string | null; onAgain: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, run.reviews.findIndex((r) => !r.ok)));
  const f = run.finished, review = run.reviews[at];
  if (!f) return null;
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="order-run" className={PANEL}>
        <div>
          <h1 id="order-run" className={HEAD}>{titleOfRun(f.passed)}</h1>
          <p className="m-0 mt-1 text-fg-2 tabular-nums">Đạt {f.passed}/{run.sessions} phiên. {f.habit}</p>
          <div className="mt-2 flex min-h-[52px]">{receipt}</div>
        </div>
        <div className="grid gap-1.5">
          <button type="button" onClick={onAgain} disabled={busy} className={PRIMARY}>{busy ? "Đang mở chợ…" : "Chơi lại"}</button>
          {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:col-span-2 sm:gap-2.5">
          {run.reviews.map((r, i) => (
            <button key={r.mission.id} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={choice(i === at)}>
              <span className="block text-[13px] text-muted sm:text-sm">{r.mission.name}</span>
              <b className={cx("block text-[15px] sm:text-base", r.ok ? "text-pos" : "text-neg")}>{r.ok ? "Đạt" : "Chưa đạt"}</b>
            </button>
          ))}
        </div>
        <Compare review={review} />
      </section>
      <Beats key={review.mission.id} review={review} />
      <Disclaimer />
    </div>
  );
}

/** Tám thùng của người chơi và của hệ thống xếp trên cùng trục giá, kèm vùng giá khéo. Hai cỡ vẽ: điện thoại và máy tính. */
function Compare({ review }: { review: SessionReview }) {
  const m = review.mission, verb = m.side === "buy" ? "mua" : "bán";
  return (
    <div className="grid gap-2 sm:col-span-2">
      <p className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-lg font-bold tabular-nums">
        <span className="text-ride-me">Bạn {verb} {fmtPrice(review.avg_vnd / 1000)}</span>
        <span className="text-ride-sys">Hệ thống {fmtPrice(review.system_avg_vnd / 1000)}</span>
      </p>
      <PriceAxis review={review} W={360} className="sm:hidden" />
      <PriceAxis review={review} W={1080} className="hidden sm:block" />
    </div>
  );
}

function PriceAxis({ review, W, className }: { review: SessionReview; W: 360 | 1080; className: string }) {
  const m = review.mission, sg = signOf(m), small = W === 360, buy = m.side === "buy", par = review.par * sg;
  const group = (fills: [number, number][]) => {
    const by = new Map<number, number>();
    for (const [u, n] of fills) by.set(u * sg, (by.get(u * sg) ?? 0) + n);
    return [...by];
  };
  const mine = group(review.fills), sys = group(review.system_fills), at = [...mine, ...sys].map(([p]) => p);
  let lo = Math.floor(Math.min(...at, par)) - 1, hi = Math.ceil(Math.max(...at, par)) + 1;
  while (hi - lo < 6) {
    hi += 1;
    lo -= 1;
  }
  const cw = (W - 20) / (hi - lo + 1), cs = Math.min(small ? 13 : 20, cw / 2 - 2), x = (p: number) => 10 + (p - lo + 0.5) * cw;
  const tall = (g: [number, number][]) => Math.max(...g.map(([, n]) => Math.ceil(n / 2) * (cs + 1)));
  const y1 = tall(mine) + 26, y2 = y1 + tall(sys) + 26, H = y2 + (small ? 26 : 30), edge = x(par), every = Math.ceil((small ? 44 : 60) / cw);
  const boxes = (g: [number, number][], y: number, cls: string) => g.flatMap(([p, n]) => Array.from({ length: n }, (_, j) => (
    <rect key={`${p}-${j}`} x={x(p) + ((j % 2) - (Math.min(n - (j - (j % 2)), 2) - 1) / 2) * (cs + 2) - cs / 2} y={y - (Math.floor(j / 2) + 1) * (cs + 1)} width={cs} height={cs} rx="3" className={cls} />
  )));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Các thùng của bạn và của hệ thống trên trục giá, vùng ${buy ? "mua" : "bán"} khéo ${buy ? "dưới" : "trên"} ${fmtPrice((m.base_vnd + par * m.tick_vnd) / 1000)}`} className={cx("w-full", className)}>
      <rect x={buy ? 0 : edge} width={buy ? edge : W - edge} height={y2} rx="8" className="fill-pos/12" />
      <path d={`M${edge} 0V${y2}`} className="stroke-pos" strokeWidth="2" strokeDasharray="6 5" />
      <text x={buy ? edge - 8 : edge + 8} y="15" textAnchor={buy ? "end" : "start"} fontSize={small ? 12 : 15} className="fill-pos font-bold">Vùng {buy ? "mua" : "bán"} khéo</text>
      <path d={`M10 ${y1 + 1}H${W - 10}M10 ${y2 + 1}H${W - 10}`} className="stroke-line-strong" strokeWidth="2" />
      {boxes(mine, y1, "fill-ride-me")}
      {boxes(sys, y2, "fill-ride-sys")}
      {Array.from({ length: hi - lo + 1 }, (_, i) => i % every === 0 && (
        <text key={i} x={x(lo + i)} y={y2 + (small ? 18 : 21)} textAnchor="middle" fontSize={small ? 12 : 14} className="fill-muted tabular-nums">{fmtPrice((m.base_vnd + (lo + i) * m.tick_vnd) / 1000)}</text>
      ))}
    </svg>
  );
}

/** Từng nhịp: bạn chọn gì, hệ thống chọn gì ở đúng tình thế đó, và vì sao. */
function Beats({ review }: { review: SessionReview }) {
  const [at, setAt] = useState(() => worstBeat(review));
  const b = review.beats[at];
  return (
    <section aria-labelledby="order-beats" className={`${CARD} grid gap-3 p-3 sm:p-5`}>
      <h2 id="order-beats" className="m-0 text-lg font-bold text-fg">Xem lại từng nhịp</h2>
      <div className="grid auto-cols-fr grid-flow-col gap-1.5 sm:gap-2.5">
        {review.beats.map((x, i) => (
          <button key={i} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={choice(i === at)}>
            <span className="block text-[13px] text-muted sm:text-sm">Nhịp {i + 1}</span>
            <b className="block text-sm text-ride-me sm:text-base"><span className="sr-only">Bạn: </span>{x.you}</b>
            <b className="block text-sm text-ride-sys sm:text-base"><span className="sr-only">Hệ thống: </span>{x.system}</b>
          </button>
        ))}
      </div>
      <div aria-live="polite" className="grid min-h-[78px] content-start gap-1 rounded-xl bg-sunken px-4 py-3 text-fg-2">
        <p className="m-0"><b className="text-ride-sys">Hệ thống:</b> {b.system_note}</p>
        <p className="m-0"><b className="text-ride-me">Bạn:</b> {b.you_note}</p>
      </div>
    </section>
  );
}
