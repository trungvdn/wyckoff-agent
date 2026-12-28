"use client";

// Thống Đốc Ngân Hàng (#103): sảnh chọn kịch bản -> 6 quý (tin tới, gạt lãi suất, mua bán đô la dự trữ, trấn an, chốt) -> tổng
// kết. Luật ở lib/games/governorEvents.ts. Chạy hết ở trình duyệt; Hạt Mầm gửi lên ví chung khi xong (`reportPlay`, tối đa 50).
// Chơi lại ngay kịch bản lịch sử vừa chơi (đã biết tin) không cộng Hạt Mầm. docs/games.md#thống-đốc-ngân-hàng.
import { CircleDollarSign, Megaphone, Sprout } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import { PEOPLE, calmQuarters, isChampion, makeRun, markSeen, readBest, saveBest, seedsOf, type QuarterLog, type Run } from "@/lib/games/governor";
import {
  MAX_RESERVE, NO_PLAN, QUARTERS, START_CALM, advise, allCalm, angryOne, applyPlan, canPlan, hit, soak, startState, type Levels, type Mode, type Plan, type State,
} from "@/lib/games/governorEvents";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { AdviceCard } from "./AdviceCard";
import { CityView } from "./CityView";
import { GovernorLobby } from "./GovernorLobby";
import { GovernorSummary } from "./GovernorSummary";
import { NewsCard, ResultCard } from "./NewsCard";
import { PeopleRow } from "./PeopleRow";
import { RateLever } from "./RateLever";

/** news: tin đang tới · act: đang quyết định · result: đã chốt quý */
type Phase = "lobby" | "news" | "act" | "result" | "summary";

const GUARD_MS = 450;
const noSubscribe = () => () => {};
const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function GovernorGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [mode, setMode] = useState<Mode>("random");
  const [run, setRun] = useState<Run | null>(null);
  const [index, setIndex] = useState(0);
  const [state, setState] = useState<State>(() => startState(0));
  const [plan, setPlan] = useState<Plan>(NO_PLAN);
  const [picking, setPicking] = useState(false);
  const [jolt, setJolt] = useState<Levels | null>(null);
  const [note, setNote] = useState("");
  const [log, setLog] = useState<QuarterLog[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const best = saved?.best ?? stored;
  const board = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const play = useRef({ id: "", practice: false });
  // Quý đã chốt, quý đã rời: bấm đúp không ghi hai lần. Nút đi tiếp nằm đúng chỗ nút chốt nên bỏ qua cú bấm quá sớm
  const closed = useRef(-1);
  const closedAt = useRef(0);
  const left = useRef(-1);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  // Có tin mới hoặc có kết quả: đưa bàn chơi về đầu. Điện thoại bỏ qua thanh trên cùng của app
  const showing = phase === "news" || phase === "result" ? `${phase}${index}` : "";
  useEffect(() => {
    if (!showing) return;
    const behavior = calmMotion() ? "auto" : "smooth";
    if (window.innerWidth < 1024) board.current?.scrollIntoView({ block: "start", behavior });
    else window.scrollTo({ top: 0, behavior });
  }, [showing]);

  const openQuarter = (r: Run, i: number, from: State) => {
    clearTimers();
    const settled = soak(from);
    const shock = r.events[i].shock;
    const pace = calmMotion() ? 0 : 1;
    setIndex(i);
    setPlan(NO_PLAN);
    setPicking(false);
    setJolt(null);
    setState(settled);
    setNote(from.pending ? "Lãi suất quý trước ngấm rồi" : "Tin mới tới");
    setPhase("news");
    const wait = (from.pending ? 1000 : 350) * pace;
    timers.current.push(
      window.setTimeout(() => { setState(hit(settled, shock)); setJolt(shock); setNote("Tin mới tới"); }, wait),
      window.setTimeout(() => { setJolt(null); setNote(""); setPhase("act"); }, wait + 650 * pace),
    );
  };

  const begin = (m: Mode) => {
    // Vừa chơi kịch bản lịch sử này (đã biết tin và lời giải): chơi lại không cộng Hạt Mầm
    const practice = m !== "random" && m === run?.mode;
    const r = makeRun(m);
    if (m === "random") markSeen(r.events.map((e) => e.id));
    play.current = { id: newPlayRef(), practice };
    closed.current = -1;
    left.current = -1;
    setRun(r);
    setLog([]);
    setReceipt(null);
    setSaved(null);
    openQuarter(r, 0, startState(r.rate));
  };

  /** Đổi quyết định; gạt cần làm giá đô la về giữa thì bỏ trấn an chú tàu hàng */
  const change = (p: Plan) => {
    if (phase !== "act") return;
    if (canPlan(state, p)) setPlan(p);
    else if (p.calm >= 0 && canPlan(state, { ...p, calm: -1 })) setPlan({ ...p, calm: -1 });
  };

  const close = () => {
    if (!run || phase !== "act" || closed.current === index) return;
    closed.current = index;
    closedAt.current = Date.now();
    const after = applyPlan(state, plan);
    setLog([...log, { start: state, levels: after.levels, plan, advice: advise(state, run.events.slice(index).map((e) => e.shock), plan) }]);
    setPicking(false);
    setPhase("result");
  };

  const next = () => {
    if (!run || phase !== "result" || left.current === index || Date.now() - closedAt.current < GUARD_MS) return;
    left.current = index;
    const after = applyPlan(state, plan);
    if (index + 1 < QUARTERS && angryOne(after.levels) < 0) return openQuarter(run, index + 1, after);
    const { id, practice } = play.current;
    const seeds = practice ? 0 : seedsOf(log);
    const before = readBest();
    setSaved({ best: practice ? before : saveBest(seeds), newRecord: !practice && seeds > before });
    setReceipt("pending");
    void reportPlay({ game: "governor", ref: id, score: seeds, won: isChampion(log), seeds, detail: { mode: run.mode, safe: calmQuarters(log), quarters: log.length, practice } })
      .then((r) => setReceipt(r == null ? "error" : practice ? "practice" : r));
    setPhase("summary");
    window.scrollTo({ top: 0 });
  };

  if (phase === "lobby" || !run) return <GovernorLobby mode={mode} onMode={setMode} best={best} onStart={() => begin(mode)} />;
  if (phase === "summary") {
    return <GovernorSummary run={run} log={log} best={best} newRecord={saved?.newRecord ?? false} receipt={<SeedReceipt receipt={receipt} />}
      onAgain={() => begin(run.mode)} onLobby={() => { setPhase("lobby"); window.scrollTo({ top: 0 }); }} />;
  }

  const act = phase === "act";
  const shown = applyPlan(state, plan);
  const ending = index + 1 >= QUARTERS || angryOne(shown.levels) >= 0;
  // Trấn an: tính theo mức sau khi gạt cần, bán đô la
  const canPick = (i: number) => canPlan(state, { ...plan, calm: i });
  const hint = note || (!act ? "" : picking ? "Chạm người bạn muốn trấn an" : plan.notch ? "Đô la đổi ngay. Vạch đứt: sẽ ngấm vào quý sau" : index + 1 >= QUARTERS ? "Quý cuối: chỉ còn lo cho hôm nay" : "Gạt cần để lo trước cho quý sau");
  const tool = "min-h-11 w-full cursor-pointer rounded-lg border text-[15px] font-semibold text-fg transition-colors disabled:cursor-default disabled:opacity-40";
  const toolOn = (on: boolean) => (on ? "border-medal-gold bg-medal-gold/20" : "border-line-strong bg-game-elev-3 hover:enabled:border-medal-gold");

  return (
    <div ref={board} className="mx-auto flex w-full max-w-[1240px] scroll-mt-2 flex-col gap-3">
      <section aria-label="Tiến độ" className="game-card flex items-center gap-x-6 rounded-2xl px-3.5 py-2 sm:px-5">
        <h1 className="m-0 flex-1 text-[17px] leading-tight font-bold text-fg max-sm:sr-only">Thống Đốc Ngân Hàng</h1>
        <ol aria-label="Sáu quý" className="m-0 flex list-none gap-1.5 p-0">
          {run.events.map((e, i) => {
            const q = log[i];
            return (
              <li key={e.id} aria-current={i === index ? "step" : undefined} aria-label={`Quý ${i + 1}: ${q ? (allCalm(q.levels) ? "cả ba cùng yên" : "có người khổ") : i === index ? "đang điều hành" : "chưa tới"}`}
                className={cx("grid size-[30px] place-items-center rounded-full border-2 font-mono text-[13px] font-semibold tabular-nums",
                  q ? cx("border-transparent text-on-verdict", allCalm(q.levels) ? "bg-verdict-cheap" : "bg-verdict-rich") : i === index ? "border-game-governor text-fg ring-4 ring-game-governor/25" : "border-line-strong text-muted")}>{i + 1}</li>
            );
          })}
        </ol>
        <p className="m-0 ml-auto flex items-center gap-1.5 text-xl font-bold text-pos tabular-nums sm:ml-0" aria-label={`${seedsOf(log)} Hạt Mầm`}><Sprout className="size-[22px]" aria-hidden />{fmtInt(seedsOf(log))}</p>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="lg:col-start-2">
          {phase === "result" ? <ResultCard log={log[log.length - 1]} event={run.events[index]} /> : <NewsCard key={index} event={run.events[index]} next={run.events[index + 1]} />}
        </div>
        <section aria-label="Người dân" className="game-card-hi flex flex-col overflow-hidden rounded-2xl lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <CityView levels={shown.levels} className="h-[78px] lg:h-[158px]" />
          <PeopleRow levels={shown.levels} notch={act ? plan.notch : 0} jolt={jolt} picking={act && picking} canPick={canPick}
            onPick={(i) => { change({ ...plan, calm: i }); setPicking(false); }} />
        </section>
        <section aria-label="Bàn thống đốc" className="game-card flex min-h-[434px] flex-col justify-between gap-2.5 rounded-2xl px-3.5 py-3 sm:px-5 lg:col-start-2">
          {phase === "result" ? <AdviceCard log={log[log.length - 1]} next={run.events[index + 1]?.shock} className="flex-1 motion-safe:animate-game-pop" /> : (
            <>
              <RateLever rate={state.rate} notch={plan.notch} locked={!act} onChange={(notch) => change({ ...plan, notch })} />
              <div className="grid grid-cols-2 gap-2.5">
                <div role="group" aria-label={`Đô la dự trữ, còn ${shown.reserve} trên ${MAX_RESERVE}`} className="flex flex-col items-center gap-1.5 rounded-xl bg-sunken p-2.5">
                  <span className="text-sm font-semibold text-fg">Đô la dự trữ</span>
                  <Pips icon={CircleDollarSign} on={shown.reserve} of={MAX_RESERVE} />
                  <span className="grid w-full grid-cols-2 gap-1.5">
                    {([[-1, "Bán"], [1, "Mua"]] as const).map(([d, label]) => (
                      <button key={d} type="button" aria-pressed={plan.dollar === d} disabled={!act || !canPlan(state, { ...plan, dollar: d, calm: -1 })}
                        onClick={() => change({ ...plan, dollar: plan.dollar === d ? 0 : d })} className={cx(tool, toolOn(plan.dollar === d))}>{label}</button>
                    ))}
                  </span>
                </div>
                <div role="group" aria-label={`Trấn an, còn ${shown.calm} trên ${START_CALM} lần`} className="flex flex-col items-center gap-1.5 rounded-xl bg-sunken p-2.5">
                  <span className="text-sm font-semibold text-fg">Trấn an</span>
                  <Pips icon={Megaphone} on={shown.calm} of={START_CALM} />
                  <button type="button" aria-pressed={picking || plan.calm >= 0} disabled={!act || !state.calm || !(plan.calm >= 0 || [0, 1, 2].some(canPick))}
                    onClick={() => { if (plan.calm >= 0) { change({ ...plan, calm: -1 }); setPicking(false); } else setPicking(!picking); }} className={cx(tool, toolOn(picking || plan.calm >= 0))}>
                    {plan.calm >= 0 ? PEOPLE[plan.calm].name : "Chọn người"}
                  </button>
                </div>
              </div>
              <p aria-live="polite" className="m-0 min-h-[21px] text-center text-sm text-muted">{hint}</p>
            </>
          )}
          {/* Có kết quả thì nút đi tiếp dính đáy trên điện thoại; pr-support chừa chỗ cho nút Hỗ trợ nổi (SupportWidget) */}
          <div className={cx(phase === "result" && "max-lg:sticky max-lg:bottom-3 max-lg:z-10 max-lg:pr-support")}>
            <button key={phase === "result" ? "next" : "close"} type="button" autoFocus={phase === "result"} disabled={phase === "news"} onClick={phase === "result" ? next : close}
              className="h-[54px] w-full cursor-pointer rounded-xl bg-game-governor text-[17px] font-bold text-on-governor shadow-[inset_0_-4px_0_var(--color-game-shadow)] transition-[transform,opacity] active:enabled:translate-y-0.5 disabled:cursor-default disabled:opacity-50">
              {phase !== "result" ? `Chốt quý ${index + 1}` : ending ? "Xem tổng kết" : `Sang quý ${index + 2}`}
            </button>
          </div>
        </section>
      </div>
      <p className="m-0 text-center text-xs text-muted">Mô phỏng để học, không phải dự báo hay khuyến nghị mua bán.</p>
    </div>
  );
}

function Pips({ icon: Icon, on, of }: { icon: typeof Sprout; on: number; of: number }) {
  return <span aria-hidden className="flex gap-0.5">{Array.from({ length: of }, (_, i) => <Icon key={i} className={cx("size-6 transition-colors", i < on ? "text-medal-gold" : "text-line-strong")} />)}</span>;
}
