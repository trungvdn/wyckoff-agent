"use client";

// Vòng Quay Khủng Hoảng (#103): sảnh chờ -> 8 quý (đọc tin, đoán pha, chia vốn, có thể gặp cú sốc, kim quay, kết quả) -> tổng
// kết. Server (wyckoff/cycle_game.py) giữ chuỗi sự kiện, cú sốc và lợi suất, tự tính NAV và giờ của cú sốc, ghi Hạt Mầm khi
// hết ván; trình duyệt chỉ gửi pha đoán, tỷ trọng, lựa chọn và hiển thị (docs/games.md#vòng-quay-khủng-hoảng).
import { MotionConfig } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { ApiError, allocateCycle, getCycle, resolveCycleShock, startCycle } from "@/lib/api";
import { refreshSeedWallet } from "@/lib/games/arcade";
import { EQUAL_WEIGHTS, type CycleHome, type CycleNews, type CycleRun, type PhaseId, type ShockChoice, type Weights } from "@/lib/games/cycle";
import { CycleHud } from "./CycleHud";
import { CycleLobby } from "./CycleLobby";
import { CycleSummary } from "./CycleSummary";
import { CycleWheel, SPIN_MS } from "./CycleWheel";
import { FundTowers } from "./FundTowers";
import { NewsPanel, ResultPanel } from "./NewsPanel";
import { ShockDialog } from "./ShockDialog";

type Stage = "lobby" | "play" | "spin" | "result" | "summary";

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Không kết nối được máy chủ, thử lại sau.");
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function CycleGame() {
  const [stage, setStage] = useState<Stage>("lobby");
  const [home, setHome] = useState<CycleHome | null>(null);
  const [run, setRun] = useState<CycleRun | null>(null);
  // Bản tin của quý đang chơi: chốt xong server đã trả bản tin quý sau, nên giữ riêng tới khi bấm sang quý
  const [news, setNews] = useState<CycleNews | null>(null);
  const [weights, setWeights] = useState<Weights>(EQUAL_WEIGHTS);
  const [guess, setGuess] = useState<PhaseId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seedsTotal, setSeedsTotal] = useState<number | null>(null);
  const wheel = useRef<HTMLDivElement>(null);

  const loadHome = async (signal?: AbortSignal) => {
    const h = await getCycle(signal);
    setHome(h);
    return h;
  };

  useEffect(() => {
    const ctl = new AbortController();
    getCycle(ctl.signal).then(setHome, (e) => {
      if (!ctl.signal.aborted) setError(message(e));
    });
    return () => ctl.abort();
  }, []);

  // Sang quý mới hoặc sang màn khác thì về đầu trang; lúc quay thì đưa vòng quay vào giữa màn hình điện thoại
  useEffect(() => {
    if (stage === "result") return;
    const behavior = calm() ? "auto" : "smooth";
    if (stage === "spin") {
      if (window.innerWidth < 1024) wheel.current?.scrollIntoView({ block: "center", behavior });
    } else window.scrollTo({ top: 0, behavior });
  }, [stage]);

  useEffect(() => {
    if (stage !== "spin") return;
    const id = window.setTimeout(() => setStage("result"), calm() ? 0 : SPIN_MS);
    return () => window.clearTimeout(id);
  }, [stage]);

  const enter = (r: CycleRun) => {
    setRun(r);
    setNews(r.news);
    setWeights(r.weights);
    setGuess(r.shock?.guess ?? null);
    setError(null);
    setStage(r.finished ? "summary" : "play");
  };

  const retryHome = () => {
    setError(null);
    loadHome().catch((e) => setError(message(e)));
  };

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      setSeedsTotal(null);
      enter(await startCycle());
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  /** Gửi một bước của quý: chốt tỷ trọng, hoặc cách xử lý cú sốc. Chưa có kết quả (gặp cú sốc) thì ở lại bàn chơi. */
  const send = async (call: () => Promise<CycleRun>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await call();
      setRun(next);
      setWeights(next.weights);
      if (next.shock) return;
      if (next.seeds_total != null) setSeedsTotal(next.seeds_total);
      if (next.finished) void refreshSeedWallet();     // ví Hạt Mầm, Giọt Sương ở thanh trên cùng
      setStage("spin");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Quý đã chốt ở tab khác: tải lại ván đang dở
        const h = await loadHome().catch(() => null);
        if (h?.active) enter(h.active);
        else setStage("lobby");
      }
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  if (stage === "lobby" || !run || (stage !== "summary" && !news)) {
    return <CycleLobby home={home} busy={busy} error={error} onRetry={retryHome} onStart={start} onResume={() => home?.active && enter(home.active)} />;
  }
  if (stage === "summary" && run.finished) {
    return <CycleSummary run={run} seedsTotal={seedsTotal} busy={busy} error={error} onNew={start} />;
  }

  const last = run.history[run.history.length - 1];
  const done = stage === "result" && last ? last : null;
  const settled = stage !== "play";
  const current = news?.quarter ?? run.quarters;
  const next = () => {
    if (!done) {
      void send(() => allocateCycle(run.id, current, weights, guess));
    } else if (run.finished) {
      setStage("summary");
      loadHome().catch(() => {});
    } else {
      setNews(run.news);
      setGuess(null);
      setStage("play");
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-3">
        <CycleHud run={run} shown={stage === "spin" ? run.history.slice(0, -1) : run.history} current={current} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="lg:col-start-2">
            {done ? <ResultPanel key={done.quarter} q={done} /> : news && <NewsPanel news={news} />}
          </div>
          <div ref={wheel} className="grid lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <CycleWheel stage={stage === "result" || stage === "spin" ? stage : "play"} history={run.history} guess={guess} onGuess={setGuess} />
          </div>
          <div className="flex lg:col-start-2">
            <FundTowers weights={weights} onChange={setWeights} locked={settled || busy || !!run.shock} busy={busy || stage === "spin"} result={done}
              label={done ? (run.finished ? "Xem tổng kết" : `Sang quý ${done.quarter + 1}`) : `Chốt quý ${current}`} error={run.shock ? null : error} onNext={next} />
          </div>
        </div>
        <button type="button" onClick={() => { setStage("lobby"); loadHome().catch(() => {}); }}
          className="mx-auto min-h-11 cursor-pointer px-3 text-[13px] text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">
          Về sảnh (ván được giữ lại)
        </button>
        {run.shock && !settled && (
          <ShockDialog shock={run.shock} busy={busy} error={error}
            onChoose={(c: ShockChoice) => { if (!busy) void send(() => resolveCycleShock(run.id, current, c)); }} />
        )}
      </div>
    </MotionConfig>
  );
}
