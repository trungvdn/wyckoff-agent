"use client";

// Cột bên của Đường đua: so găng với một người, phân bố ROI của cả đoàn, diễn biến các phiên gần nhất.
import { memo } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDateShort, fmtInt, fmtPct2, fmtRate } from "@/lib/format";
import { latestAt } from "@/lib/race";
import type { ContestRace, RaceEvent, RaceHist } from "@/lib/types";
import { arenaPanel } from "../arena";
import { roiTone } from "../contestUi";
import { AsOf } from "./RaceMe";

const FEED_ROWS = 5;

interface DuelProps { race: ContestRace; session: number; rival: number | null; pick: (runner: number | null) => void; playing: boolean }

export const RaceDuel = memo(function RaceDuel({ race, session, rival: picked, pick, playing }: DuelProps) {
  const frame = latestAt(race.frames, session);
  const me = race.runners.find((r) => r.you);
  const rival = picked != null ? race.runners[picked] : null;
  const a = frame && me?.points.find((p) => p.s === frame.s), b = frame && rival?.points.find((p) => p.s === frame.s);
  let rows: [string, string, string][] = [];
  if (rival && b) {
    // Đếm phiên theo hạng đã lưu: không có hai người cùng hạng
    const both = frame && me ? me.points.flatMap((p) => { const q = rival.points.find((x) => x.s === p.s); return q && p.s <= frame.s ? [p.rank < q.rank] : []; }) : [];
    const won = both.filter(Boolean).length;
    rows = [
      ["ROI", a ? fmtPct2(a.roi_pct) : "—", fmtPct2(b.roi_pct)],
      ["Hạng", a ? fmtInt(a.rank) : "—", fmtInt(b.rank)],
      ["Phiên có lệnh", a ? fmtInt(a.active) : "—", fmtInt(b.active)],
      ["Số phiên đứng trên", a ? fmtInt(won) : "—", a ? fmtInt(both.length - won) : "—"],
    ];
  }
  return (
    <section aria-labelledby="race-duel-h" aria-live={playing ? "off" : "polite"} className={cx(arenaPanel, "min-h-[212px]")}>
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 id="race-duel-h" className="m-0 min-w-0 truncate text-[17px] font-semibold">{rival ? `Bạn và ${rival.nickname}` : "So găng"}</h2>
        {rival && <button type="button" onClick={() => pick(null)} className="h-10 flex-none rounded-lg border border-line-strong px-3 text-[13px] font-semibold hover:border-muted">Bỏ chọn</button>}
      </div>
      {rival ? b && rows.length > 0 ? (
        <dl className="m-0 flex flex-col gap-2 text-sm">
          {rows.map(([k, x, y]) => (
            <div key={k} className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3">
              <dd className={cx("order-1 m-0 font-mono text-base font-semibold tabular-nums", k === "ROI" ? a && roiTone(a.roi_pct) : "text-pos")}><span className="sr-only">Bạn: </span>{x}</dd>
              <dt className="order-2 text-[13px] text-muted">{k}</dt>
              <dd className={cx("order-3 m-0 text-right font-mono text-base font-semibold tabular-nums", k === "ROI" ? roiTone(b.roi_pct) : "text-jersey-climb")}><span className="sr-only">{rival.nickname}: </span>{y}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="m-0 text-sm text-muted">Người này chưa vào giải ở phiên đang xem.</p>
        : <p className="m-0 text-sm text-muted">Chọn một người ở bảng xếp hạng. Đường của họ sáng lên trên Đường đua, kèm số phiên mỗi bên đứng trên.</p>}
      {rival && <AsOf race={race} session={session} />}
    </section>
  );
});

function Bars({ h }: { h: RaceHist }) {
  const max = Math.max(1, ...h.bins);
  const edge = (i: number) => h.from_pct + i * h.step_pct;
  return (
    <div>
      <ul className="m-0 flex h-[108px] list-none items-end gap-[3px] p-0">
        {h.bins.map((n, i) => (
          <li key={i} title={`${fmtRate(edge(i))} tới ${fmtRate(edge(i + 1))}: ${fmtInt(n)} người`} style={{ height: `${Math.max(2, (n / max) * 82)}%` }}
            className={cx("relative min-w-0 flex-1 rounded-t-[3px] transition-[height] duration-300", i === h.mine ? "bg-pos" : "bg-line-strong")}>
            <span className="sr-only">{`${fmtRate(edge(i))} tới ${fmtRate(edge(i + 1))}: ${fmtInt(n)} người${i === h.mine ? ", có bạn" : ""}`}</span>
            {i === h.mine && <span className="absolute bottom-full left-1/2 -translate-x-1/2 rounded bg-game-elev-1 px-1 text-[13px] font-semibold text-pos" aria-hidden="true">Bạn</span>}
          </li>
        ))}
      </ul>
      <p className="m-0 flex justify-between border-t border-line-strong pt-1.5 font-mono text-[13px] text-muted tabular-nums" aria-hidden="true">
        <span>{fmtRate(edge(0))}</span><span className="font-sans">ROI</span><span>{fmtRate(edge(h.bins.length))}</span>
      </p>
    </div>
  );
}

export const RacePack = memo(function RacePack({ race, session }: { race: ContestRace; session: number }) {
  const f = latestAt(race.frames, session);
  if (!f) return null;
  return (
    <section aria-labelledby="race-pack-h" className={arenaPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="race-pack-h" className="m-0 text-[17px] font-semibold">Cả đoàn đang ở đâu</h2>
        <span className="text-[13px] text-muted tabular-nums">{fmtInt(f.in_profit)}/{fmtInt(f.entrants)} người có lãi</span>
      </div>
      {f.hist ? <Bars h={f.hist} /> : <p className="m-0 text-sm text-muted">Biểu đồ phân bố có khi giải từ 10 người.</p>}
      <AsOf race={race} session={session} />
    </section>
  );
});

function EventText({ e }: { e: RaceEvent }) {
  const who = <b className="font-semibold">{e.you ? "Bạn" : e.nickname}</b>;
  if (e.kind === "lead") return <>{who} giành Áo vàng từ {e.from_you ? "bạn" : e.from}</>;
  return <>{who} vượt {fmtInt(e.places)} bậc lên hạng {fmtInt(e.rank)}</>;
}

export const RaceFeed = memo(function RaceFeed({ race, session }: { race: ContestRace; session: number }) {
  const items = race.frames.filter((f) => f.s <= session).reverse().flatMap((f) => f.events.map((e, i) => ({ s: f.s, i, e }))).slice(0, FEED_ROWS);
  return (
    <section aria-labelledby="race-feed-h" className={cx(arenaPanel, "min-h-[262px]")}>
      <h2 id="race-feed-h" className="m-0 text-[17px] font-semibold">Diễn biến</h2>
      {items.length === 0 ? <p className="m-0 text-sm text-muted">Có từ phiên thứ hai được xếp hạng, khi thứ hạng bắt đầu đổi.</p> : (
        <ol className="m-0 flex list-none flex-col p-0">
          {items.map(({ s, i, e }) => (
            <li key={`${s}-${i}`} className="grid grid-cols-[52px_minmax(0,1fr)] gap-2.5 border-t border-line py-2 text-sm first:border-t-0">
              <span className="font-mono text-[13px] leading-5 text-muted tabular-nums">{fmtDateShort(race.sessions[s - 1])}</span>
              <span className="break-words tabular-nums"><EventText e={e} /></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
});
