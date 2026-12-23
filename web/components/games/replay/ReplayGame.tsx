"use client";

// Bắt Nhịp Sóng Wyckoff (#103, docs/games.md): sảnh -> 5 con sóng (gọi Đi tiếp, Quay lại hoặc chờ thêm nến, rồi xem tới nến
// chấm) -> tổng kết. Sóng và luật lấy từ `POST /api/games/replay/round`; hết 5 sóng thì gửi 5 lời gọi để server chấm lại.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { getReplayRound } from "@/lib/api";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import {
  DEFAULT_RULES, FAMILY_TEXT, JUDGE, LEAD, MAX_WAIT, ROUNDS, addToBook, callName, explain, isUp, markSeen, pointsOf, readBest, readBook, readSeen,
  saveBest, totalOf, winsOf, type Wave, type WaveCall, type WaveLog, type WaveRules,
} from "@/lib/games/replay";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { ReplayLobby } from "./ReplayLobby";
import { ReplaySummary } from "./ReplaySummary";
import { WaitPicture, WaveShape } from "./art";
import { WaveChart } from "./WaveChart";
import { CARD, PRIMARY, meters } from "./parts";

/** intro: các nến cuối chạy tới nến vượt biên · pick: chờ lời gọi · run: chạy tới nến chấm · result: đã chấm */
type Phase = "lobby" | "intro" | "pick" | "run" | "result" | "summary";

const INTRO = 4, INTRO_MS = 230, RUN_MS = 170, FIRST_MS = 450, CALM_MS = 60;
const TOTAL = LEAD + 1 + JUDGE;
const noSubscribe = () => () => {};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ReplayGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [waves, setWaves] = useState<Wave[]>([]);
  const [rules, setRules] = useState<WaveRules>(DEFAULT_RULES);
  const [demo, setDemo] = useState(false);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [mine, setMine] = useState<WaveCall | null>(null);
  const [log, setLog] = useState<WaveLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [record, setRecord] = useState(false);
  const best = useSyncExternalStore(noSubscribe, readBest, () => null);
  const book = useSyncExternalStore(noSubscribe, readBook, () => "");
  const top = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const playRef = useRef("");

  const wave = waves[index] as Wave | undefined;
  const wait = Math.max(0, shown - LEAD - 1);

  const open = (i: number) => {
    setIndex(i);
    setMine(null);
    setShown(LEAD + 1 - INTRO);
    setPhase("intro");
  };

  const begin = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const r = await getReplayRound(readSeen());
      if (r.waves.length < ROUNDS) throw new Error("thiếu sóng");
      markSeen(r.waves.map((x) => x.id));
      playRef.current = newPlayRef();
      setWaves(r.waves);
      setRules(r.rules);
      setDemo(r.source === "synthetic");
      setLog([]);
      setReceipt(null);
      open(0);
    } catch {
      setError("Chưa tải được sóng. Kiểm tra kết nối rồi thử lại.");
      setPhase("lobby");
    } finally {
      setLoading(false);
    }
  };

  // Nến chạy: đoạn mở đầu dừng ở nến vượt biên, sau lời gọi thì chạy tới nến chấm rồi mới cộng mét
  useEffect(() => {
    if (!wave || (phase !== "intro" && phase !== "run")) return;
    const stop = phase === "intro" ? LEAD + 1 : TOTAL;
    const ms = phase === "intro" && shown === LEAD + 1 - INTRO ? FIRST_MS : phase === "intro" ? INTRO_MS : RUN_MS;
    const id = window.setTimeout(() => {
      if (shown < stop) return setShown(shown + 1);
      if (phase === "intro") return setPhase("pick");
      if (!mine) return;
      setLog((x) => [...x, { wave, mine, points: pointsOf(wave, mine, rules), system: pointsOf(wave, wave.system, rules) }]);
      addToBook(wave.family);
      setPhase("result");
    }, calm() ? CALM_MS : ms);
    return () => window.clearTimeout(id);
  }, [phase, shown, wave, mine, rules]);

  useEffect(() => {
    if (phase === "intro") top.current?.scrollIntoView({ block: "start" });
    if (phase === "result") nextButton.current?.focus({ preventScroll: true });
  }, [phase, index]);

  const act = useCallback((choice: "out" | "in" | "wait") => {
    if (phase !== "pick") return;
    if (choice === "wait") {
      if (wait < MAX_WAIT) setShown(shown + 1);
      return;
    }
    setMine({ w: wait, out: choice === "out" });
    setPhase("run");
  }, [phase, wait, shown]);

  // Layout effect: bộ nghe phím đổi cùng lúc thẻ mở khóa, phím bấm ngay lúc đó không rơi
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const c = ({ 1: "out", 2: "in", 3: "wait" } as const)[e.key as "1" | "2" | "3"];
      if (!c || e.altKey || e.ctrlKey || e.metaKey || e.repeat || (e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return;
      act(c);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  const next = () => {
    if (phase !== "result") return;
    if (index + 1 < waves.length) return open(index + 1);
    const score = totalOf(log, "points"), wins = winsOf(log), before = readBest();
    setRecord(before != null && score > before);
    saveBest(score);
    setReceipt("pending");
    void reportPlay({
      game: "replay", ref: playRef.current, score, won: wins >= 3, seeds: wins * rules.seeds_per_win,
      detail: { rules: rules.version, calls: log.map((x) => ({ id: x.wave.id, w: x.mine.w, out: x.mine.out })) },
    }).then((r) => setReceipt(r ?? "error"));
    setPhase("summary");
    window.scrollTo({ top: 0 });
  };

  if (phase === "lobby" || !wave) return <ReplayLobby best={best} book={book} loading={loading} error={error} onStart={() => void begin()} />;
  if (phase === "summary") {
    return <ReplaySummary log={log} rules={rules} book={book} record={record} loading={loading} receipt={<SeedReceipt receipt={receipt} className="sm:items-start" />} onAgain={() => void begin()} />;
  }

  const done = phase === "result" ? log[log.length - 1] : null;
  const up = isUp(wave.family), shore = up ? "trên bờ" : "dưới bờ";
  const idle = phase === "intro" || phase === "run";
  return (
    <div ref={top} className="flex scroll-mt-[116px] flex-col gap-2 lg:gap-3">
      <h1 className="sr-only">Bắt Nhịp Sóng Wyckoff</h1>
      <div className={cx(CARD, "grid grid-cols-[auto_1fr_auto] items-center gap-2.5 px-3 py-2 lg:grid-cols-[150px_1fr_150px] lg:px-5")}>
        <Runner name="Bạn" value={totalOf(log, "points")} tone="text-ride-me" />
        <ol aria-label={`Con sóng ${index + 1} trên ${waves.length}`} className="m-0 flex list-none justify-center gap-1.5 p-0 lg:gap-2.5">
          {waves.map((x, j) => {
            const l = log[j];
            return (
              <li key={x.id} className={cx("grid h-7 w-full max-w-[38px] place-items-center rounded-lg text-xs font-bold tabular-nums lg:h-[34px] lg:max-w-16 lg:rounded-[10px] lg:text-[15px]",
                l ? (l.points > 0 ? "bg-pos/20 text-pos" : "bg-neg/20 text-neg") : "bg-game-elev-3", !l && (j === index ? "text-fg outline-3 outline-ride-me" : "text-muted"))}>
                {l ? meters(l.points, true).replace("\u00a0m", "") : j + 1}
              </li>
            );
          })}
        </ol>
        <Runner name="Hệ thống" value={totalOf(log, "system")} tone="text-ride-sys" right />
      </div>

      <div className={cx(CARD, "relative overflow-hidden", done && done.points < 0 && "motion-safe:animate-game-shake")}>
        <WaveChart key={wave.id} wave={wave} shown={shown} mine={mine ?? undefined} system={done ? wave.system : undefined} near={done ? rules.near : undefined}
          mood={!done ? "ride" : done.points > 0 ? "hop" : "fall"} />
        {done && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-start pl-3 lg:top-[12%] lg:justify-center lg:pl-0">
            <p role="status" className={cx("m-0 animate-game-pop rounded-2xl border-2 border-current bg-surface px-4 py-0.5 text-[28px] font-bold tabular-nums lg:px-6 lg:text-[44px]", done.points > 0 ? "text-pos" : "text-neg")}>{meters(done.points, true)}</p>
          </div>
        )}
      </div>

      <div className="grid min-h-[140px] lg:min-h-[112px]">
        {done ? (
          <div className={cx(CARD, "grid items-center gap-2.5 px-4 py-3 sm:grid-cols-[1fr_auto] sm:gap-5 lg:grid-cols-[auto_1fr_auto] lg:px-5")}>
            <WaveShape family={wave.family} className="hidden h-16 w-24 lg:block" />
            <div>
              <h2 className="m-0 text-[19px] leading-tight font-bold text-fg lg:text-[21px]">{FAMILY_TEXT[wave.family].shape}: dáng sóng {FAMILY_TEXT[wave.family].name}</h2>
              <p className="m-0 mt-0.5 text-[15px] text-fg-2 lg:text-base">{explain(done, rules)}</p>
            </div>
            <button ref={nextButton} type="button" onClick={next} className={PRIMARY}>{index + 1 < waves.length ? "Sóng tiếp" : "Vào bờ"}</button>
          </div>
        ) : (
          <div role="group" aria-label="Sóng này đi tiếp hay quay lại?" className="grid grid-cols-3 gap-2 lg:gap-3">
            <Choice title={callName(true)} note={`${JUDGE} nến sau vẫn ${shore}`} tone="border-ride-go" chosen={mine?.out === true} disabled={idle} onClick={() => act("out")}
              picture={<WaveShape family={up ? "sos" : "sow"} className={PIC} />} />
            <Choice title={callName(false)} note={`${JUDGE} nến sau về trong vùng`} tone="border-ride-back" chosen={mine?.out === false} disabled={idle} onClick={() => act("in")}
              picture={<WaveShape family={up ? "utad" : "spring"} className={PIC} />} />
            <Choice title={wait >= MAX_WAIT ? "Hết lượt chờ" : "Chờ 1 nến"} note={wait >= MAX_WAIT ? "Phải gọi thôi" : `Đúng còn ${meters(rules.points[wait + 1], true)}`}
              tone="border-line-strong" disabled={idle || wait >= MAX_WAIT} onClick={() => act("wait")} picture={<WaitPicture className={PIC} />} />
          </div>
        )}
      </div>
      <p className="m-0 text-center text-[13px] text-muted">{demo ? "Biểu đồ mô phỏng." : "Biểu đồ quá khứ, giấu mã."} Trò chơi luyện đọc sóng, không phải khuyến nghị mua bán.</p>
    </div>
  );
}

const PIC = "h-[50px] w-[76px] lg:h-16 lg:w-24";

function Runner({ name, value, tone, right = false }: { name: string; value: number; tone: string; right?: boolean }) {
  return (
    <p className={cx("m-0 leading-tight", tone, right && "text-right")}>
      <span className="block text-[13px] font-semibold lg:text-sm">{name}</span>
      <b className="block text-xl whitespace-nowrap tabular-nums lg:text-[26px] lg:leading-[1.15]">{meters(value)}</b>
    </p>
  );
}

function Choice({ title, note, tone, picture, disabled, chosen = false, onClick }: { title: string; note: string; tone: string; picture: React.ReactNode; disabled: boolean; chosen?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={chosen || undefined}
      className={cx("flex min-h-[132px] cursor-pointer flex-col items-center justify-start gap-1 rounded-2xl border-2 bg-surface px-1.5 pt-2.5 pb-3 text-center shadow-[0_6px_18px_var(--color-game-shadow),inset_0_-5px_0_var(--color-game-elev-3)] transition-[transform,opacity] hover:enabled:-translate-y-0.5 active:enabled:translate-y-0.5 disabled:cursor-default lg:min-h-[104px] lg:flex-row lg:gap-4 lg:px-5 lg:py-3 lg:text-left",
        tone, chosen ? "ring-3 ring-ride-me" : "disabled:opacity-50")}>
      {picture}
      <span>
        <b className="block text-base leading-tight font-bold text-fg lg:text-xl">{title}</b>
        <span className="mt-0.5 block text-[13px] leading-tight text-fg-2 tabular-nums lg:text-[15px]">{note}</span>
      </span>
    </button>
  );
}
