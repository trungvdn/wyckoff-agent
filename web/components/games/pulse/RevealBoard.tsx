"use client";

// Trời sáng ở Dự Đoán Phiên Mai (#103): bướm bay qua vài ô rồi đậu xuống ô trúng của từng luống, hoa nở, sau đó hiện phần hái được
// và lời giải của hệ thống. Dùng cho phiếu thật đã chấm, vườn tập và bản giả lập của máy phát triển.
import { useEffect, useRef, useState } from "react";
import { fmtInt } from "@/lib/format";
import { harvestOf, harvestTitle, type PulseBed, type PulseRound } from "@/lib/games/pulse";
import { GardenBed } from "./GardenBed";
import { PRIMARY } from "./styles";

const TOUR = [0, 2, 4, 3, 1];
const HOP_MS = 500, LAND_MS = 650, REST_MS = 850;
const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = () => !window.matchMedia("(min-width: 1024px)").matches;

export function RevealBoard({ beds, yields, round, next, onNext, onSettled }: {
  beds: PulseBed[];
  yields: number[];
  /** Phiên đã có `win` */
  round: PulseRound;
  next: string;
  onNext: () => void;
  /** Gọi một lần khi hai luống đã nở */
  onSettled?: () => void;
}) {
  const win = round.win!;
  // bed: số luống đã nở · zone: ô bướm đang ở của luống kế tiếp
  const [at, setAt] = useState({ bed: 0, zone: -1 });
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const panel = useRef<HTMLElement>(null);
  const settled = useRef(onSettled);
  useEffect(() => { settled.current = onSettled; }, [onSettled]);

  useEffect(() => {
    const calm = calmMotion();
    const timers: number[] = [];
    let t = 0;
    const plan = (ms: number, fn: () => void) => { t += calm ? 60 : ms; timers.push(window.setTimeout(fn, t)); };
    win.forEach((goal, bed) => {
      plan(bed ? 50 : 100, () => { if (narrow()) boxes.current[bed]?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" }); });
      TOUR.filter((z) => z !== goal).slice(0, 3).forEach((zone) => plan(HOP_MS, () => setAt({ bed, zone })));
      plan(HOP_MS, () => setAt({ bed, zone: goal }));
      plan(LAND_MS, () => setAt({ bed: bed + 1, zone: -1 }));
      t += calm ? 0 : REST_MS;
    });
    timers.push(window.setTimeout(() => {
      settled.current?.();
      if (narrow()) panel.current?.scrollIntoView({ block: "end", behavior: calm ? "auto" : "smooth" });
    }, t));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [win]);

  const done = at.bed >= win.length;
  const mine = harvestOf(round.plots, win, yields);
  const machine = round.machine;
  const theirs = machine ? harvestOf(machine.plots, win, yields) : null;
  return (
    <>
      <div className="grid gap-2 lg:grid-cols-2 lg:gap-3">
        {beds.map((b, i) => {
          const open = at.bed > i;
          return (
            <div key={b.id} ref={(el) => { boxes.current[i] = el; }} className="grid min-w-0">
              <GardenBed bed={b} index={i as 0 | 1} yields={yields} strip={round.strip}
                state={{ plots: round.plots[i], win: open ? win[i] : null, pct: round.pct?.[i], machine: open ? machine?.plots[i] : null, fly: open ? null : at.bed === i ? at.zone : -1 }} />
            </div>
          );
        })}
      </div>
      <section ref={panel} aria-live="polite" className="game-card flex scroll-mb-3 flex-col gap-3 rounded-2xl p-3.5 lg:min-h-[172px] lg:flex-row lg:items-center lg:gap-5 lg:px-5">
        {done ? (
          <div className="flex flex-1 flex-col gap-1 text-[15px] leading-snug text-fg-2">
            <h2 className="m-0 text-[22px] leading-tight font-bold text-fg">{harvestTitle(mine)} <span className="text-pos tabular-nums">+{fmtInt(mine)}</span></h2>
            {machine && theirs != null && (
              <>
                <p className="m-0">Hệ thống (máy) gieo theo 150 phiên cũ giống nhất, được <b className="text-fg tabular-nums">+{fmtInt(theirs)}</b>{mine > theirs ? ", kém bạn" : mine < theirs ? ", hơn bạn" : ", ngang bạn"}.</p>
                <p className="m-0 tabular-nums"><b className="text-fg">Chỉ số:</b> Cứ 100 phiên rung như dạo này thì hôm sau {machine.chances[0][2]} phiên quanh đây, {machine.chances[0][0] + machine.chances[0][4]} phiên đi mạnh.</p>
                <p className="m-0 tabular-nums"><b className="text-fg">Chợ:</b> Cứ 100 phiên đông như hôm đó thì hôm sau {machine.chances[1][0] + machine.chances[1][1]} phiên vắng bớt, {machine.chances[1][3] + machine.chances[1][4]} phiên đông lên.</p>
              </>
            )}
          </div>
        ) : (
          <div className="flex-1 text-[15px] text-fg-2">
            <h2 className="m-0 text-[22px] leading-tight font-bold text-fg">Trời sáng rồi…</h2>
            <p className="m-0 mt-1">Bướm đang tìm ô để đậu.</p>
          </div>
        )}
        {done && <div className="flex max-lg:pr-support"><button type="button" autoFocus onClick={onNext} className={`${PRIMARY} max-lg:w-full`}>{next}</button></div>}
      </section>
    </>
  );
}
