"use client";

// Cân Định Giá: Đắt Hay Rẻ? (#103): sảnh chờ -> 5 khách (nghe lời khách, mở quả cân, gõ quả đáng ngờ, chốt Rẻ / Hợp lý / Đắt)
// -> tổng kết. Chạy hết ở trình duyệt trên doanh nghiệp hư cấu; luật cân ở lib/games/valuationCases.ts. Ba quả đầu miễn phí,
// từ quả thứ tư mỗi quả mất một mầm; chốt đúng nhận 2 Hạt Mầm cho mỗi mầm còn giữ, tiếp đủ 5 khách thêm 10. Hạt Mầm gửi lên
// ví chung khi xong lượt (`reportPlay`, tối đa 60). docs/games.md#cân-định-giá-đắt-hay-rẻ.
import { BookOpen, Sprout } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import { COMPLETION_BONUS, VERDICTS, markSeen, metricMeta, readBest, readSeen, saveBest, verdictMeta, type CaseResult } from "@/lib/games/valuation";
import {
  KNOCKS, METRIC_KEYS, MIN_OPEN, ROUNDS, SEEDS_PER_SPROUT, pickRun, pullOf, sproutsLeft, truthOf, verdictOf,
  type MetricKey, type ValuationCase, type Verdict,
} from "@/lib/games/valuationCases";
import { lessonHref } from "@/lib/market";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { BalanceScale } from "./BalanceScale";
import { CompanyIcon } from "./CompanyIcon";
import { ValuationLobby } from "./ValuationLobby";
import { ValuationSummary } from "./ValuationSummary";
import { WeightShelf } from "./WeightShelf";

/** play: đang cân · settle: đặt nốt các quả còn lại · result: đã có đáp án */
type Phase = "lobby" | "play" | "settle" | "result" | "summary";
type Table = { open: MetricKey[]; broken: MetricKey[]; solid: MetricKey[] };

const EMPTY: Table = { open: [], broken: [], solid: [] };
const noSubscribe = () => () => {};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ValuationGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [run, setRun] = useState<ValuationCase[]>([]);
  const [index, setIndex] = useState(0);
  const [table, setTable] = useState<Table>(EMPTY);
  const [knocks, setKnocks] = useState(KNOCKS);
  const [knocking, setKnocking] = useState(false);
  const [caught, setCaught] = useState(0);
  const [note, setNote] = useState("");
  const [choice, setChoice] = useState<Verdict | null>(null);
  const [results, setResults] = useState<CaseResult[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const best = saved?.best ?? stored;
  const board = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  // Khách đã chốt: bấm đúp không ghi hai kết quả
  const decided = useRef(-1);
  const c = run[index] as ValuationCase | undefined;
  const seeds = results.reduce((s, r) => s + r.seeds, 0);

  // Khách mới hoặc có đáp án: đưa bàn chơi lên đầu màn hình. Điện thoại bỏ qua thanh trên cùng để thấy cả lời khách lẫn chiếc cân
  const showing = phase === "play" || phase === "result" ? `${phase}${index}` : "";
  useEffect(() => {
    if (!showing) return;
    const behavior = calm() ? "auto" : "smooth";
    if (window.innerWidth < 1024) board.current?.scrollIntoView({ block: "start", behavior });
    else window.scrollTo({ top: 0, behavior });
  }, [showing]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const seat = (i: number) => {
    setIndex(i);
    setTable(EMPTY);
    setKnocking(false);
    setChoice(null);
    setNote("");
    setPhase("play");
  };

  const begin = () => {
    clearTimers();
    const list = pickRun(readSeen());
    markSeen(list.map((x) => x.id));
    decided.current = -1;
    setRun(list);
    setResults([]);
    setKnocks(KNOCKS);
    setCaught(0);
    setReceipt(null);
    setSaved(null);
    seat(0);
  };

  const openWeight = (k: MetricKey) => {
    if (phase !== "play" || !c || table.open.includes(k)) return;
    setTable({ ...table, open: [...table.open, k] });
    setKnocking(false);
    setNote(c.metrics[k].w ? "" : `${metricMeta(c, k).label} ngang ngành, không kéo bên nào`);
  };

  const knock = (k: MetricKey) => {
    if (phase !== "play" || !c || !knocks || !c.metrics[k].w || table.broken.includes(k) || table.solid.includes(k)) return;
    setKnocks(knocks - 1);
    setKnocking(false);
    if (c.hollow.includes(k)) {
      const broken = c.hollow.filter((x) => table.open.includes(x));
      setTable({ ...table, broken });
      setCaught(caught + 1);
      setNote(broken.length > 1 ? `${fmtInt(broken.length)} quả cùng rỗng, vỡ hết!` : "Rỗng ruột, vỡ rồi!");
    } else {
      setTable({ ...table, solid: [...table.solid, k] });
      setNote("Đặc ruột, cân thật");
    }
  };

  const decide = useCallback((v: Verdict) => {
    if (phase !== "play" || !c || table.open.length < MIN_OPEN || decided.current === index) return;
    decided.current = index;
    const truth = truthOf(c);
    const correct = v === truth;
    const opened = table.open.length;
    const rest = METRIC_KEYS.filter((k) => !table.open.includes(k));
    // Quả rỗng chưa bị gõ: nằm trên cân một nhịp cho thấy cân bị lừa rồi mới vỡ
    const hidden = c.hollow.filter((k) => !table.broken.includes(k));
    const pace = calm() ? 0 : 1;
    setChoice(v);
    setKnocking(false);
    setNote(rest.length ? "Đặt nốt các quả còn lại..." : "Đang cân...");
    setPhase("settle");
    let t = 0;
    const later = (ms: number, fn: () => void) => {
      t += ms * pace;
      timers.current.push(window.setTimeout(fn, t));
    };
    rest.forEach((k) => later(260, () => setTable((s) => ({ ...s, open: [...s.open, k] }))));
    if (hidden.length) {
      later(200, () => setNote("Có quả rỗng ruột!"));
      later(900, () => setTable((s) => ({ ...s, broken: c.hollow })));
    }
    later(1100, () => {
      setResults((rs) => [...rs, { c, choice: v, truth, correct, seeds: correct ? sproutsLeft(opened) * SEEDS_PER_SPROUT : 0, opened }]);
      setNote(`Cân thật: ${verdictMeta(truth).label}`);
      setPhase("result");
    });
  }, [phase, c, table, index]);

  const next = () => {
    if (index + 1 < ROUNDS) return seat(index + 1);
    const total = seeds + COMPLETION_BONUS;
    const before = readBest();
    const correct = results.filter((r) => r.correct).length;
    setSaved({ best: saveBest(total), newRecord: total > before });
    setReceipt("pending");
    void reportPlay({ game: "valuation", ref: newPlayRef(), score: total, won: correct >= 3, seeds: total,
      detail: { correct, bonus: COMPLETION_BONUS, caught, opened: results.reduce((s, r) => s + r.opened, 0) } })
      .then((r) => setReceipt(r ?? "error"));
    setPhase("summary");
    window.scrollTo({ top: 0 });
  };

  // Phím 1–3 chốt, Esc cất búa
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || (e.target as HTMLElement | null)?.closest("input, textarea, [role=dialog]")) return;
      const v = VERDICTS.find((x) => x.key === e.key);
      if (v) decide(v.id);
      else if (e.key === "Escape") setKnocking(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, decide]);

  if (phase === "lobby" || !c) return <ValuationLobby best={best} onStart={begin} />;
  if (phase === "summary") {
    return <ValuationSummary results={results} caught={caught} total={seeds + COMPLETION_BONUS} best={best} newRecord={saved?.newRecord ?? false} onNewRun={begin}
      receipt={<SeedReceipt receipt={receipt} />} />;
  }

  const need = MIN_OPEN - table.open.length;
  const last = phase === "result" ? results[results.length - 1] : null;
  const zone = verdictOf(pullOf(c, table.open, table.broken));
  const hint = note || (knocking ? "Chọn quả cân muốn gõ" : need > 0 ? `Mở ${need === MIN_OPEN ? "ba" : need === 2 ? "thêm hai" : "thêm một"} quả cân bạn tin nhất` : table.open.length < METRIC_KEYS.length ? "Mở thêm thì chắc hơn, nhưng mất mầm" : "Đã mở hết, chốt thôi");
  const opened = last ? last.opened : table.open.length;

  return (
    <div ref={board} className="mx-auto flex w-full max-w-[1240px] scroll-mt-2 flex-col gap-3">
      <section aria-label="Tiến độ" className="game-card flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl px-3.5 py-2.5 sm:px-5">
        <h1 className="m-0 w-full text-[17px] leading-tight font-bold text-fg sm:w-auto sm:flex-1">Cân Định Giá</h1>
        <ol aria-label="Năm khách" className="m-0 flex list-none gap-1.5 p-0">
          {run.map((x, i) => {
            const r = results[i];
            return (
              <li key={x.id} aria-current={i === index ? "step" : undefined} aria-label={`Khách ${i + 1}: ${r ? (r.correct ? "cân đúng" : "cân sai") : i === index ? "đang cân" : "chưa tới"}`}
                className={cx("grid size-[30px] place-items-center rounded-full border-2 font-mono text-[13px] font-semibold tabular-nums",
                  r ? cx("border-transparent text-on-verdict", r.correct ? "bg-verdict-cheap" : "bg-verdict-rich") : i === index ? "border-game-valuation text-fg ring-4 ring-game-valuation/25" : "border-line-strong text-muted")}>{i + 1}</li>
            );
          })}
        </ol>
        <p className="m-0 ml-auto flex items-center gap-1.5 text-xl font-bold text-pos tabular-nums sm:ml-0" aria-label={`${seeds} Hạt Mầm`}>
          <Sprout className="size-[22px]" aria-hidden />{fmtInt(seeds)}
        </p>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="lg:col-start-2">{last ? <ResultCard r={last} /> : <GuestCard c={c} />}</div>
        <section aria-label="Bàn cân" className="contents lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:justify-between lg:gap-3 lg:rounded-2xl lg:p-4 lg:game-card-hi">
          <div className="game-card-hi relative overflow-hidden rounded-2xl p-1.5 lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:overflow-visible lg:border-0 lg:bg-none lg:p-0 lg:shadow-none">
            <div aria-hidden className="pointer-events-none absolute top-[38%] left-1/2 size-2/3 -translate-1/2 rounded-full opacity-15 blur-3xl transition-colors duration-500" style={{ background: verdictMeta(zone).color }} />
            <BalanceScale key={index} c={c} {...table} knocking={knocking} onKnock={knock} className="relative mx-auto max-w-[380px] lg:max-w-[640px]" />
            <p aria-live="polite" className="relative m-0 min-h-[21px] text-center text-sm text-muted">{hint}</p>
          </div>
          {/* pr-support khi dính đáy trên điện thoại: chừa chỗ cho nút Hỗ trợ nổi (SupportWidget) */}
          <div className="order-last max-lg:sticky max-lg:bottom-3 max-lg:z-10 max-lg:pr-support lg:order-none">
            {last ? (
              <Button autoFocus onClick={next} className="h-[58px] w-full rounded-xl text-[17px] font-bold shadow-[0_8px_20px_-8px_var(--color-game-shadow)]">
                {index + 1 < ROUNDS ? "Khách tiếp theo" : "Xem tổng kết"}
              </Button>
            ) : (
              <div role="group" aria-label="Chốt định giá" className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {VERDICTS.map((v) => (
                  <button key={v.id} type="button" disabled={phase !== "play" || need > 0} aria-keyshortcuts={v.key} onClick={() => decide(v.id)}
                    className={cx("h-[58px] cursor-pointer rounded-xl text-[17px] font-bold text-on-verdict shadow-[inset_0_-5px_0_var(--color-game-shadow)] transition-[opacity,transform,filter] active:enabled:translate-y-0.5 disabled:cursor-default sm:text-lg", v.button,
                      choice === v.id ? "ring-[3px] ring-fg" : "disabled:bg-game-elev-3 disabled:text-muted")}>
                    {v.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
        <div className="flex lg:col-start-2">
          <WeightShelf c={c} {...table} sprouts={sproutsLeft(opened)} knocks={knocks} knocking={knocking} locked={phase !== "play"}
            onOpen={openWeight} onKnock={knock} onHammer={() => { setNote(""); setKnocking(!knocking); }} />
        </div>
      </div>
    </div>
  );
}

// Hai thẻ cùng chiều cao tối thiểu để chiếc cân không nhảy khi hiện đáp án
const FRAME = "game-card flex min-h-[204px] flex-col justify-center rounded-2xl px-4 py-3.5 sm:px-5 lg:min-h-[186px]";

function GuestCard({ c }: { c: ValuationCase }) {
  return (
    <section aria-label="Khách" className={cx(FRAME, "gap-3")}>
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-game-valuation/15 text-game-valuation sm:size-[72px]"><CompanyIcon id={c.id} className="size-8 sm:size-10" /></span>
        <div className="min-w-0">
          <h2 className="m-0 text-xl leading-tight font-bold text-balance text-fg sm:text-2xl">{c.name}</h2>
          <p className="m-0 text-sm text-muted">{c.industry}</p>
        </div>
      </div>
      <p className="m-0 rounded-2xl rounded-tl-sm bg-sunken px-3.5 py-2.5 text-base leading-snug text-fg">{c.pitch}</p>
    </section>
  );
}

function ResultCard({ r }: { r: CaseResult }) {
  return (
    <section aria-label="Kết quả" aria-live="polite" className={cx(FRAME, "gap-2 motion-safe:animate-game-pop")}>
      <h2 className={cx("m-0 flex items-center justify-between gap-3 text-[22px] leading-tight font-bold sm:text-[26px]", r.correct ? "text-verdict-cheap" : "text-verdict-rich")}>
        {r.correct ? "Cân chuẩn!" : `Lệch cân, đáp án là ${verdictMeta(r.truth).label}`}
        <span className={cx("flex shrink-0 items-center gap-1 text-xl tabular-nums", r.seeds ? "text-pos" : "text-muted")}><Sprout className="size-[22px]" aria-hidden />+{fmtInt(r.seeds)}</span>
      </h2>
      <p className="m-0 text-base leading-snug text-fg">{r.c.lesson}</p>
      <Link href={lessonHref("co-ban", r.c.read.id)} className="inline-flex min-h-9 items-center gap-1.5 self-start text-sm font-semibold text-fg-2 hover:text-fg">
        <BookOpen className="size-4 text-game-accent" aria-hidden />{r.c.read.title}
      </Link>
    </section>
  );
}
