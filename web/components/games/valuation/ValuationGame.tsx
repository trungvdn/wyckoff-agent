"use client";

// Cân Định Giá: Đắt Hay Rẻ? (#103): sảnh chờ -> 5 doanh nghiệp (đọc chỉ số so với ngành, chốt Rẻ / Hợp lý / Đắt trong 60
// giây, bảng giải thích của Cố vấn Paper2Pro) -> tổng kết. Chạy hết ở trình duyệt trên 8 doanh nghiệp hư cấu
// (lib/games/valuationCases.ts); kỷ lục, tình huống đã gặp lưu localStorage. Luật: đúng +10 Hạt Mầm, sai hoặc hết giờ +0,
// xong đủ 5 doanh nghiệp +10 thưởng hoàn thành; Hạt Mầm của lượt gửi lên ví chung khi xong (`reportPlay`, tối đa 60 mỗi
// lượt). Chốt xong thì cân xoay về đáp án đúng. docs/games.md#cân-định-giá.
import { Clock3, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { newPlayRef, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import {
  COMPLETION_BONUS, POINTS_PER_CORRECT, ROUNDS, VERDICTS, WARN_SECONDS, markSeen, pickRun, readBest, readSeen, reshuffleRun, saveBest,
  type CaseResult,
} from "@/lib/games/valuation";
import { CASE_SECONDS, type ValuationCase, type Verdict } from "@/lib/games/valuationCases";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { CompanyCard } from "./CompanyCard";
import { LiveScale } from "./LiveScale";
import { ValuationHud } from "./ValuationHud";
import { ValuationLobby } from "./ValuationLobby";
import { ValuationSummary } from "./ValuationSummary";
import { VerdictButtons, VerdictDock } from "./VerdictButtons";
import { VerdictPanel } from "./VerdictPanel";

type Phase = "lobby" | "deciding" | "result" | "summary";

const noSubscribe = () => () => {};
const TICK_MS = 100;
const TOTAL_MS = CASE_SECONDS * 1000;

export function ValuationGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [run, setRun] = useState<ValuationCase[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<CaseResult[]>([]);
  const [remainingMs, setRemainingMs] = useState(TOTAL_MS);
  const [paused, setPaused] = useState(false);
  const [preview, setPreview] = useState<Verdict | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const best = saved?.best ?? stored;
  const wallet = useSeedWallet();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const playRef = useRef({ id: "", practice: false });
  const [practice, setPractice] = useState(false);
  const remainingRef = useRef(TOTAL_MS);
  // Câu đã chốt (theo index): bấm đúng lúc hết giờ không ghi kết quả hai lần
  const answeredRef = useRef(-1);
  const c = run[index] as ValuationCase | undefined;

  const openCase = () => {
    remainingRef.current = TOTAL_MS;
    setRemainingMs(TOTAL_MS);
    setPaused(false);
    setPreview(null);
    setPhase("deciding");
  };

  const begin = (list: ValuationCase[], practice = false) => {
    playRef.current = { id: newPlayRef(), practice };
    setPractice(practice);
    setReceipt(null);
    markSeen(list.map((x) => x.id));
    answeredRef.current = -1;
    setRun(list);
    setIndex(0);
    setScore(0);
    setResults([]);
    setSaved(null);
    openCase();
  };

  const decide = useCallback((choice: Verdict | null) => {
    if (phase !== "deciding" || !c || (paused && choice !== null) || answeredRef.current === index) return;
    answeredRef.current = index;
    const correct = choice === c.correctVerdict;
    const points = correct ? POINTS_PER_CORRECT : 0;
    setResults((rs) => [...rs, { c, choice, correct, points, usedMs: TOTAL_MS - remainingRef.current }]);
    if (points > 0) setScore((s) => s + points);
    setPreview(null);
    setPhase("result");
  }, [phase, c, paused, index]);
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });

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

  const next = useCallback(() => {
    if (index + 1 >= ROUNDS) {
      const { id, practice } = playRef.current;
      // Thưởng hoàn thành cộng vào tổng của lượt; chơi lại bộ đã biết đáp án thì không có Hạt Mầm nào
      const total = practice ? 0 : score + COMPLETION_BONUS;
      const before = readBest();
      setSaved({ best: practice ? before : saveBest(total), newRecord: !practice && total > before });
      const correct = results.filter((r) => r.correct).length;
      setReceipt("pending");
      void reportPlay({ game: "valuation", ref: id, score: total, won: correct >= 3, seeds: total, detail: { correct, practice, bonus: practice ? 0 : COMPLETION_BONUS } })
        .then((r) => setReceipt(r == null ? "error" : practice ? "practice" : r));
      setPhase("summary");
      return;
    }
    setIndex((i) => i + 1);
    openCase();
  }, [index, score, results]);

  const togglePause = useCallback(() => {
    if (phase === "deciding") setPaused((p) => !p);
  }, [phase]);

  // Rời tab trong lúc định giá: tự tạm dừng
  useEffect(() => {
    if (phase !== "deciding") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [phase]);

  // Enter sang câu tiếp theo khi đã chốt (nút Câu tiếp theo đang focus thì để nút tự xử lý, tránh nhảy hai câu)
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

  // Phím tắt: 1–3 chốt, P tạm dừng (Esc tiếp tục)
  useEffect(() => {
    if (phase !== "deciding") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const v = VERDICTS.find((x) => x.key === e.key);
      if (v && !paused) {
        e.preventDefault();
        decide(v.id);
      } else if (e.key.toUpperCase() === "P" || (e.key === "Escape" && paused)) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, paused, decide, togglePause]);

  if (phase === "lobby") return <ValuationLobby best={best} onStart={() => begin(pickRun(readSeen()))} />;
  if (phase === "summary") {
    return (
      <ValuationSummary
        results={results} score={score} bonus={practice ? 0 : COMPLETION_BONUS} practice={practice}
        best={best} newRecord={saved?.newRecord ?? false}
        onNewRun={() => begin(pickRun(readSeen()))} onReplay={() => begin(reshuffleRun(run), true)}
        receipt={<SeedReceipt receipt={receipt} className="mt-2" />}
      />
    );
  }
  if (!c) return null;

  const result = phase === "result" ? results[results.length - 1] : undefined;
  // Đã chốt: cân xoay về đáp án đúng (kể cả khi chọn sai hay hết giờ); đang chọn: nghiêng thử theo nút đang rê chuột
  const lean = result ? c.correctVerdict : preview;
  const seconds = Math.ceil(remainingMs / 1000);
  // Combo: số câu đúng liên tiếp tính tới câu vừa chốt
  let streak = 0;
  for (let i = results.length - 1; i >= 0 && results[i].correct; i -= 1) streak += 1;
  return (
    <div className={cx("flex flex-col gap-3", phase === "deciding" && "pb-20 lg:pb-0")}>
      <ValuationHud
        walletBalance={wallet?.balance ?? null} score={score} index={index} results={results} streak={streak} remainingMs={remainingMs} totalMs={TOTAL_MS}
        timerState={phase === "deciding" ? "running" : "stopped"} paused={paused} canPause={phase === "deciding"} onPause={togglePause}
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[58fr_42fr] lg:gap-4">
        <div key={`${index}-${c.id}`} className="relative">
          <CompanyCard c={c} hidden={paused} />
          {paused && (
            <div className="absolute inset-0 z-20 grid place-items-center rounded-xl bg-bg/70 backdrop-blur-sm">
              <div className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                <p className="m-0 text-sm text-muted">Số liệu được che lại. Còn {seconds} giây.</p>
                <button type="button" onClick={togglePause} autoFocus className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos hover:bg-pos-hover">
                  <Play className="size-4" aria-hidden /> Tiếp tục (P)
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <LiveScale lean={lean} locked={!!result} idle={phase === "deciding" && !preview && !paused} />
          {/* Đã chốt: nút khóa giữ chỗ (bảng chơi không nhảy), kết quả hiện trong popup */}
          <VerdictButtons locked={paused || !!result} chosen={result?.choice ?? null} onChoose={decide} onPreview={setPreview} />
          {result && <VerdictPanel key={c.id} result={result} index={index} total={ROUNDS} isLast={index + 1 >= ROUNDS} onNext={next} />}
        </div>
      </div>
      {/* Điện thoại: thẻ doanh nghiệp dài nên HUD trôi mất; thanh 3 nút dính đáy, đồng hồ nhỏ nổi ngay trên */}
      {phase === "deciding" && <VerdictDock locked={paused} onChoose={decide} />}
      {phase === "deciding" && (
        <div aria-hidden className={cx(
          "fixed bottom-20 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border bg-raised/95 px-3 py-2 font-mono text-sm font-bold tabular-nums shadow-lg backdrop-blur lg:hidden",
          paused ? "border-line text-faint" : seconds <= WARN_SECONDS ? "border-neg text-neg" : "border-pos-dim text-pos",
        )}>
          <Clock3 className="size-4" />{seconds}s
        </div>
      )}
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Doanh nghiệp hư cấu, số liệu dựng để luyện đọc chỉ số định giá; không phải doanh nghiệp thật, không phải khuyến nghị mua bán.
      </p>
    </div>
  );
}
