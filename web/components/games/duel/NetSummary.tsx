"use client";

// Tổng kết một trận Đấu Trường Nến Mù (#103): kết quả ba bên, ba đai kỷ luật, biểu đồ cả trận với đường giữ của Bạn và hệ thống,
// lưới 10 hiệp bấm để xem hệ thống nghĩ gì. Số tiền tính bằng `runNet` như trong trận; Hạt Mầm do server chấm lại (`receipt`).
import { ArrowRight, LoaderCircle } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { pnlTone } from "@/components/paper/labels";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2 } from "@/lib/format";
import { round2, type DuelRoomScenario, type DuelSystem } from "@/lib/games/duel";
import { BELT_IDS, beltsOf, enteredNet, netOutcome, netRoi, roundStart, runNet, type NetBook, type NetRules, type Pick } from "@/lib/games/duelNet";
import { NetChart, type Scale } from "./NetChart";
import type { NetFoe } from "./NetMatch";
import { BeltPicture } from "./pictures";
import { BELT_WORDS, PICK_WORDS, SYSTEM_WORDS } from "./words";

type Row = { key: string; name: string; tone: string; cell: string; picks: string; book: NetBook };

export function NetSummary({ scenario, rules, picks, foe, bot, system, receipt, extra, onAgain, againLabel, againLoading = false, onBack, backLabel }: {
  scenario: DuelRoomScenario; rules: NetRules; picks: string; foe: NetFoe;
  /** Đấu với bot: bot đứng ngoài cả trận là theo quy tắc nên vẫn tính 0% */
  bot: boolean;
  /** Lời giải của hệ thống; null khi lượt đấu phòng chưa gửi xong */
  system: DuelSystem | null;
  receipt?: ReactNode;
  /** Thẻ thách đấu bạn bè hoặc bảng của phòng */
  extra?: ReactNode;
  onAgain?: () => void; againLabel?: string; againLoading?: boolean;
  onBack: () => void; backLabel: string;
}) {
  const { bars } = scenario;
  const last = bars.length - 1;
  const { me, them, sys } = useMemo(() => {
    const run = (p: string | null | undefined) => (p ? runNet(bars, rules, p, last, true) : null);
    return { me: runNet(bars, rules, picks, last, true), them: run(foe.picks), sys: run(system?.picks) };
  }, [bars, rules, picks, foe.picks, system, last]);
  const entered = enteredNet(picks), belts = beltsOf(me);
  const roi = (k: NetBook | null) => (k ? round2(netRoi(k, bars, last, rules)) : null);
  const outcome = them ? netOutcome(netRoi(me, bars, last, rules), netRoi(them, bars, last, rules), entered, bot || enteredNet(foe.picks ?? "")) : null;
  const title = outcome == null ? "Đã xong lượt của bạn" : !entered ? "Bạn chưa vào sân" : outcome === "win" ? "Bạn thắng trận!" : outcome === "draw" ? "Hòa trận" : `${foe.name} thắng`;

  // Mở sẵn hiệp đáng xem nhất: hiệp lỡ đai đầu tiên, không có thì hiệp đầu tiên chọn khác hệ thống
  const [chosen, setChosen] = useState<number | null>(null);
  const missed = me.log.findIndex((x) => x.fault), differs = system ? [...picks].findIndex((p, r) => p !== system.picks[r]) : -1;
  const sel = chosen ?? (missed >= 0 ? missed : Math.max(0, differs));

  const rows: Row[] = [
    { key: "me", name: "Bạn", tone: "text-duel-me", cell: "bg-duel-me/30", picks, book: me },
    ...(them && foe.picks ? [{ key: "foe", name: foe.name, tone: "text-game-duel", cell: "bg-game-duel/30", picks: foe.picks, book: them }] : []),
    ...(sys && system ? [{ key: "sys", name: "Hệ thống", tone: "text-duel-sys", cell: "bg-duel-sys/30", picks: system.picks, book: sys }] : []),
  ];

  /** Đường nối giá đóng cửa các nến một bên đang giữ; chấm đỏ là chỗ ngã */
  const held = (s: Scale, k: NetBook, tone: string, shift: number) => (
    <g key={tone} className={tone}>
      {k.log.map((x, r) => {
        if (!x.in) return null;
        const from = roundStart(rules, r), to = x.fall ? x.fall.i : from + rules.roundBars;
        const points = Array.from({ length: to - from + 1 }, (_, j) =>
          x.fall?.i === from + j ? `${s.x(to)} ${s.y(x.fall.price)}` : `${s.x(from + j)} ${Math.min(s.height - 60, s.y(bars[from + j].c * 1000) + shift)}`);
        return (
          <g key={r}>
            <path d={`M${points.join("L")}`} className="fill-none stroke-current" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
            {x.fall && <circle cx={s.x(x.fall.i)} cy={s.y(x.fall.price)} r={5} className="fill-surface stroke-neg" strokeWidth={3} />}
          </g>
        );
      })}
    </g>
  );

  const myFault = me.log[sel].fault, sysFall = sys?.log[sel].fall;
  return (
    <div className="mx-auto flex w-full max-w-[1240px] animate-game-rise flex-col gap-3">
      <section aria-labelledby="duel-result" className="game-card grid items-center gap-4 rounded-2xl p-4 text-center sm:px-6 lg:grid-cols-[1.25fr_1.4fr_auto] lg:gap-6 lg:text-left">
        <div>
          <h1 id="duel-result" className="m-0 text-[28px] leading-tight font-bold text-fg sm:text-[32px]">{title}</h1>
          <p className="m-0 mt-1 text-sm text-fg-2">
            {scenario.symbol ? <>Mã ẩn danh là <b className="text-fg">{scenario.symbol}</b>, từ {scenario.startDate} tới {scenario.endDate}.</> : "Biểu đồ mô phỏng, không phải mã thật."}
          </p>
          {receipt && <div className="mt-2 lg:[&>div]:items-start">{receipt}</div>}
        </div>
        <dl className={cx("m-0 grid gap-2 text-center", rows.length === 3 ? "grid-cols-3" : rows.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
          {rows.map((x) => (
            <div key={x.key} className="min-w-0">
              <dt className={cx("truncate text-sm font-semibold", x.tone)}>{x.name}</dt>
              <dd className={cx("m-0 text-2xl font-bold tabular-nums", pnlTone(roi(x.book)))}>{fmtPct2(roi(x.book))}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {onAgain && (
            <Button autoFocus onClick={onAgain} disabled={againLoading} aria-busy={againLoading} className="inline-flex h-12 items-center justify-center gap-2">
              {againLabel}{againLoading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
            </Button>
          )}
          <Button variant="ghost" onClick={onBack} className="h-12">{backLabel}</Button>
        </div>
      </section>

      <section aria-labelledby="duel-belts" className="game-card grid gap-3 rounded-2xl px-4 py-3 sm:px-6 md:grid-cols-[auto_repeat(3,1fr)] md:items-center md:gap-5">
        <h2 id="duel-belts" className="m-0 text-lg font-bold text-fg">Đai kỷ luật</h2>
        {BELT_IDS.map((b) => {
          const won = belts.includes(b), at = me.log.flatMap((x, r) => (x.fault === b ? [r + 1] : []));
          return (
            <div key={b} className="flex items-center gap-3 text-sm text-fg-2">
              <BeltPicture won={won} className="h-9 w-[54px]" />
              <span><b className="block text-[15px] text-fg">{BELT_WORDS[b].name}</b>
                {won ? <span className="text-pos tabular-nums">{outcome == null ? "Giữ được" : `+${fmtInt(rules.seeds.belt)} Hạt Mầm`}</span> : !entered ? "Phải vào sân mới tính" : <span className="tabular-nums">Lỡ ở hiệp {at.join(", ")}</span>}
              </span>
            </div>
          );
        })}
      </section>

      <section aria-label="Biểu đồ cả trận" className="game-card overflow-hidden rounded-2xl">
        <NetChart
          bars={bars} rules={rules} cur={last} full label={`Biểu đồ cả trận ${bars.length} nến, đường nối là lúc đang giữ cổ phiếu`} className="h-[230px] sm:h-[270px]"
          draw={(s) => (
            <>
              <rect x={s.x(roundStart(rules, sel)) + s.bar / 2} y={s.top - 24} width={rules.roundBars * s.bar} height={s.height - s.top + 18} rx={6} className="fill-fg" opacity={0.09} />
              {held(s, me, "text-duel-me", -13)}
              {sys && held(s, sys, "text-duel-sys", 13)}
            </>
          )}
        />
      </section>

      <section aria-label="Từng hiệp" className="game-card flex flex-col gap-2.5 rounded-2xl px-2.5 py-3 sm:px-5 sm:py-3.5">
        <div className="grid gap-1.5">
          {rows.map((x) => (
            <div key={x.key} role="group" aria-label={x.name} className="grid grid-cols-[repeat(10,minmax(0,1fr))] items-center gap-[3px] sm:grid-cols-[132px_repeat(10,minmax(0,1fr))] sm:gap-1.5">
              <span className={cx("col-span-full mt-0.5 truncate text-sm font-semibold sm:col-span-1 sm:mt-0 sm:text-[15px]", x.tone)}>{x.name}</span>
              {x.book.log.map((l, r) => (
                <button
                  key={r} type="button" onClick={() => setChosen(r)} aria-pressed={r === sel}
                  aria-label={`Hiệp ${r + 1}: ${PICK_WORDS[l.pick].name}${l.fall ? ", ngã" : ""}`}
                  className={cx(
                    "grid h-11 cursor-pointer place-items-center rounded-lg border-2 p-0 text-xs font-bold text-fg sm:text-sm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-duel-me",
                    l.in ? x.cell : "bg-raised", l.fall ? "border-neg" : "border-transparent", r === sel && "ring-3 ring-fg",
                  )}
                >{PICK_WORDS[l.pick].short}</button>
              ))}
            </div>
          ))}
        </div>
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
          <span>Ô màu: đang giữ cổ phiếu</span><span>Viền đỏ: ngã</span><span>Bấm một hiệp để xem hệ thống nghĩ gì</span>
        </p>
        <div aria-live="polite" className="min-h-[82px] rounded-xl bg-sunken px-4 py-3 text-[15px] leading-snug text-fg-2">
          <p className="m-0 font-bold text-fg">
            Hiệp {sel + 1}. Bạn: {PICK_WORDS[picks[sel] as Pick].name.toLowerCase()}.{system && <> Hệ thống: {PICK_WORDS[system.picks[sel] as Pick].name.toLowerCase()}.</>}
          </p>
          <p className="m-0 mt-1">
            {system && SYSTEM_WORDS[system.why[sel]]}{" "}
            {myFault && <b className="text-neg">Lỡ đai: {BELT_WORDS[myFault].miss}. </b>}
            {sysFall && (sysFall.won ? "Rơi vào lưới khi đã có lãi: lưới giữ lại phần lãi đó." : "Lần này vẫn ngã: quy tắc đúng không có nghĩa lần nào cũng trúng.")}
          </p>
        </div>
      </section>
      {extra && <section className="game-card rounded-2xl p-3 sm:p-4">{extra}</section>}
      <p className="m-0 text-center text-xs text-muted">Giá đã điều chỉnh, đã trừ phí và thuế. Dữ liệu quá khứ, không phải khuyến nghị mua bán.</p>
    </div>
  );
}
