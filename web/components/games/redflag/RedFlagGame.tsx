"use client";

// Thám Tử Báo Cáo Tài Chính (#103): sảnh chờ -> 5 vụ (soi hồ sơ, kết luận trong 45 giây, đóng mộc, Bản tin Kiểm toán)
// -> tổng kết. Chạy hết ở trình duyệt trên 10 hồ sơ hư cấu (lib/games/redflagCases.ts); điểm, kỷ lục, hồ sơ đã gặp lưu
// localStorage. Luật: phá án +15 Hạt Mầm, dùng kính lúp thì +12; sai hoặc hết giờ +0 (docs/games.md).
import { MotionConfig } from "framer-motion";
import { Clock3, Play } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { consumeMagnifier } from "@/lib/api";
import { newPlayRef, refreshSeedWallet, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import { CoinFlight, type Flight } from "../arcade/CoinFlight";
import type { Receipt } from "../arcade/SeedReceipt";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  MAGNIFIER_COST, OPTION_KEYS, OPTION_ROWS, ROUNDS, WARN_SECONDS, markSeen, pickRun, pointsFor, readBest, readBestSolved, readSeen,
  reshuffleRun, saveBest, saveBestSolved, tableRows,
  type CaseResult, type RoundCase,
} from "@/lib/games/redflag";
import type { OptionId } from "@/lib/games/redflagCases";
import { CaseBulletin } from "./CaseBulletin";
import { CaseFile } from "./CaseFile";
import { RedFlagHud, SCORE_TARGET_ID, timerTone } from "./RedFlagHud";
import { RedFlagLobby } from "./RedFlagLobby";
import { RedFlagSummary } from "./RedFlagSummary";
import { SuspectBoard } from "./SuspectBoard";

type Phase = "lobby" | "deciding" | "result" | "summary";

const noSubscribe = () => () => {};
const TICK_MS = 100;

export function RedFlagGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [run, setRun] = useState<RoundCase[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<CaseResult[]>([]);
  const [eliminated, setEliminated] = useState<OptionId | null>(null);
  // Phương án đang rê chuột / focus: chiếu đèn dòng số liệu liên quan trên hồ sơ (OPTION_ROWS)
  const [probe, setProbe] = useState<OptionId | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const best = saved?.best ?? stored;
  const bestSolved = useSyncExternalStore(noSubscribe, readBestSolved, () => 0);
  // Hạt Mầm bay từ con dấu lên ô điểm khi phá án
  const [flight, setFlight] = useState<Flight | null>(null);
  const fileRef = useRef<HTMLDivElement>(null);
  const clearFlight = useCallback(() => setFlight(null), []);

  const remainingRef = useRef(0);
  // Ví Hạt Mầm chung (#103): kính lúp trong kho không trừ điểm; chơi lại bộ đã biết đáp án thì không cộng
  const wallet = useSeedWallet();
  const lensStock = wallet?.items.magnifier ?? 0;
  const [freeLens, setFreeLens] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const playRef = useRef({ id: "", practice: false });
  const round = run[index] as RoundCase | undefined;
  const totalMs = (round?.c.timeLimit ?? 45) * 1000;

  const openCase = (r: RoundCase | undefined) => {
    const ms = (r?.c.timeLimit ?? 45) * 1000;
    remainingRef.current = ms;
    setRemainingMs(ms);
    setEliminated(null);
    setProbe(null);
    setFreeLens(false);
    setPaused(false);
    setPhase("deciding");
  };

  const begin = (list: RoundCase[], practice = false) => {
    playRef.current = { id: newPlayRef(), practice };
    setReceipt(null);
    markSeen(list.map((r) => r.c.id));
    setRun(list);
    setIndex(0);
    setScore(0);
    setResults([]);
    setSaved(null);
    openCase(list[0]);
  };

  const decide = useCallback((choice: OptionId | null) => {
    if (phase !== "deciding" || !round || (paused && choice !== null)) return;
    const correct = choice === round.c.kind;
    const usedMagnifier = eliminated !== null;
    const points = pointsFor(correct, usedMagnifier && !freeLens);
    setResults((rs) => [...rs, { round, choice, correct, usedMagnifier, freeLens: usedMagnifier && freeLens, points, usedMs: totalMs - remainingRef.current }]);
    if (points > 0) setScore((s) => s + points);
    setPhase("result");
  }, [phase, round, paused, eliminated, freeLens, totalMs]);
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });

  const applyMagnifier = useCallback(() => {
    if (phase !== "deciding" || paused || !round || eliminated) return;
    const wrong = round.options.filter((o) => o.id !== round.c.kind);
    setEliminated(wrong[Math.floor(Math.random() * wrong.length)].id);
    if (lensStock > 0) {
      setFreeLens(true);
      consumeMagnifier().then(() => refreshSeedWallet(), () => setFreeLens(false));
    }
  }, [phase, paused, round, eliminated, lensStock]);

  // Đồng hồ theo mốc hết giờ, mỗi 100 ms; tạm dừng giữ lại thời gian còn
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

  const lastPoints = phase === "result" ? results[results.length - 1]?.points ?? 0 : 0;
  useEffect(() => {
    if (phase !== "result" || lastPoints <= 0) return;
    // Chờ con dấu đập xuống rồi hạt mới bay
    const id = window.setTimeout(() => {
      const stamp = fileRef.current?.querySelector("[data-stamp]");
      if (stamp) setFlight({ key: Date.now(), from: stamp.getBoundingClientRect() });
    }, 420);
    return () => window.clearTimeout(id);
  }, [phase, lastPoints, index]);

  const next = useCallback(() => {
    if (index + 1 >= ROUNDS) {
      const before = readBest();
      setSaved({ best: saveBest(score), newRecord: score > before && score > 0 });
      const solved = results.filter((r) => r.correct).length;
      saveBestSolved(solved);
      const { id, practice } = playRef.current;
      setReceipt("pending");
      // `answers`: server chấm lại để cấp Giọt Sương (không tin số vụ phá tự báo); chơi lại bộ đã biết đáp án thì không cấp
      const answers = results.map((r) => ({ c: r.round.c.id, o: r.choice, ms: Math.round(r.usedMs) }));
      void reportPlay({ game: "redflag", ref: id, score, won: solved >= 1, seeds: practice ? 0 : score, detail: { solved, practice, answers } })
        .then((r) => setReceipt(r == null ? "error" : practice ? "practice" : r));
      setPhase("summary");
      return;
    }
    setIndex((i) => i + 1);
    openCase(run[index + 1]);
  }, [index, score, run, results]);

  const togglePause = useCallback(() => {
    if (phase === "deciding") setPaused((p) => !p);
  }, [phase]);

  // Rời tab trong lúc điều tra: tự tạm dừng
  useEffect(() => {
    if (phase !== "deciding") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [phase]);

  // Phím tắt: A–D hoặc 1–4 chọn, K kính lúp, P tạm dừng (Esc tiếp tục)
  useEffect(() => {
    if (phase !== "deciding" || !round) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const k = e.key.toUpperCase();
      const at = OPTION_KEYS.indexOf(k as (typeof OPTION_KEYS)[number]);
      const pos = at >= 0 ? at : ["1", "2", "3", "4"].indexOf(k);
      if (!paused && pos >= 0) {
        const o = round.options[pos];
        if (o && o.id !== eliminated) {
          e.preventDefault();
          decide(o.id);
        }
      } else if (k === "K" && !paused) {
        e.preventDefault();
        applyMagnifier();
      } else if (k === "P" || (k === "ESCAPE" && paused)) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, paused, round, eliminated, decide, applyMagnifier, togglePause]);

  if (phase === "lobby") {
    return (
      <MotionConfig reducedMotion="user">
        <RedFlagLobby best={best} bestSolved={bestSolved} onStart={() => begin(pickRun(readSeen()))} />
      </MotionConfig>
    );
  }
  if (phase === "summary") {
    return (
      <MotionConfig reducedMotion="user">
        <RedFlagSummary
          results={results} score={score} best={best} newRecord={saved?.newRecord ?? false} receipt={receipt}
          onNewRun={() => begin(pickRun(readSeen()))} onReplay={() => begin(reshuffleRun(run), true)}
        />
      </MotionConfig>
    );
  }
  if (!round) return null;

  const result = phase === "result" ? results[results.length - 1] : undefined;
  const rows = tableRows(round.c);
  return (
    <div className="@container flex flex-col gap-3">
      <RedFlagHud
        score={score} wallet={wallet?.balance ?? null} index={index} results={results} remainingMs={remainingMs} totalMs={totalMs}
        timerState={phase === "deciding" ? "running" : "stopped"} paused={paused} canPause={phase === "deciding"} onPause={togglePause}
      />

      <div className="grid grid-cols-1 items-start gap-3 @4xl:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] @4xl:gap-4">
        <div key={`${index}-${round.c.id}`} ref={fileRef} className="relative min-w-0 scroll-mt-24">
          <CaseFile
            c={round.c} highlight={eliminated !== null} hidden={paused}
            spot={!result && probe ? OPTION_ROWS[probe] : null}
            verdict={result ? { solved: result.correct, points: result.points } : null}
          />
          {paused && (
            <div className="absolute inset-0 z-20 grid place-items-center rounded-xl bg-bg/70 backdrop-blur-sm">
              <div className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                <p className="m-0 text-sm text-muted">Hồ sơ được che lại. Còn {Math.ceil(remainingMs / 1000)} giây.</p>
                <button type="button" onClick={togglePause} autoFocus className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos hover:bg-pos-hover">
                  <Play className="size-4" aria-hidden /> Tiếp tục (P)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Đang điều tra: cột kết luận đi theo khi cuộn bảng số liệu */}
        <div className={cx("flex min-w-0 flex-col gap-3", !result && "@4xl:sticky @4xl:top-4")}>
          {result ? (
            <CaseBulletin
              result={result} isLast={index + 1 >= ROUNDS} onNext={next}
              onShowLedger={() => fileRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })}
            />
          ) : (
            <SuspectBoard
              options={round.options} rows={rows} probe={probe} eliminated={eliminated} magnifierUsed={eliminated !== null} locked={paused} lensStock={lensStock}
              onChoose={decide} onMagnifier={applyMagnifier} onProbe={setProbe}
            />
          )}
        </div>
      </div>
      {/* Điện thoại: hồ sơ dài, cuộn xuống phần nghi vấn thì HUD trôi mất; đồng hồ nhỏ nổi ở góc trái dưới */}
      {phase === "deciding" && (
        <div aria-hidden className={cx(
          "fixed bottom-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-current bg-raised/95 px-3 py-2 font-mono text-sm font-bold tabular-nums shadow-lg backdrop-blur lg:hidden",
          paused ? "text-faint" : timerTone(Math.ceil(remainingMs / 1000)),
          !paused && Math.ceil(remainingMs / 1000) <= WARN_SECONDS && "motion-safe:animate-game-heartbeat",
        )}>
          <Clock3 className="size-4" />{Math.ceil(remainingMs / 1000)}s
        </div>
      )}
      <CoinFlight flight={flight} onDone={clearFlight} targetId={SCORE_TARGET_ID} />
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Hồ sơ doanh nghiệp hư cấu, số liệu dựng để luyện đọc báo cáo tài chính; không phải doanh nghiệp thật, không phải khuyến nghị mua bán.
        {" "}Kính lúp trừ {MAGNIFIER_COST} Hạt Mầm vào thưởng của vụ, trừ khi dùng kính lúp trong kho đổi ở Sảnh Gieo Hạt.
      </p>
    </div>
  );
}
