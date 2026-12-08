"use client";

// Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất (#103): Briefing (chọn kịch bản) -> 6 quý (biến cố, 3 quyết định trong 45 giây,
// 3 thanh chỉ số nhảy theo lò xo, bảng tác động) -> Debriefing. Chạy hết ở trình duyệt trên mô hình tất định
// (lib/games/governor.ts, biến cố ở governorEvents.ts). Luật: quý kết thúc với cả 3 chỉ số an toàn +5 Hạt Mầm, an toàn đủ
// 6 quý +20 và danh hiệu Thống Đốc Bản Lĩnh; Hạt Mầm gửi lên ví chung khi xong (`reportPlay`, tối đa 50 mỗi ván). Chơi lại
// ngay kịch bản khủng hoảng vừa chơi (đã biết đáp án) không cộng Hạt Mầm. docs/games.md#thống-đốc-ngân-hàng.
import { MotionConfig } from "framer-motion";
import { Clock3, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { newPlayRef, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import {
  POLICIES, QUARTERS, QUARTER_SECONDS, WARN_SECONDS, afterShock, allSafe, makeRun, markSeen, readBest, readSeen, resolveQuarter, saveBest,
  totalSeeds, type Mode, type QuarterResult, type Run,
} from "@/lib/games/governor";
import type { Macro, Policy } from "@/lib/games/governorEvents";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { EventCard } from "./EventCard";
import { GovernorBriefing } from "./GovernorBriefing";
import { GovernorDebrief } from "./GovernorDebrief";
import { GovernorHud } from "./GovernorHud";
import { ImpactPanel } from "./ImpactPanel";
import { MacroGauges } from "./MacroGauges";
import { PolicyButtons, PolicyDock } from "./PolicyButtons";

type Phase = "briefing" | "deciding" | "result" | "debrief";

const noSubscribe = () => () => {};
const TICK_MS = 100;
const TOTAL_MS = QUARTER_SECONDS * 1000;

export function GovernorGame() {
  return (
    <MotionConfig reducedMotion="user">
      <GovernorFlow />
    </MotionConfig>
  );
}

function GovernorFlow() {
  const [phase, setPhase] = useState<Phase>("briefing");
  const [mode, setMode] = useState<Mode>("random");
  const [run, setRun] = useState<Run | null>(null);
  const [index, setIndex] = useState(0);
  const [macro, setMacro] = useState<Macro | null>(null);
  const [rate, setRate] = useState(0);
  const [results, setResults] = useState<QuarterResult[]>([]);
  const [remainingMs, setRemainingMs] = useState(TOTAL_MS);
  const [paused, setPaused] = useState(false);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const best = saved?.best ?? stored;
  const wallet = useSeedWallet();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const playRef = useRef({ id: "", practice: false });
  const remainingRef = useRef(TOTAL_MS);
  // Quý đã chốt (theo index): bấm đúng lúc hết giờ không ghi kết quả hai lần
  const answeredRef = useRef(-1);
  const gaugesRef = useRef<HTMLDivElement>(null);
  const event = run?.events[index];

  const openQuarter = () => {
    remainingRef.current = TOTAL_MS;
    setRemainingMs(TOTAL_MS);
    setPaused(false);
    setPhase("deciding");
  };

  const begin = (r: Run, practice = false) => {
    playRef.current = { id: newPlayRef(), practice };
    if (r.mode === "random") markSeen(r.events.map((e) => e.id));
    answeredRef.current = -1;
    setRun(r);
    setIndex(0);
    setMacro(r.start);
    setRate(r.startRate);
    setResults([]);
    setSaved(null);
    setReceipt(null);
    openQuarter();
    window.scrollTo({ top: 0 });
  };

  const decide = useCallback((choice: Policy | null) => {
    if (phase !== "deciding" || !event || !macro || (paused && choice !== null) || answeredRef.current === index) return;
    answeredRef.current = index;
    const r = resolveQuarter(macro, rate, event, choice);
    setResults((rs) => [...rs, r]);
    setMacro(r.after);
    setRate(r.rate);
    setPhase("result");
  }, [phase, event, macro, rate, paused, index]);
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });

  // Đồng hồ theo mốc hết giờ, mỗi 100 ms; tạm dừng giữ lại thời gian còn; hết giờ tính là Giữ nguyên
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
    if (index + 1 >= QUARTERS) {
      const { id, practice } = playRef.current;
      const seeds = practice ? 0 : totalSeeds(results);
      const before = readBest();
      setSaved({ best: practice ? before : saveBest(seeds), newRecord: !practice && seeds > before });
      setReceipt("pending");
      const safe = results.filter((r) => r.safe).length;
      void reportPlay({
        game: "governor", ref: id, score: seeds, won: allSafe(results), seeds,
        detail: { mode: run.mode, safe, optimal: results.filter((r) => r.optimal).length, practice },
      }).then((r) => setReceipt(r == null ? "error" : practice ? "practice" : r));
      setPhase("debrief");
      window.scrollTo({ top: 0 });
      return;
    }
    setIndex((i) => i + 1);
    openQuarter();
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

  // Enter sang quý sau khi đã chốt (nút đang focus thì để nút tự xử lý, tránh nhảy hai quý)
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

  // Màn hẹp: chốt xong thì cuộn tới bàn điều hành để thấy 3 thanh nhảy, bảng tác động nằm ngay dưới
  useEffect(() => {
    if (phase !== "result" || window.matchMedia("(min-width: 64rem)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gaugesRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [phase, index]);

  // Phím tắt: 1 tăng, 2 giữ, 3 hạ; P tạm dừng (Esc tiếp tục)
  useEffect(() => {
    if (phase !== "deciding") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const p = POLICIES.find((x) => x.key === e.key);
      if (p && !paused) {
        e.preventDefault();
        decide(p.id);
      } else if (e.key.toUpperCase() === "P" || (e.key === "Escape" && paused)) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, paused, decide, togglePause]);

  if (phase === "briefing" || !run) {
    return <GovernorBriefing mode={mode} onMode={setMode} best={best} onStart={() => begin(makeRun(mode, readSeen()))} />;
  }
  if (phase === "debrief") {
    return (
      <GovernorDebrief
        run={run} results={results} best={best} newRecord={saved?.newRecord ?? false}
        receipt={<SeedReceipt receipt={receipt} className="mt-2" />}
        // Khủng hoảng có thứ tự cố định: chơi lại ngay là đã biết đáp án, không cộng Hạt Mầm
        onReplay={() => begin(makeRun(run.mode, readSeen()), run.mode !== "random")}
        onChangeMode={() => setPhase("briefing")}
      />
    );
  }
  if (!event || !macro) {
    return (
      <div role="alert" className="game-card mx-auto flex max-w-[560px] flex-col items-center gap-3 rounded-2xl px-5 py-8 text-center">
        <p className="m-0 text-base font-bold text-fg">Chưa dựng được quý điều hành.</p>
        <p className="m-0 text-sm text-muted">Kịch bản thiếu biến cố. Quay lại màn chọn kịch bản và bắt đầu lại.</p>
        <button type="button" onClick={() => setPhase("briefing")} className="h-11 cursor-pointer rounded-lg bg-pos px-5 text-sm font-bold text-on-pos hover:bg-pos-hover">Chọn lại kịch bản</button>
      </div>
    );
  }

  const result = phase === "result" ? results[results.length - 1] : undefined;
  const seconds = Math.ceil(remainingMs / 1000);
  const runSeeds = results.reduce((s, r) => s + r.seeds, 0);
  return (
    <div className={cx("flex flex-col gap-3", phase === "deciding" && "pb-20 lg:pb-0")}>
      <GovernorHud
        runName={run.name} rateName={run.rateName} rate={rate} walletBalance={wallet?.balance ?? null} seeds={runSeeds}
        index={index} results={results} remainingMs={remainingMs} totalMs={TOTAL_MS}
        timerState={phase === "deciding" ? "running" : "stopped"} paused={paused} canPause={phase === "deciding"} onPause={togglePause}
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr] lg:gap-4">
        <div className="relative flex flex-col gap-3">
          <EventCard key={event.id} event={event} index={index} total={QUARTERS} hidden={paused} />
          <div ref={gaugesRef} className="scroll-mt-3">
          <MacroGauges value={macro} previous={result ? result.before : null}
            pressure={phase === "deciding" ? afterShock(macro, event) : null} hidden={paused} />
          </div>
          {paused && (
            <div className="absolute inset-0 z-20 grid place-items-center rounded-2xl bg-bg/70 backdrop-blur-sm">
              <div className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                <p className="m-0 text-sm text-muted">Biến cố được che lại. Còn <span className="font-mono tabular-nums">{seconds}</span> giây.</p>
                <button type="button" onClick={togglePause} autoFocus className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos hover:bg-pos-hover">
                  <Play className="size-4" aria-hidden /> Tiếp tục (P)
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {result ? (
            <ImpactPanel key={result.event.id} result={result} isLast={index + 1 >= QUARTERS} onNext={next} />
          ) : (
            <div className="hidden lg:block">
              <PolicyButtons rate={rate} locked={paused} onChoose={decide} />
            </div>
          )}
        </div>
      </div>
      {phase === "deciding" && <PolicyDock locked={paused} onChoose={decide} />}
      {phase === "deciding" && (
        <div aria-hidden className={cx(
          "fixed bottom-20 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border bg-raised/95 px-3 py-2 font-mono text-sm font-bold tabular-nums shadow-lg backdrop-blur lg:hidden",
          paused ? "border-line text-faint" : seconds <= WARN_SECONDS ? "border-neg text-neg" : "border-pos-dim text-pos",
        )}>
          <Clock3 className="size-4" />{seconds}s
        </div>
      )}
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Mô phỏng giáo dục: chỉ số thu nhỏ để thấy chiều tác động của lãi suất, không phải dự báo, không phải khuyến nghị mua bán.
      </p>
    </div>
  );
}
