"use client";

// La Bàn Dòng Tiền (#103): mở đầu -> bốn pha (đọc tin, đặt 10 đồng xu, chốt, kim quay, điểm của pha) -> tổng kết. Server
// (wyckoff/compass_game.py) bốc tin nóng, giữ lợi suất, chấm điểm và ghi thưởng; trình duyệt chỉ gửi chỗ đặt xu
// (docs/games.md#la-bàn-dòng-tiền). Phím 1 tới 6 đặt xu, giữ Shift để lấy lại, Enter để chốt.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, getCompass, placeCompass, startCompass } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { refreshSeedWallet } from "@/lib/games/arcade";
import { CAP, COINS, NO_COINS, PHASES, freeCoins, groupOfKey, putCoin, type Coins, type CompassHome, type CompassPlaced, type CompassRun, type GroupId } from "@/lib/games/compass";
import { NewsCards, RoundResult } from "./Briefing";
import { Compass } from "./Compass";
import { CompassLobby, Disclaimer } from "./CompassLobby";
import { CompassSummary } from "./CompassSummary";
import { PhaseStrip } from "./PhaseStrip";
import { LINK, PRIMARY, calm } from "./styles";

type Stage = "lobby" | "place" | "spin" | "done" | "summary";
const SPIN_MS = 1500;
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Không kết nối được máy chủ, thử lại sau.");

export function CompassGame() {
  const [stage, setStage] = useState<Stage>("lobby");
  const [home, setHome] = useState<CompassHome | null>(null);
  // Đang đặt xu: `run.round` pha đã chốt, `run.news` là pha đang chơi. Đang xem kết quả: pha vừa chốt là dòng cuối `run.history`
  const [run, setRun] = useState<CompassRun | CompassPlaced | null>(null);
  const [coins, setCoins] = useState<Coins>(NO_COINS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const actions = useRef<HTMLDivElement>(null);

  const loadHome = useCallback((signal?: AbortSignal) =>
    getCompass(signal).then((h) => {
      setHome(h);
      setError(null);
      return h;
    }).catch((e) => {
      if (!signal?.aborted) setError(message(e));
      return null;
    }), []);

  useEffect(() => {
    const ctl = new AbortController();
    void loadHome(ctl.signal);
    return () => ctl.abort();
  }, [loadHome]);

  const enter = useCallback((r: CompassRun) => {
    setRun(r);
    setCoins(r.coins);
    setError(null);
    setStage("place");
  }, []);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      enter(await startCompass());
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const put = useCallback((id: GroupId, step: 1 | -1) => setCoins((c) => putCoin(c, id, step)), []);

  const lock = useCallback(async () => {
    if (stage !== "place" || busy || !run || freeCoins(coins)) return;
    setBusy(true);
    setError(null);
    try {
      const next = await placeCompass(run.id, run.round + 1, coins);
      setRun(next);
      setStage("spin");
      if (next.finished) void refreshSeedWallet();     // ví Hạt Mầm, Giọt Sương ở thanh trên cùng
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Pha đã chốt ở tab khác: tải lại ván đang dở
        const h = await loadHome();
        if (h?.active) enter(h.active);
        else setStage("lobby");
        setError(h?.active ? "Pha này đã chốt ở nơi khác, ván đã được tải lại." : "Ván này đã kết thúc ở nơi khác.");
      } else setError(`${message(e)} Bấm Chốt để thử lại.`);
    } finally {
      setBusy(false);
    }
  }, [stage, busy, run, coins, loadHome, enter]);

  useEffect(() => {
    if (stage !== "spin") return;
    const id = window.setTimeout(() => setStage("done"), calm() ? 0 : SPIN_MS);
    return () => window.clearTimeout(id);
  }, [stage]);

  // Vào pha mới hoặc có kết quả. Hai cột: chỉ cuộn khi dải bốn pha hoặc nút chính bị khuất. Một cột: pha mới về đầu trang để đọc tin, có kết
  // quả thì đưa la bàn lên đầu màn hình. Có kết quả thì con trỏ ở nút đi tiếp (Enter là sang pha).
  const phase = run?.round;
  useEffect(() => {
    const box = play.current, bar = actions.current;
    if (!box || !bar || (stage !== "place" && stage !== "done")) return;
    const done = stage === "done", wide = box.clientWidth >= 860;
    if (done) nextButton.current?.focus({ preventScroll: true });
    if (!wide && !done) window.scrollTo({ top: 0 });
    else if (!wide || box.getBoundingClientRect().top < 104 || bar.getBoundingClientRect().bottom > window.innerHeight) {
      box.scrollIntoView({ block: "start", behavior: done && !calm() ? "smooth" : "auto" });
    }
  }, [stage, phase]);

  // Layout effect: bộ nghe phím đổi cùng lúc bàn chơi mở khóa, phím bấm ngay lúc đó không rơi
  useLayoutEffect(() => {
    if (stage !== "place") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || el?.closest?.("input, textarea, select, [role=dialog]")) return;
      const id = groupOfKey(e.code);
      if (id) {
        e.preventDefault();
        put(id, e.shiftKey ? -1 : 1);
      } else if (e.key === "Enter" && !e.repeat && !el?.closest?.("button, a, summary")) {
        e.preventDefault();
        void lock();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, put, lock]);

  if (stage === "lobby" || !run) {
    return <CompassLobby home={home} busy={busy} error={error} onRetry={() => void loadHome()} onStart={() => void start()} onResume={() => home?.active && enter(home.active)} />;
  }
  if (stage === "summary" && run.finished && "dew" in run) return <CompassSummary run={run} busy={busy} error={error} onAgain={() => void start()} />;

  const last = run.history[run.history.length - 1] ?? null, placing = stage === "place", done = stage === "done";
  const round = placing ? run.round : run.round - 1, left = freeCoins(coins);
  // Lúc kim quay vẫn giữ thẻ tin của pha vừa chốt, chưa lộ kết quả
  const news = placing ? run.news : last;
  const go = () => {
    if (!run.finished) return enter(run);
    setStage("summary");
    window.scrollTo({ top: 0 });
  };
  return (
    <div ref={play} className="@container mx-auto w-full max-w-[1240px] scroll-mt-4 xl:scroll-mt-[120px]">
      <div className="grid gap-3 @min-[860px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @min-[860px]:gap-x-[22px]">
        <div className="@min-[860px]:col-span-2"><PhaseStrip round={round} scores={run.history.slice(0, done ? undefined : round).map((r) => r.score)} /></div>
        <Compass mode={placing ? "place" : done ? "done" : "spin"} coins={coins} aim={last?.top[0] ?? null} result={placing ? null : last} onPut={put}
          className="-mx-2 h-[446px] @min-[600px]:mx-0 @min-[600px]:h-[clamp(510px,calc(100dvh-380px),620px)] @min-[860px]:row-start-2 @min-[860px]:h-[clamp(510px,calc(100dvh-260px),640px)] @max-[859px]:order-2" />
        <div className="contents @min-[860px]:row-start-2 @min-[860px]:grid @min-[860px]:grid-rows-[1fr_auto] @min-[860px]:gap-3">
          <div aria-live="polite" className={done ? "@max-[859px]:order-3" : "@max-[859px]:order-1"}>
            {done && last ? <RoundResult r={last} /> : news && <NewsCards news={news} before={run.history[round - 1] ?? null} />}
          </div>
          <div ref={actions} className="sticky bottom-0 z-10 -mx-4 bg-bg/95 pt-1 pr-[calc(var(--spacing-support)+1rem)] pb-3 pl-4 backdrop-blur-sm @min-[860px]:static @min-[860px]:mx-0 @min-[860px]:bg-transparent @min-[860px]:p-0 @min-[860px]:backdrop-blur-none @min-[860px]:max-[1399px]:pr-support @max-[859px]:order-4">
            {error && <p role="alert" className="m-0 pb-1 text-[15px] text-neg">{error}</p>}
            {done ? (
              <button ref={nextButton} type="button" onClick={go} className={`${PRIMARY} w-full`}>{run.finished ? "Xem tổng kết" : `Sang ${PHASES[run.round]}`}</button>
            ) : (
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-1 @min-[860px]:grid-cols-1">
                <div className="flex items-center justify-between gap-2.5 text-sm text-muted">
                  <span className="tabular-nums @max-[859px]:hidden">Mỗi xu là 10% vốn, tối đa {fmtInt(CAP)} xu một nhóm</span>
                  <button type="button" onClick={() => setCoins(NO_COINS)} disabled={!placing || busy || left === COINS} className={LINK}>Thu hết xu</button>
                </div>
                <button type="button" onClick={() => void lock()} disabled={!placing || busy || left > 0} className={`${PRIMARY} w-full px-3 tabular-nums`}>
                  {!placing || busy ? "Tiền đang chảy…" : left ? `Còn ${fmtInt(left)} xu chưa đặt` : "Chốt"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <Disclaimer className="m-0 mt-3 text-[13px] text-muted @max-[859px]:pr-support" />
    </div>
  );
}
