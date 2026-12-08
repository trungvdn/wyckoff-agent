"use client";

// Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên? (#103): Briefing -> 5 vòng (bản tin vĩ mô khẩn, 3–4 chỉ số, chọn 1 trong 3 nhóm ngành
// trong 45 giây) -> chuỗi truyền dẫn vĩ mô sau mỗi lượt -> Debriefing. Chạy hết ở trình duyệt trên bộ bản tin tất định
// (lib/games/macroSignalCases.ts), luật và điểm Combo Streak ở lib/games/macroSignal.ts. Hạt Mầm (+7 mỗi câu đúng, +10 khi
// đúng 5/5) gửi lên ví chung khi xong (`reportPlay`, tối đa 45 mỗi ván). docs/games.md#tín-hiệu-vĩ-mô.
import { MotionConfig } from "framer-motion";
import { Clock3, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { newPlayRef, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import {
  ROUNDS, ROUND_SECONDS, WARN_SECONDS, bestStreak, hits, isPerfect, makeRun, markSeen, readBest, readSeen, resolveRound, saveBest,
  seedsOf, totalPoints, type RoundResult, type Run,
} from "@/lib/games/macroSignal";
import type { SectorId } from "@/lib/games/macroSignalCases";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { BulletinCard } from "./BulletinCard";
import { SectorChoices, SectorDock } from "./SectorChoices";
import { SignalBriefing } from "./SignalBriefing";
import { SignalDebrief } from "./SignalDebrief";
import { SignalHud } from "./SignalHud";
import { TransmissionChain } from "./TransmissionChain";

type Phase = "briefing" | "deciding" | "result" | "debrief";

const noSubscribe = () => () => {};
const TICK_MS = 100;
const TOTAL_MS = ROUND_SECONDS * 1000;

export function SignalGame() {
  return (
    <MotionConfig reducedMotion="user">
      <SignalFlow />
    </MotionConfig>
  );
}

function SignalFlow() {
  const [phase, setPhase] = useState<Phase>("briefing");
  const [run, setRun] = useState<Run | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [remainingMs, setRemainingMs] = useState(TOTAL_MS);
  const [paused, setPaused] = useState(false);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const best = saved?.best ?? stored;
  const wallet = useSeedWallet();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const playRef = useRef("");
  const remainingRef = useRef(TOTAL_MS);
  // Vòng đã chốt (theo index): bấm đúng lúc hết giờ không ghi kết quả hai lần
  const answeredRef = useRef(-1);
  const resultRef = useRef<HTMLDivElement>(null);
  const current = run?.cases[index];

  const openRound = () => {
    remainingRef.current = TOTAL_MS;
    setRemainingMs(TOTAL_MS);
    setPaused(false);
    setPhase("deciding");
  };

  const begin = () => {
    const r = makeRun(readSeen());
    markSeen(r.cases.map((c) => c.id));
    playRef.current = newPlayRef();
    answeredRef.current = -1;
    setRun(r);
    setIndex(0);
    setResults([]);
    setSaved(null);
    setReceipt(null);
    openRound();
    window.scrollTo({ top: 0 });
  };

  const decide = useCallback((choice: SectorId | null) => {
    if (phase !== "deciding" || !current || (paused && choice !== null) || answeredRef.current === index) return;
    answeredRef.current = index;
    setResults((rs) => [...rs, resolveRound(current, choice, remainingRef.current / 1000, rs.at(-1)?.streak ?? 0)]);
    setPhase("result");
  }, [phase, current, paused, index]);
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });

  // Đồng hồ theo mốc hết giờ, mỗi 100 ms; tạm dừng giữ lại thời gian còn; hết giờ tính là sai
  useEffect(() => {
    if (phase !== "deciding" || paused) return;
    const deadline = Date.now() + remainingRef.current;
    const id = window.setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      remainingRef.current = left;
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(id);
        decideRef.current(null);
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [phase, index, paused]);

  const next = useCallback(() => {
    if (!run) return;
    if (index + 1 >= ROUNDS) {
      const points = totalPoints(results);
      const seeds = seedsOf(results);
      const before = readBest();
      setSaved({ best: saveBest(points), newRecord: points > before });
      setReceipt("pending");
      void reportPlay({
        game: "signal", ref: playRef.current, score: points, won: isPerfect(results), seeds,
        detail: { hits: hits(results), streak: bestStreak(results), cases: results.map((r) => r.case.id) },
      }).then((r) => setReceipt(r ?? "error"));
      setPhase("debrief");
      window.scrollTo({ top: 0 });
      return;
    }
    setIndex((i) => i + 1);
    openRound();
  }, [run, index, results]);

  const togglePause = useCallback(() => {
    if (phase === "deciding") setPaused((p) => !p);
  }, [phase]);

  // Rời tab trong lúc cân nhắc: tự tạm dừng
  useEffect(() => {
    if (phase !== "deciding") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [phase]);

  // Enter sang vòng sau khi đã chốt (nút đang focus thì để nút tự xử lý, tránh nhảy hai vòng)
  useEffect(() => {
    if (phase !== "result") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest("button, a")) return;
      e.preventDefault();
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, next]);

  // Màn hẹp: chốt xong thì cuộn tới khung đáp án và chuỗi truyền dẫn
  useEffect(() => {
    if (phase !== "result" || window.matchMedia("(min-width: 64rem)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [phase, index]);

  // Phím tắt: 1, 2, 3 chọn nhóm ngành; P tạm dừng (Esc tiếp tục)
  useEffect(() => {
    if (phase !== "deciding" || !current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const k = ["1", "2", "3"].indexOf(e.key);
      if (k >= 0 && !paused) {
        e.preventDefault();
        decide(current.options[k]);
      } else if (e.key.toUpperCase() === "P" || (e.key === "Escape" && paused)) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, paused, current, decide, togglePause]);

  if (phase === "briefing" || !run) return <SignalBriefing best={best} onStart={begin} />;
  if (phase === "debrief") {
    return (
      <SignalDebrief results={results} best={best} newRecord={saved?.newRecord ?? false}
        receipt={<SeedReceipt receipt={receipt} className="mt-2" />} onReplay={begin} />
    );
  }
  if (!current) {
    return (
      <div role="alert" className="game-card mx-auto flex max-w-[560px] flex-col items-center gap-3 rounded-2xl px-5 py-8 text-center">
        <p className="m-0 text-base font-bold text-fg">Chưa dựng được bản tin cho vòng này.</p>
        <p className="m-0 text-sm text-muted">Bộ bản tin bị thiếu. Quay lại màn hướng dẫn và bắt đầu ván mới.</p>
        <button type="button" onClick={() => setPhase("briefing")} className="h-11 cursor-pointer rounded-lg bg-pos px-5 text-sm font-bold text-on-pos hover:bg-pos-hover">Về màn hướng dẫn</button>
      </div>
    );
  }

  const result = phase === "result" ? results[results.length - 1] : undefined;
  const seconds = Math.ceil(remainingMs / 1000);
  return (
    <div className={cx("flex flex-col gap-3", phase === "deciding" && "pb-32 lg:pb-0")}>
      <SignalHud
        walletBalance={wallet?.balance ?? null} points={totalPoints(results)} streak={results.at(-1)?.streak ?? 0}
        index={index} results={results} remainingMs={remainingMs} totalMs={TOTAL_MS}
        timerState={phase === "deciding" ? "running" : "stopped"} paused={paused} canPause={phase === "deciding"} onPause={togglePause}
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[3fr_2fr] lg:gap-4">
        <div className="relative">
          <BulletinCard key={current.id} item={current} index={index} hidden={paused} />
          {paused && (
            <div className="absolute inset-0 z-20 grid place-items-center rounded-2xl bg-bg/70 backdrop-blur-sm">
              <div className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                <p className="m-0 text-sm text-muted">Bản tin được che lại. Còn <span className="font-mono tabular-nums">{seconds}</span> giây.</p>
                <button type="button" onClick={togglePause} autoFocus className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos hover:bg-pos-hover">
                  <Play className="size-4" aria-hidden /> Tiếp tục (P)
                </button>
              </div>
            </div>
          )}
        </div>
        <div ref={resultRef} className={cx("scroll-mt-3", !result && "hidden lg:block")}>
          <SectorChoices options={current.options} locked={paused} result={result} onChoose={decide} />
        </div>
      </div>

      {result && <TransmissionChain key={result.case.id} result={result} isLast={index + 1 >= ROUNDS} onNext={next} />}

      {phase === "deciding" && (
        <SectorDock options={current.options} locked={paused} onChoose={decide}
          timer={(
            // Đồng hồ nằm trong thanh dính đáy (không nổi đè lên thẻ chỉ số): số giây và vạch thời gian còn lại; lề phải chừa chỗ nút Hỗ trợ nổi
            <div aria-hidden className={cx("flex items-center gap-2 pr-[4.5rem] font-mono text-xs font-bold tabular-nums",
              paused ? "text-faint" : seconds <= WARN_SECONDS ? "text-neg" : "text-pos")}>
              <Clock3 className="size-3.5 shrink-0" />
              <span className="w-8 shrink-0">{seconds}s</span>
              <span className="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
                <span className="block h-full rounded-full bg-current transition-[width] duration-100 ease-linear" style={{ width: `${(remainingMs / TOTAL_MS) * 100}%` }} />
              </span>
              <span className="shrink-0 font-sans font-semibold text-muted">{paused ? "Tạm dừng" : `Vòng ${index + 1}/${ROUNDS}`}</span>
            </div>
          )} />
      )}
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Bài học về cơ chế truyền dẫn vĩ mô. Số liệu minh họa, không phải dự báo, không phải khuyến nghị mua bán.
      </p>
    </div>
  );
}
