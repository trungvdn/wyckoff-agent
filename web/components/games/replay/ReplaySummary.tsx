"use client";

// Tổng kết một lượt Bắt Nhịp Sóng (#103): quãng đường của bạn và hệ thống, thói quen gọi, xem lại từng con sóng, sổ sóng.
import { useState } from "react";
import { LessonHint } from "@/components/course/LessonLink";
import { cx } from "@/components/ui/Card";
import { FAMILY_TEXT, JUDGE, LEAD, ROUNDS, explain, habitOf, titleOf, totalOf, winsOf, type WaveLog, type WaveRules } from "@/lib/games/replay";
import { Surfer } from "./art";
import { WaveChart } from "./WaveChart";
import { CARD, PRIMARY, WaveBook, meters } from "./parts";

export function ReplaySummary({ log, rules, book, record, loading, receipt, onAgain }: {
  log: WaveLog[]; rules: WaveRules; book: string; record: boolean; loading: boolean; receipt: React.ReactNode; onAgain: () => void;
}) {
  // Mở sẵn con sóng đáng xem nhất: bạn sai mà hệ thống đúng
  const [at, setAt] = useState(() => Math.max(0, log.findIndex((x) => x.points < 0 && x.system > 0)));
  const mine = totalOf(log, "points"), system = totalOf(log, "system"), x = log[at], text = FAMILY_TEXT[x.wave.family];
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="replay-result" className={cx(CARD, "grid items-center gap-x-6 gap-y-3 p-4 sm:grid-cols-[1fr_auto] sm:px-6 sm:py-5")}>
        <div>
          <h1 id="replay-result" className="m-0 text-[28px] leading-tight font-bold text-fg lg:text-[34px]">{titleOf(mine)}{record && <span className="ml-3 inline-block rounded-lg bg-ride-me/20 px-2.5 align-middle text-base text-ride-me">Kỷ lục mới</span>}</h1>
          <p className="m-0 mt-1 text-fg-2 tabular-nums">Đúng {winsOf(log)}/{log.length} con sóng. {habitOf(log, rules)}</p>
          <div className="mt-2 flex">{receipt}</div>
        </div>
        <button type="button" onClick={onAgain} disabled={loading} className={PRIMARY}>{loading ? "Đang tìm sóng…" : "Ra khơi tiếp"}</button>
        <Race mine={mine} system={system} max={ROUNDS * rules.points[0]} />
      </section>

      <section aria-labelledby="replay-review" className={cx(CARD, "grid gap-3 p-3 sm:p-5")}>
        <h2 id="replay-review" className="m-0 text-lg font-bold text-fg">Xem lại từng con sóng</h2>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {log.map((l, i) => (
            <button key={l.wave.id} type="button" aria-pressed={i === at} onClick={() => setAt(i)}
              className={cx("cursor-pointer rounded-xl border-2 bg-surface px-0.5 py-1.5 text-center leading-snug hover:border-ride-me", i === at ? "border-ride-me" : "border-line-strong")}>
              <span className="block text-xs text-muted sm:text-sm">{l.wave.symbol || `Sóng ${i + 1}`}</span>
              <b className={cx("block text-sm whitespace-nowrap tabular-nums sm:text-[19px]", l.points > 0 ? "text-pos" : "text-neg")}>{meters(l.points, true)}</b>
              <span className="block text-xs text-muted sm:text-sm">{FAMILY_TEXT[l.wave.family].name}</span>
            </button>
          ))}
        </div>
        <WaveChart key={x.wave.id} wave={x.wave} shown={LEAD + 1 + JUDGE} mine={x.mine} system={x.wave.system} near={rules.near} review />
        <div aria-live="polite" className="grid min-h-[76px] gap-1.5 rounded-xl bg-sunken px-4 py-3 text-fg-2">
          <p className="m-0"><b className="text-fg">{x.wave.symbol ? `${x.wave.symbol}, ${x.wave.date}. ` : "Biểu đồ mô phỏng. "}{text.shape}.</b> {explain(x, rules)}</p>
          <p className="m-0 text-sm text-muted">B: lúc bạn gọi. H: lúc hệ thống gọi. Khung nét đứt: phần sát mép bờ.</p>
          <LessonHint group="events" label={text.name} />
        </div>
      </section>

      <WaveBook book={book} />
      <p className="m-0 text-center text-[13px] text-muted">Giá đã điều chỉnh. Dữ liệu quá khứ, không phải khuyến nghị mua bán.</p>
    </div>
  );
}

/** Đường vào bờ: hai người lướt sóng ở quãng đường của mình, đảo ở mức tối đa. Tên và số ở hai hàng riêng nên không đè nhau. */
function Race({ mine, system, max }: { mine: number; system: number; max: number }) {
  const lo = Math.min(0, mine, system), at = (v: number) => `${4 + ((v - lo) / (max - lo)) * 82}%`;
  return (
    <div className="grid gap-2 sm:col-span-2">
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-[17px] font-bold tabular-nums">
        <span className="text-ride-me">Bạn {meters(mine)}</span><span className="text-ride-sys">Hệ thống {meters(system)}</span>
      </div>
      <div aria-hidden className="relative h-[84px] overflow-hidden rounded-xl bg-linear-to-b from-sea-sky to-sea-sky-low">
        <div className="absolute inset-x-0 bottom-0 h-7 border-t-4 border-sea-foam bg-sea-water" />
        <svg viewBox="0 0 90 84" className="absolute right-0 bottom-0 h-full w-[90px]">
          <path d="M4 84Q46 44 90 50V84Z" className="fill-sea-sun" />
          <path d="M62 54q-3-22 4-34m0 0q-16-4-20 8m20-8q14-6 18 6" className="stroke-pos" strokeWidth="5" fill="none" strokeLinecap="round" />
        </svg>
        {[{ v: system, c: "text-ride-sys" }, { v: mine, c: "text-ride-me" }].map(({ v, c }) => (
          <svg key={c} viewBox="-26 -50 52 58" className={cx("absolute bottom-[19px] h-[52px] w-[46px] -translate-x-1/2", c)} style={{ left: at(v) }}><Surfer /></svg>
        ))}
      </div>
    </div>
  );
}
