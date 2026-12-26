"use client";

// Tổng kết ván La Bàn Dòng Tiền (#103): danh hiệu, điểm trung bình, thưởng (hoặc lý do không nhận), quỹ so với chỉ số chung, và bốn pha
// xếp cạnh nhau: xu bạn đặt đâu, tiền chảy về đâu.
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct, fmtPctInt, fmtShare1 } from "@/lib/format";
import { COINS, GROUPS, PHASES, groupName, type CompassPlaced } from "@/lib/games/compass";
import { GAMES_HREF } from "@/lib/market";
import { DEW_NOTE } from "../arcade/SeedReceipt";
import { Disc } from "./Compass";
import { Disclaimer } from "./CompassLobby";
import { PRIMARY, SECOND, TILE, toneOf } from "./styles";

export function CompassSummary({ run, busy, error, onAgain }: { run: CompassPlaced; busy: boolean; error: string | null; onAgain: () => void }) {
  const f = run.finished!;
  const notes = [
    !f.rewarded && "Hôm nay đã đủ ván có thưởng nên ván này không cộng Hạt Mầm.",
    run.bonus > 0 && `Thẻ Nhân Đôi cộng thêm ${fmtInt(run.bonus)} Hạt Mầm.`,
    run.dew > 0 ? run.dew_note === "day_cap" && DEW_NOTE.day_cap : run.dew_note ? DEW_NOTE[run.dew_note] : "Giọt Sương có từ 65 điểm trở lên.",
  ].filter(Boolean);
  return (
    <div className="@container mx-auto grid w-full max-w-[1240px] animate-game-rise gap-3.5">
      <section aria-labelledby="compass-summary" className="game-card-hi grid gap-5 rounded-2xl p-5 @min-[760px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] @min-[760px]:px-8 @min-[760px]:py-7">
        <div>
          <h1 id="compass-summary" className="m-0 text-[clamp(32px,4.4cqw,50px)] leading-[1.04] font-bold tracking-[-0.02em] text-balance text-fg">{f.title}</h1>
          <p className="m-0 mt-2 max-w-[48ch] text-[17px] leading-normal text-pretty text-fg-2">{f.body}</p>
          <p className="m-0 mt-4 flex items-baseline gap-2.5">
            <b className="text-[64px] leading-[.95] tracking-[-0.03em] text-fg tabular-nums">{fmtInt(f.score)}</b><span className="text-[17px] text-fg-2">điểm trung bình bốn pha</span>
          </p>
          {error && <p role="alert" className="m-0 mt-3 text-[15px] text-neg">{error}</p>}
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button type="button" onClick={onAgain} disabled={busy} className={PRIMARY}>{busy ? "Đang bày la bàn…" : "Xoay lại la bàn"}</button>
            <Link href={GAMES_HREF} className={SECOND}>Về Sảnh Gieo Hạt</Link>
          </div>
        </div>
        <div className="grid content-start gap-2">
          <dl className="m-0 grid grid-cols-2 gap-2">
            <Tile label="Hạt Mầm" value={`+${fmtInt(f.seeds)}`} tone="text-pos" />
            <Tile label="Giọt Sương" value={`+${fmtInt(run.dew)}`} tone="text-dew" />
            <Tile label="Quỹ sau bốn pha" value={fmtPct(f.fund_pct)} tone={toneOf(f.fund_pct)} />
            <Tile label="Chỉ số chung" value={fmtPct(f.index_pct)} tone={toneOf(f.index_pct)} />
            <Tile label="Quỹ sụt nhiều nhất từ đỉnh, đo cuối mỗi pha" value={fmtShare1(f.max_dd_pct)} tone="text-fg" className="col-span-2" />
          </dl>
          {notes.length > 0 && <p className="m-0 text-[15px] leading-normal text-fg-2 tabular-nums">{notes.join(" ")}</p>}
        </div>
      </section>

      <section aria-labelledby="compass-rounds" className="game-card rounded-2xl p-5">
        <h2 id="compass-rounds" className="m-0 text-xl leading-tight font-bold text-fg">
          {f.score === 100 ? "Cả bốn pha bạn đều đứng đúng dòng" : `Bạn mất điểm nhiều nhất ở pha ${PHASES[f.weakest - 1]}`}
        </h2>
        <p className="m-0 mt-1 text-sm text-muted">Thanh màu là xu bạn đặt, hai hình tròn là hai nhóm tiền chảy về.</p>
        <ol className="m-0 mt-3.5 grid list-none gap-x-[22px] gap-y-4.5 p-0 @min-[640px]:grid-cols-2 @min-[1000px]:grid-cols-4">
          {run.history.map((r) => {
            const placed = GROUPS.filter((g) => r.coins[g.id]);
            return (
              <li key={r.round}>
                <h3 className="m-0 flex justify-between text-[17px] leading-tight font-bold text-fg"><span>{r.name}</span><span className="tabular-nums">{fmtInt(r.score)}</span></h3>
                <p className="m-0 mt-0.5 text-[15px] leading-snug text-fg-2">{r.hot.title}</p>
                <div aria-hidden className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5">
                  <div className="flex h-[42px] gap-0.5">
                    {placed.map((g) => (
                      <span key={g.id} title={`${g.name} ${fmtPctInt(r.coins[g.id] * COINS)}`} style={{ flex: r.coins[g.id], background: g.color }}
                        className="grid place-items-center rounded-[5px] text-sm font-bold text-on-game-accent tabular-nums">{fmtInt(r.coins[g.id])}</span>
                    ))}
                  </div>
                  <div className="flex gap-[7px] pr-1">
                    {r.top.map((id) => <span key={id} className="size-[42px]"><Disc id={id} className="shadow-[0_0_0_2px_var(--color-game-elev-1),0_0_0_4px_var(--color-art-wood-55)]" /></span>)}
                  </div>
                </div>
                <p className="m-0 mt-2 text-sm text-muted tabular-nums">Bạn đặt {placed.map((g) => `${g.name} ${fmtInt(r.coins[g.id])}`).join(", ")}</p>
                <p className="m-0 mt-0.5 text-sm text-fg">Tiền về {r.top.map(groupName).join(", ")}</p>
              </li>
            );
          })}
        </ol>
      </section>
      <Disclaimer className="m-0 text-center text-[13px] text-muted" />
    </div>
  );
}

function Tile({ label, value, tone, className }: { label: string; value: string; tone: string; className?: string }) {
  return (
    <div className={cx(TILE, className)}>
      <dt className="text-sm leading-snug text-fg-2">{label}</dt>
      <dd className={cx("m-0 text-[28px] leading-tight font-bold whitespace-nowrap tabular-nums", tone)}>{value}</dd>
    </div>
  );
}
