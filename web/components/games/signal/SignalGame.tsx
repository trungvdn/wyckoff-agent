"use client";

// Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên? (#103): sảnh -> 5 chặng (đọc tin, cắm tối đa 3 cờ đoán thuyền ngành nổi hay chìm, thả sóng
// từng tin một) -> tổng kết. Luật ở lib/games/macroSignalCases.ts. Chạy hết ở trình duyệt; Hạt Mầm gửi lên ví chung khi xong
// (`reportPlay`, tối đa 45 mỗi ván). docs/games.md#tín-hiệu-vĩ-mô.
import { Flag, Heart, Sprout } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import { CAPTAIN, RULES, gained, livesLeft, markSeen, rankOf, readBest, readSeen, saveBest, seedsOf, type StageLog } from "@/lib/games/macroSignal";
import { FLAGS, FLEET, LIVES, STAGES, makeVoyage, moveOf, scoreFlags, type Flags, type Stage } from "@/lib/games/macroSignalCases";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { BoatCell } from "./BoatCell";
import { NewsStrip } from "./NewsStrip";
import { SeaRow } from "./SeaRow";
import { SignalLobby } from "./SignalLobby";
import { SignalSummary } from "./SignalSummary";
import { StageResult } from "./StageResult";
import { FactorKey } from "./icons";

/** pick: đang cắm cờ · waves: sóng đang chạy · result: đã chấm */
type Phase = "lobby" | "pick" | "waves" | "result" | "summary";

const WAVE_MS = 1350, NOISE_MS = 900, START_MS = 350;
const noSubscribe = () => () => {};
const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const WIDE = "(min-width: 1024px)";
const onWide = (fn: () => void) => {
  const q = window.matchMedia(WIDE);
  q.addEventListener("change", fn);
  return () => q.removeEventListener("change", fn);
};

export function SignalGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [voyage, setVoyage] = useState<Stage[]>([]);
  const [index, setIndex] = useState(0);
  const [flags, setFlags] = useState<Flags>({});
  const [shown, setShown] = useState(0);
  const [active, setActive] = useState(-1);
  const [log, setLog] = useState<StageLog[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const wide = useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => true);
  const best = saved?.best ?? stored;
  const board = useRef<HTMLDivElement>(null);
  const sea = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const timers = useRef<number[]>([]);
  const playRef = useRef("");
  // Chặng đã thả sóng, đã rời: bấm đúp không chạy hai lần
  const launched = useRef(-1);
  const left = useRef(-1);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  // Chặng mới: về đầu bàn chơi. Điện thoại: sóng chạy thì đưa biển vào giữa màn hình, chấm xong thì cuộn tới kết quả
  useEffect(() => {
    if (phase !== "pick" && phase !== "waves" && phase !== "result") return;
    const behavior = calmMotion() ? "auto" : "smooth";
    if (window.matchMedia(WIDE).matches) {
      if (phase === "pick") window.scrollTo({ top: 0, behavior });
    } else if (phase === "pick") board.current?.scrollIntoView({ block: "start", behavior });
    else if (phase === "waves") sea.current?.scrollIntoView({ block: "center", behavior });
    else panel.current?.scrollIntoView({ block: "end", behavior });
  }, [phase, index]);

  const stage = voyage[index];
  // Độ cao của thuyền theo các tin đã thả sóng
  const levels = useMemo(() => (stage ? stage.boats.map((b) => stage.news.slice(0, shown).reduce((n, x) => n + moveOf(b, x.push), 0)) : []), [stage, shown]);

  const openStage = (i: number) => {
    setIndex(i);
    setFlags({});
    setShown(0);
    setActive(-1);
    setPhase("pick");
  };

  const begin = () => {
    clearTimers();
    const v = makeVoyage(readSeen());
    markSeen(v);
    playRef.current = newPlayRef();
    launched.current = -1;
    left.current = -1;
    setVoyage(v);
    setLog([]);
    setReceipt(null);
    setSaved(null);
    openStage(0);
  };

  const toggle = (i: number, dir: 1 | -1) => {
    if (phase !== "pick") return;
    const rest = { ...flags };
    delete rest[i];
    if (flags[i] === dir) setFlags(rest);
    else if (flags[i] || Object.keys(flags).length < FLAGS) setFlags({ ...rest, [i]: dir });
  };

  const release = () => {
    if (phase !== "pick" || launched.current === index || !Object.keys(flags).length) return;
    launched.current = index;
    setPhase("waves");
    const pace = calmMotion() ? 0.4 : 1;
    let at = START_MS * pace;
    stage.news.forEach((n, i) => {
      timers.current.push(window.setTimeout(() => { setActive(i); setShown(i + 1); }, at));
      at += (n.push ? WAVE_MS : NOISE_MS) * pace;
    });
    timers.current.push(window.setTimeout(() => {
      setActive(-1);
      setLog([...log, { stage, flags, ...scoreFlags(stage, flags) }]);
      setPhase("result");
    }, at));
  };

  const next = () => {
    if (phase !== "result" || left.current === index) return;
    left.current = index;
    if (index + 1 < STAGES.length && livesLeft(log) > 0) return openStage(index + 1);
    const seeds = seedsOf(log);
    const before = readBest();
    setSaved({ best: saveBest(seeds), newRecord: seeds > before });
    setReceipt("pending");
    void reportPlay({ game: "signal", ref: playRef.current, score: seeds, won: rankOf(log) === CAPTAIN, seeds, detail: { rules: RULES, stages: log.length, lives: livesLeft(log) } })
      .then((r) => setReceipt(r ?? "error"));
    setPhase("summary");
    window.scrollTo({ top: 0 });
  };

  if (phase === "lobby" || !stage) return <SignalLobby best={best} onStart={begin} />;
  if (phase === "summary") return <SignalSummary log={log} best={best} newRecord={saved?.newRecord ?? false} receipt={<SeedReceipt receipt={receipt} />} onAgain={begin} />;

  const pick = phase === "pick";
  const used = Object.keys(flags).length;
  const lives = livesLeft(log);
  const done = phase === "result" ? log[log.length - 1] : null;
  const last = index + 1 >= STAGES.length || lives === 0;
  const perRow = wide ? FLEET : FLEET / 2;
  const rule = <><b className="text-verdict-cheap">Thu</b> thứ đang đắt lên thì thuyền nổi, <b className="text-verdict-rich">trả</b> thứ đang đắt lên thì thuyền chìm.</>;
  const button = "h-[54px] cursor-pointer rounded-xl bg-game-signal px-6 text-[17px] font-bold text-on-signal shadow-[inset_0_-4px_0_var(--color-game-shadow)] transition-[transform,opacity] active:enabled:translate-y-0.5 disabled:cursor-default disabled:opacity-50 lg:w-[220px]";

  return (
    <div ref={board} className="mx-auto flex w-full max-w-[1240px] scroll-mt-2 flex-col gap-2 lg:gap-3">
      <section aria-label="Tiến độ" className="game-card flex items-center justify-between gap-x-3 rounded-2xl px-3.5 py-2 sm:gap-x-5 sm:px-5">
        <h1 className="m-0 flex-1 text-[17px] leading-tight font-bold text-fg max-sm:sr-only">Tín Hiệu Vĩ Mô</h1>
        <ol aria-label="Năm chặng" className="m-0 flex list-none gap-1.5 p-0">
          {STAGES.map((_, i) => {
            const l = log[i];
            return (
              <li key={i} aria-current={i === index ? "step" : undefined} aria-label={`Chặng ${i + 1}: ${l ? (l.lost ? `mất ${l.lost} mạng` : "đúng hết") : i === index ? "đang chơi" : "chưa tới"}`}
                className={cx("grid size-6 place-items-center rounded-full border-2 sm:size-7 font-mono text-[13px] font-semibold tabular-nums",
                  l ? cx("border-transparent text-on-verdict", l.lost ? "bg-verdict-rich" : "bg-verdict-cheap") : i === index ? "border-game-signal text-fg" : "border-line-strong text-muted")}>{i + 1}</li>
            );
          })}
        </ol>
        <p role="img" aria-label={`Còn ${lives} trên ${LIVES} mạng`} className="m-0 flex gap-0.5">
          {Array.from({ length: LIVES }, (_, i) => <Heart key={i} className={cx("size-[22px]", i < lives ? "fill-current text-verdict-rich" : "text-line-strong")} aria-hidden />)}
        </p>
        <p className="m-0 flex min-w-14 items-center justify-end gap-1.5 text-xl font-bold text-pos tabular-nums" aria-label={`${gained(log)} Hạt Mầm`}><Sprout className="size-[22px]" aria-hidden />{fmtInt(gained(log))}</p>
      </section>

      <NewsStrip news={stage.news} shown={shown} active={active} />

      <section ref={sea} aria-label="Sáu con thuyền" className="game-card-hi overflow-hidden rounded-2xl">
        {Array.from({ length: FLEET / perRow }, (_, r) => {
          const from = r * perRow;
          const boats = stage.boats.slice(from, from + perRow);
          return (
            <div key={`${index}-${perRow}-${r}`}>
              <SeaRow boats={boats} levels={levels.slice(from, from + perRow)} flags={boats.map((_, i) => flags[from + i])} className="h-32 lg:h-48" />
              <div className="grid grid-cols-3 divide-x divide-line lg:grid-cols-6">
                {boats.map((b, k) => {
                  const i = from + k;
                  const flag = flags[i];
                  return <BoatCell key={b.id} boat={b} flag={flag} hit={active >= 0 ? stage.news[active].push : null} right={done && flag ? moveOf(b, stage.push) * flag > 0 : null}
                    canFlag={pick && (!!flag || used < FLAGS)} onFlag={(dir) => toggle(i, dir)} />;
                })}
              </div>
            </div>
          );
        })}
      </section>

      {!done && <div className="flex flex-col items-center gap-1 px-1 text-center text-sm text-fg-2 lg:hidden"><p className="m-0">{rule}</p><FactorKey className="justify-center" /></div>}

      <section ref={panel} aria-label="Bàn điều khiển" className={cx("game-card z-10 flex rounded-2xl lg:min-h-[156px] lg:items-center lg:gap-5 lg:px-5 lg:py-3",
        done ? "scroll-mb-3 flex-col gap-3 p-3.5 lg:flex-row" : "items-center gap-3 py-2 pr-support pl-3 max-lg:sticky max-lg:bottom-3")}>
        {done ? <StageResult log={done} sunk={lives === 0} /> : (
          <div className="flex flex-1 flex-col gap-1.5 text-base text-fg-2 max-lg:hidden">
            <p className="m-0">{rule}</p><FactorKey /><p className="m-0">Đoán sai là mất một mạng. Không chắc thì cắm ít cờ thôi.</p>
          </div>
        )}
        <div className={cx("flex items-center gap-3 lg:flex-col lg:gap-2", done ? "max-lg:pr-support" : "flex-1 lg:flex-none")}>
          {!done && (
            <p role="img" aria-label={`Còn ${FLAGS - used} trên ${FLAGS} cờ`} className="m-0 flex gap-1">
              {Array.from({ length: FLAGS }, (_, i) => <Flag key={i} className={cx("size-6", i < FLAGS - used ? "fill-current text-game-signal" : "text-line-strong")} aria-hidden />)}
            </p>
          )}
          {done
            ? <button key="next" type="button" autoFocus onClick={next} className={cx(button, "max-lg:w-full")}>{last ? "Xem tổng kết" : "Chặng sau"}</button>
            : <button key="go" type="button" disabled={!pick || !used} onClick={release} className={cx(button, "max-lg:flex-1")}>Thả sóng</button>}
        </div>
      </section>
      <p className="m-0 text-center text-xs text-muted">Mô phỏng để học, không phải dự báo hay khuyến nghị mua bán.</p>
    </div>
  );
}
