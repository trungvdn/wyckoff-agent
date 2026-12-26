"use client";

// Thám tử Composite Man (#103): mở đầu -> 5 vụ, mỗi vụ lần theo SC, AR, ST, Spring trong 45 giây -> tổng kết. Nến chạy dần tới lúc
// dấu đủ xác nhận rồi mới hỏi nên không lộ phần sau. Luật và bộ sinh biểu đồ ở lib/games/compositeCases.ts. Chạy hết ở trình duyệt;
// Hạt Mầm gửi lên ví chung khi xong (`reportPlay`, tối đa 50 mỗi ván). docs/games.md#thám-tử-composite-man.
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import { ASK, HINTS, OUT_HINT, RULES, readBest, saveBest } from "@/lib/games/composite";
import { MAX_SEEDS, STEPS, hitsOf, isHit, makeCase, pickRun, rankOf, seedsOf, type Case } from "@/lib/games/compositeCases";
import type { Receipt } from "../arcade/SeedReceipt";
import { Footprint } from "./art";
import { CaseChart } from "./CaseChart";
import { CaseClock } from "./CaseClock";
import { CaseVerdict } from "./CaseVerdict";
import { CompositeLobby } from "./CompositeLobby";
import { CompositeSummary } from "./CompositeSummary";
import { SuspectCards } from "./SuspectCards";

const ROLL_MS = 95;
const LAST = STEPS.length - 1;
const noSubscribe = () => () => {};
const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** roll: nến đang chạy · ask: đang hỏi, đồng hồ chạy · tell: đang đọc lời giải */
type Phase = "lobby" | "roll" | "ask" | "tell" | "summary";
type State = { phase: Phase; run: Case[]; index: number; step: number; shown: number; /** Lựa chọn từng vụ, từng bước; -1 là hết giờ */ picks: number[][]; out: boolean };
/** `calm`: máy đặt giảm chuyển động, nến hiện ngay một lần */
type Action = { type: "begin"; run: Case[]; calm: boolean } | { type: "bar" } | { type: "pick"; choice: number } | { type: "out" } | { type: "next"; calm: boolean };

const START: State = { phase: "lobby", run: [], index: 0, step: 0, shown: 0, picks: [], out: false };

function openStep(s: State, index: number, step: number, shown: number, calm: boolean): State {
  const all = s.run[index].steps[step].stop + 1;
  return { ...s, index, step, out: false, shown: calm ? all : shown, phase: calm ? "ask" : "roll" };
}
/** Vụ mới bắt đầu với vài nến của đà giảm, khoảng mười nến trước câu hỏi đầu */
const openCase = (s: State, index: number, calm: boolean) =>
  openStep({ ...s, picks: [...s.picks, []] }, index, 0, Math.max(4, s.run[index].steps[0].stop - 9), calm);

function reduce(s: State, a: Action): State {
  if (a.type === "begin") return openCase({ ...START, run: a.run }, 0, a.calm);
  const k = s.run[s.index];
  if (!k) return s;
  const answer = (row: number[]) => s.picks.map((p, i) => (i === s.index ? row : p));
  switch (a.type) {
    case "bar": {
      if (s.phase !== "roll") return s;
      const shown = s.shown + 1;
      return { ...s, shown, phase: shown > k.steps[s.step].stop ? "ask" : "roll" };
    }
    case "pick":
      return s.phase === "ask" ? { ...s, phase: "tell", picks: answer([...s.picks[s.index], a.choice]) } : s;
    case "out": {
      if (s.phase !== "ask") return s;
      const row = STEPS.map((_, i) => s.picks[s.index][i] ?? -1);
      return { ...s, phase: "tell", out: true, step: LAST, shown: k.steps[LAST].stop + 1, picks: answer(row) };
    }
    case "next":
      if (s.phase !== "tell") return s;
      if (!s.out && s.step < LAST) return openStep(s, s.index, s.step + 1, s.shown, a.calm);
      return s.index + 1 < s.run.length ? openCase(s, s.index + 1, a.calm) : { ...s, phase: "summary" };
  }
}

export function CompositeGame() {
  const [s, dispatch] = useReducer(reduce, START);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const board = useRef<HTMLElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  /** Mã ván đang chơi; rỗng khi đã gửi, để bấm đúp không gửi hai lần */
  const playRef = useRef("");
  const { phase, run, index, step, shown, picks, out } = s;

  const begin = () => {
    playRef.current = newPlayRef();
    setReceipt(null);
    setSaved(null);
    dispatch({ type: "begin", run: pickRun().map((x) => makeCase(x.id, x.seed)), calm: calmMotion() });
  };
  const pick = useCallback((choice: number) => dispatch({ type: "pick", choice }), []);
  const timeOut = useCallback(() => dispatch({ type: "out" }), []);

  const seeds = run.reduce((n, k, i) => n + seedsOf(k, picks[i] ?? []), 0);
  const last = index + 1 >= run.length;

  const next = () => {
    if (phase === "tell" && last && (out || step === LAST) && playRef.current) {
      const hits = run.map((k, i) => hitsOf(k, picks[i])), total = hits.reduce((n, h) => n + h, 0), before = readBest();
      setSaved({ best: saveBest(seeds), newRecord: seeds > before });
      setReceipt("pending");
      void reportPlay({ game: "composite", ref: playRef.current, score: seeds, won: rankOf(total).won, seeds, detail: { rules: RULES, hits: total, cases: run.map((k, i) => ({ id: k.id, seed: k.seed, hits: hits[i] })) } })
        .then((r) => setReceipt(r ?? "error"));
      playRef.current = "";
      window.scrollTo(0, 0);
    }
    dispatch({ type: "next", calm: calmMotion() });
  };

  useEffect(() => {
    if (phase !== "roll") return;
    const id = window.setTimeout(() => dispatch({ type: "bar" }), ROLL_MS);
    return () => window.clearTimeout(id);
  }, [phase, shown]);

  // Vào ván: đưa bàn chơi lên đầu màn hình. Hỏi thì con trỏ đọc ở câu hỏi, có lời giải thì ở nút đi tiếp (Enter là qua bước).
  // Màn hình thấp (thanh địa chỉ điện thoại còn hiện): kéo vừa đủ để thấy nút, sang bước mới thì trả bàn chơi về đầu
  const playing = phase === "roll" || phase === "ask" || phase === "tell";
  useEffect(() => {
    if (playing) board.current?.scrollIntoView({ block: "start" });
  }, [playing]);
  useEffect(() => {
    if (phase === "ask") question.current?.focus({ preventScroll: true });
    if (phase === "tell") {
      nextButton.current?.focus({ preventScroll: true });
      nextButton.current?.scrollIntoView({ block: "nearest" });
    } else if ((board.current?.getBoundingClientRect().top ?? 0) < 0) board.current?.scrollIntoView({ block: "start" });
  }, [phase, step]);

  // Layout effect: bộ nghe phím đổi cùng lúc thẻ mở khóa, phím bấm ngay lúc đó không rơi
  useLayoutEffect(() => {
    if (phase !== "ask") return;
    const onKey = (e: KeyboardEvent) => {
      const choice = ["1", "2", "3"].indexOf(e.key);
      if (choice < 0 || e.altKey || e.ctrlKey || e.metaKey || e.repeat || (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [role=dialog]")) return;
      pick(choice);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, pick]);

  if (phase === "lobby") return <CompositeLobby best={stored} onStart={begin} />;
  if (phase === "summary") {
    return <CompositeSummary run={run} picks={picks} seeds={seeds} best={saved?.best ?? stored} newRecord={saved?.newRecord ?? false} receipt={receipt} onAgain={begin} />;
  }

  const k = run[index], mine = picks[index], tell = phase === "tell";
  const missed = tell && !out && !isHit(k, mine, step), marked = out ? STEPS.length : step + (tell ? 1 : 0);
  const marks = k.steps.slice(0, marked).flatMap((x, i) => (x.truth < 0 ? [] : [{ bar: x.truth, step: i, hit: isHit(k, mine, i) }]));
  const ask = out
    ? { title: "Hết giờ", hint: k.steps[LAST].truth < 0 ? OUT_HINT.none : OUT_HINT.spring }
    : ASK[step];

  return (
    <section ref={board} aria-label="Bàn điều tra" className="mx-auto grid w-full max-w-[1240px] scroll-mt-2 gap-2.5 xl:scroll-mt-28">
      <h1 className="sr-only">Thám tử Composite Man</h1>
      <div className="flex min-h-11 items-center gap-2.5 md:gap-6">
        <ol aria-label="Năm vụ" className="m-0 flex flex-1 list-none gap-[5px] p-0 tabular-nums">
          {run.map((c, i) => {
            const done = i < index || (i === index && tell && (out || step === LAST)), hits = done ? hitsOf(c, picks[i]) : 0;
            return (
              <li key={c.id} aria-current={i === index ? "step" : undefined} aria-label={`Vụ ${i + 1}: ${done ? `đúng ${hits} trên ${STEPS.length} dấu` : i === index ? "đang tìm" : "chưa mở"}`}
                className={cx("grid h-8 w-11 place-items-center rounded-lg text-[15px] font-bold max-md:w-full max-md:max-w-[38px]",
                  done ? (hits === STEPS.length ? "bg-game-composite text-on-composite" : "bg-game-elev-3 text-fg") : i === index ? "bg-fg text-bg" : "bg-game-elev-3 text-muted")}>
                {done ? `${hits}/${STEPS.length}` : i + 1}
              </li>
            );
          })}
        </ol>
        <CaseClock key={`${run[0].seed}-${index}`} running={phase === "ask"} onOut={timeOut} />
        <p className="m-0 text-[15px] whitespace-nowrap text-muted" title={`Tối đa ${MAX_SEEDS} mỗi ván`}><b className="text-[21px] text-fg tabular-nums">{fmtInt(seeds)}</b> Hạt Mầm</p>
      </div>

      <div className="grid items-center gap-x-6 gap-y-2 lg:grid-cols-[440px_1fr]">
        <ol aria-label="Bốn dấu chân" className="m-0 grid list-none grid-cols-4 gap-1.5 p-0">
          {STEPS.map((name, i) => {
            const answered = i < mine.length, hit = answered && isHit(k, mine, i);
            return (
              <li key={name} className={cx("flex h-9 items-center justify-center gap-1.5 rounded-[9px] border-[1.5px] text-[15px] font-bold",
                answered ? (hit ? "border-transparent bg-sunken text-game-composite" : "border-transparent bg-sunken text-neg") : i === step ? "border-game-composite bg-game-elev-1 text-fg" : "border-transparent bg-sunken text-muted")}>
                <Footprint filled={hit} />{name}{answered && <span className="sr-only">{hit ? " đúng" : " lỡ"}</span>}
              </li>
            );
          })}
        </ol>
        <div className="flex min-h-12 flex-col justify-center">
          <h2 ref={question} tabIndex={-1} className="m-0 text-lg leading-tight font-bold text-fg focus:outline-none">{ask.title}</h2>
          {/* Mọi gợi ý nằm chồng trong một ô lưới, chỉ gợi ý đang dùng hiện: máy nào có phông rộng hơn làm câu dài xuống dòng thì ô vẫn
              cao như nhau ở mọi bước, bàn chơi không nhảy */}
          <p className="m-0 grid text-[15px] leading-snug text-fg-2 [&>span]:col-start-1 [&>span]:row-start-1">
            <span>{ask.hint}</span>
            {HINTS.map((h) => <span key={h} aria-hidden className="invisible">{h}</span>)}
          </p>
        </div>
      </div>

      <div className={cx("game-card overflow-hidden rounded-2xl", missed && "animate-game-shake")}>
        <CaseChart k={k} shown={shown} step={step} suspects={phase === "ask" ? k.steps[step].at : undefined} marks={marks} range={marked >= 2}
          wrong={missed ? k.steps[step].at[mine[step]] : -1} fresh={tell ? step : -1} man onPick={pick}
          className="h-[clamp(250px,calc(100svh-540px),360px)] md:h-[clamp(300px,calc(100svh-600px),500px)] lg:h-[clamp(300px,calc(100svh-500px),500px)]" />
      </div>

      {/* Chiều cao bằng lời giải dài nhất ở từng bề rộng (đo mọi kịch bản, mọi lựa chọn) để bàn chơi không nhảy; đổi lời giải thì đo lại */}
      <div className="grid min-h-72 max-[389px]:min-h-[324px] min-[561px]:min-h-[264px] md:min-h-[202px] lg:min-h-[158px]">
        <SuspectCards k={k} step={step} waiting={phase === "roll"} hidden={tell} onPick={pick} />
        <CaseVerdict k={k} step={step} picks={mine} open={tell} out={out} last={last} nextRef={nextButton} onNext={next} />
      </div>
      {/* Góp ý gắn vào bàn chơi thay cho nút nổi (SupportEntry ẩn nút nổi): nút nổi che thẻ nến và nút đi tiếp ở điện thoại */}
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-[13px] text-muted">Biểu đồ mô phỏng để luyện đọc mẫu hình, không phải khuyến nghị mua bán.</p>
        <SupportEntry className="h-10 w-10 flex-none justify-center rounded-lg px-0 [&>span]:hidden" />
      </div>
    </section>
  );
}
