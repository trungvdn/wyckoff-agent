"use client";

// Bắt Nhịp Sóng Wyckoff (#103): sảnh chờ -> 5 ván (chọn trong 20 giây, tua 15 nến, kết quả) -> hoàn thành. Mỗi lượt
// xin 5 kịch bản biểu đồ thật chưa chơi từ API (danh sách đã chơi, kỷ lục lưu localStorage); server chưa có ngân hàng
// hoặc lỗi mạng thì dùng kịch bản tổng hợp đi kèm (docs/games.md). Luật: đúng +10 Hạt Mầm và chuỗi thắng +1; sai hoặc hết giờ
// không trừ điểm, chuỗi về 0. Điểm và chuỗi chỉ cập nhật khi tua xong để HUD không lộ đáp án trong lúc tua.
import { Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { getReplayRound } from "@/lib/api";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import {
  POINTS_PER_WIN, REPLAY_STEP_MS, ROUND_SECONDS, ROUNDS, markSeen, pickRound, readBest, readSeen, reshuffle, saveBest,
  type ReplayAction, type ReplayScenario, type RoundResult,
} from "@/lib/games/replay";
import { ACTION_KEYS, ReplayActions } from "./ReplayActions";
import { ReplayChart } from "./ReplayChart";
import { ReplayGuide } from "./ReplayGuide";
import { ReplayHud } from "./ReplayHud";
import { ReplayLobby } from "./ReplayLobby";
import { ReplayResult } from "./ReplayResult";
import { ReplayVictory } from "./ReplayVictory";

type Phase = "lobby" | "deciding" | "replaying" | "result" | "summary";
/** real: biểu đồ thật từ API; demo: kịch bản tổng hợp đi kèm */
type Source = "real" | "demo";

/** 5 kịch bản cho lượt mới: biểu đồ thật chưa chơi, không có thì kịch bản tổng hợp. */
async function loadRound(): Promise<{ list: ReplayScenario[]; source: Source }> {
  try {
    const r = await getReplayRound(readSeen());
    if (r.source === "real" && r.scenarios.length >= ROUNDS) {
      markSeen(r.scenarios.map((x) => x.id));
      return { list: r.scenarios, source: "real" };
    }
  } catch {
    // Lỗi mạng, API cũ: vẫn chơi được bằng kịch bản tổng hợp
  }
  return { list: pickRound(), source: "demo" };
}

const noSubscribe = () => () => {};
const TICK_MS = 100;
const FULL_MS = ROUND_SECONDS * 1000;

export function ReplayGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [rounds, setRounds] = useState<ReplayScenario[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lostStreak, setLostStreak] = useState(false);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [pending, setPending] = useState<RoundResult | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [remainingMs, setRemainingMs] = useState(FULL_MS);
  const [paused, setPaused] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [source, setSource] = useState<Source>("real");
  const [loading, setLoading] = useState(false);
  // Kỷ lục: đọc localStorage khi vẽ ở trình duyệt (máy chủ vẽ 0), sau mỗi lượt lấy giá trị vừa lưu
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  // Ví Hạt Mầm chung (#103): mã ván, chơi lại bộ đã biết đáp án thì không cộng
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const playRef = useRef({ id: "", practice: false });
  const best = saved?.best ?? stored;

  // Nguồn sự thật cho các callback hẹn giờ (không phụ thuộc closure của lần vẽ)
  const remainingRef = useRef(FULL_MS);
  const streakRef = useRef(0);
  const guidePausedRef = useRef(false);
  const scenario = rounds[index] as ReplayScenario | undefined;

  const begin = (list: ReplayScenario[], practice = false) => {
    playRef.current = { id: newPlayRef(), practice };
    setReceipt(null);
    setRounds(list);
    setIndex(0);
    setScore(0);
    setStreak(0);
    streakRef.current = 0;
    setBestStreak(0);
    setLostStreak(false);
    setResults([]);
    setPending(null);
    setRevealed(0);
    remainingRef.current = FULL_MS;
    setRemainingMs(FULL_MS);
    setPaused(false);
    setSaved(null);
    setPhase("deciding");
  };

  const newRun = async () => {
    if (loading) return;
    setLoading(true);
    const { list, source: from } = await loadRound();
    setSource(from);
    setLoading(false);
    begin(list);
  };

  const decide = useCallback((choice: ReplayAction | null) => {
    if (phase !== "deciding" || !scenario || (paused && choice !== null)) return;
    setPending({ scenario, choice, correct: choice === scenario.correctAction, usedMs: FULL_MS - remainingRef.current });
    setRevealed(0);
    setPhase("replaying");
  }, [phase, scenario, paused]);
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });

  // Đồng hồ: đếm theo mốc hết giờ, mỗi 100 ms; tạm dừng giữ lại thời gian còn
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

  // Tua nến mỗi 150 ms; xong thì công bố kết quả và cập nhật điểm, chuỗi
  useEffect(() => {
    if (phase !== "replaying" || !scenario || !pending) return;
    const total = scenario.futureCandles.length;
    let shown = 0;
    const id = window.setInterval(() => {
      shown += 1;
      setRevealed(shown);
      if (shown < total) return;
      window.clearInterval(id);
      const before = streakRef.current;
      const after = pending.correct ? before + 1 : 0;
      streakRef.current = after;
      setStreak(after);
      setBestStreak((b) => Math.max(b, after));
      setLostStreak(!pending.correct && before > 0);
      if (pending.correct) setScore((s) => s + POINTS_PER_WIN);
      setResults((r) => [...r, pending]);
      setPhase("result");
    }, REPLAY_STEP_MS);
    return () => window.clearInterval(id);
  }, [phase, scenario, pending]);

  const next = () => {
    if (index + 1 >= ROUNDS) {
      const before = readBest();
      setSaved({ best: saveBest(score), newRecord: score > before && score > 0 });
      const wins = results.filter((r) => r.correct).length;
      const { id, practice } = playRef.current;
      setReceipt("pending");
      void reportPlay({ game: "replay", ref: id, score, won: wins >= 3, seeds: practice ? 0 : score, detail: { wins, practice } })
        .then((r) => setReceipt(r == null ? "error" : practice ? "practice" : r));
      setPhase("summary");
      return;
    }
    setIndex((i) => i + 1);
    setPending(null);
    setRevealed(0);
    remainingRef.current = FULL_MS;
    setRemainingMs(FULL_MS);
    setPhase("deciding");
  };

  const togglePause = useCallback(() => {
    if (phase !== "deciding") return;
    guidePausedRef.current = false;
    setPaused((p) => !p);
  }, [phase]);

  const openGuide = useCallback(() => {
    if (phase === "deciding" && !paused) {
      guidePausedRef.current = true;
      setPaused(true);
    }
    setGuideOpen(true);
  }, [phase, paused]);
  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    if (guidePausedRef.current) {
      guidePausedRef.current = false;
      setPaused(false);
    }
  }, []);

  // Rời tab trong lúc chọn: tự tạm dừng
  useEffect(() => {
    if (phase !== "deciding") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [phase]);

  // Phím tắt trong ván: 1, 2, 3 chọn; P tạm dừng; H hoặc ? hướng dẫn; Esc tiếp tục
  useEffect(() => {
    if (phase === "lobby" || phase === "summary" || guideOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (phase === "deciding" && !paused && ACTION_KEYS[e.key]) {
        e.preventDefault();
        decide(ACTION_KEYS[e.key]);
      } else if (k === "p" || (k === "escape" && paused)) {
        e.preventDefault();
        togglePause();
      } else if (k === "h" || k === "?") {
        e.preventDefault();
        openGuide();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, paused, guideOpen, decide, togglePause, openGuide]);

  const guide = guideOpen ? <ReplayGuide onClose={closeGuide} /> : null;

  if (phase === "lobby") return <ReplayLobby best={best} loading={loading} onStart={newRun} />;
  if (phase === "summary") {
    return (
      <ReplayVictory
        results={results} score={score} best={best} newRecord={saved?.newRecord ?? false} bestStreak={bestStreak}
        loading={loading} onNewRun={newRun} onReplay={() => begin(reshuffle(rounds), true)}
        receipt={<SeedReceipt receipt={receipt} />}
      />
    );
  }
  if (!scenario) return null;

  const decided = phase !== "deciding";
  const choice = pending?.choice ?? null;
  const result = phase === "result" ? results[results.length - 1] : undefined;
  const shownTo = scenario.initialCandles.length + revealed;
  return (
    <div className="flex flex-col gap-3">
      {/* Desktop (lg): biểu đồ chiếm cột trái, bảng điều khiển (trạng thái, đồng hồ, nút chọn, kết quả) ở cột phải cùng chiều cao.
          Điện thoại: xếp dọc HUD, biểu đồ, nút chọn / kết quả. */}
      <div className="grid gap-3 lg:h-[clamp(540px,calc(100dvh-230px),780px)] lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_minmax(0,1fr)]">
      <ReplayHud
        className="lg:col-start-2 lg:row-start-1"
        score={score} streak={streak} index={index} results={results} remainingMs={remainingMs}
        timerState={decided ? "stopped" : "running"} paused={paused} canPause={phase === "deciding"}
        onPause={togglePause} onGuide={openGuide}
      />

      {/* Khu vực biểu đồ: đổi ván thì dựng lại khung với hiệu ứng vào */}
      <section key={`${index}-${scenario.id}`} aria-label="Biểu đồ của ván" className="relative animate-game-rise overflow-hidden rounded-xl lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex lg:min-h-0 lg:flex-col border border-line bg-linear-to-b from-surface to-sunken shadow-[inset_0_1px_0_var(--color-glass-edge)]">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            {/* Mã và phiên thật chỉ hiện sau khi công bố kết quả */}
            <span className={cx("rounded px-1.5 py-0.5 font-mono font-semibold", phase === "result" && scenario.symbol ? "bg-game-accent/15 text-game-accent" : "bg-raised text-fg-2")}>
              {phase === "result" && scenario.symbol ? `${scenario.symbol} · ${scenario.decisionDate}` : source === "real" ? "Mã ẩn danh" : "Mã mô phỏng"}
            </span>
            <span className="tabular-nums">Nến ngày · Phiên 1–{shownTo}</span>
          </div>
          <div className="hidden items-center gap-3 text-xs text-muted md:flex">
            <span className="flex items-center gap-1.5"><span aria-hidden className="w-4 border-t border-dashed border-event" />Hỗ trợ, kháng cự</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-1 rounded-sm bg-game-accent/70" />Phiên ra quyết định</span>
          </div>
          <div className="lg:hidden"><StatusPill phase={phase} revealed={revealed} total={scenario.futureCandles.length} paused={paused} /></div>
        </div>
        <div className="relative h-[clamp(240px,calc(100dvh-480px),620px)] px-1 pt-1 sm:h-[clamp(280px,calc(100dvh-460px),620px)] lg:h-auto lg:min-h-0 lg:flex-1">
          <ReplayChart scenario={scenario} revealed={revealed} decided={decided} />
          {paused && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-bg/80 backdrop-blur-md">
              <div className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                <p className="m-0 text-sm text-muted">Biểu đồ được che lại trong lúc tạm dừng. Còn {Math.ceil(remainingMs / 1000)} giây.</p>
                <button type="button" onClick={togglePause} autoFocus className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos hover:bg-pos-hover">
                  <Play className="size-4" aria-hidden /> Tiếp tục (P)
                </button>
              </div>
            </div>
          )}
        </div>
        <p className={cx("m-0 border-t border-line px-3 py-2 text-[13px] leading-relaxed text-fg-2 sm:block sm:px-4", phase === "deciding" && "hidden")}>
          {phase === "deciding"
            ? "Phiên 35 là phiên hiện tại. Đọc giá và khối lượng ở biên vùng rồi chọn hành động phù hợp."
            : phase === "replaying"
              ? "Đang tua các phiên tiếp theo: theo dõi giá và khối lượng phản ứng ra sao."
              : "Đường chấm xanh là giá đóng cửa lúc bạn quyết định; so với giá cuối để thấy diễn biến thực tế."}
        </p>
      </section>

      <div className="flex flex-col gap-2 lg:col-start-2 lg:row-start-2 lg:min-h-0">
        {!result && (
          <div className="hidden lg:flex">
            <StatusPill phase={phase} revealed={revealed} total={scenario.futureCandles.length} paused={paused} />
          </div>
        )}
        {result ? (
          <ReplayResult result={result} streak={streak} lostStreak={lostStreak} isLast={index + 1 >= ROUNDS} onNext={next} />
        ) : (
          <ReplayActions choice={choice} locked={decided || paused} replaying={phase === "replaying"} onChoose={(a) => decide(a)} />
        )}
      </div>
      </div>
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        {source === "real"
          ? "Biểu đồ thật trong quá khứ, giá đã điều chỉnh, để luyện đọc mẫu hình Wyckoff; không phải khuyến nghị mua bán."
          : "Dữ liệu mô phỏng để luyện đọc mẫu hình Wyckoff, không phải khuyến nghị mua bán."}
      </p>
      {guide}
    </div>
  );
}

function StatusPill({ phase, revealed, total, paused }: { phase: Phase; revealed: number; total: number; paused: boolean }) {
  const [text, tone, dot] = paused
    ? ["Tạm dừng", "text-muted", "bg-faint"]
    : phase === "deciding"
      ? ["Chờ quyết định", "text-pos", "bg-pos"]
      : phase === "replaying"
        ? [`Đang tua ${revealed}/${total}`, "text-game-accent", "bg-game-accent"]
        : ["Đã công bố", "text-fg-2", "bg-fg-2"];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 py-0.5 text-xs font-semibold tabular-nums", tone)} role="status">
      <span aria-hidden className={cx("size-1.5 rounded-full", dot)} />
      {text}
    </span>
  );
}
