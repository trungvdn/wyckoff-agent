"use client";

// Thử Thách Bản Lĩnh Vào Lệnh (#103): sảnh -> ba phiên, mỗi phiên 3 hoặc 4 nhịp (chọn một bậc giá để đặt LO, hoặc MP khớp hết
// ngay) -> kết quả phiên -> tổng kết. Server (wyckoff/order_drill.py) giữ diễn biến, khớp và ghi thưởng; trình duyệt chỉ gửi bậc
// đã chọn rồi diễn lại kết quả của nhịp (docs/games.md#thử-thách-bản-lĩnh-vào-lệnh).
import { MotionConfig } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, getOrderGame, getSeedWallet, placeOrderStep, startOrderGame } from "@/lib/api";
import { fmtPrice } from "@/lib/format";
import { setSeedWallet } from "@/lib/games/arcade";
import { goalOf, moveStep, moveText, previewOf, priceK, type OrderBeat, type OrderHome, type OrderPlaced, type OrderRun } from "@/lib/games/order";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { BellIcon, CARD, Crate, Crowd, PRIMARY, SECOND } from "./art";
import { Disclaimer, OrderLobby } from "./OrderLobby";
import { RunSummary, SessionResult } from "./OrderResults";
import { StairStage } from "./StairStage";

// pick: chọn bậc; hit: khớp ngay; move: giá đi, ai tới; bell: chuông reo; result: xong một phiên
type Phase = "lobby" | "pick" | "hit" | "move" | "bell" | "result" | "summary";
const HOLD_MS = { hit: 1000, wait: 700, move: 1500, bell: 2300 };
const CALM_MS = 700;

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Không kết nối được máy chủ, thử lại sau.");
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function OrderGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [home, setHome] = useState<OrderHome | null>(null);
  const [run, setRun] = useState<OrderRun | null>(null);
  // Nhịp đang hiển thị: đặt lệnh xong server đã trả nhịp sau, nên giữ riêng tới khi diễn xong
  const [beat, setBeat] = useState<OrderBeat | null>(null);
  const [step, setStep] = useState(-1);
  const [placed, setPlaced] = useState<OrderPlaced | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const loadHome = useCallback((signal?: AbortSignal) =>
    getOrderGame(signal).then((h) => {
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

  const enter = (r: OrderRun) => {
    setRun(r);
    setBeat(r.beat);
    setStep(-1);
    setPlaced(null);
    setError(null);
    setPhase("pick");
  };

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      enter(await startOrderGame());
      setReceipt(null);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const place = useCallback(async (choice: number | null) => {
    if (phase !== "pick" || busy || !run || !beat) return;
    setBusy(true);
    setError(null);
    try {
      const next = await placeOrderStep(run.id, run.session, beat.beat, choice);
      setRun(next);
      setPlaced(next);
      setStep(choice ?? Math.max(0, next.result.climbed - 1));
      setPhase("hit");
      if (next.finished) {
        const f = next.finished;
        setReceipt("pending");
        void getSeedWallet().then((wallet) => {
          setSeedWallet(wallet);
          setReceipt({ seeds: f.seeds, bonus: next.bonus ?? 0, capped: !!next.capped, duplicate: false, daily_plays: next.daily_plays ?? 0, dew: next.dew, dew_note: next.dew_note, wallet });
        }, () => setReceipt(null));
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Nhịp đã đặt ở tab khác: tải lại ván đang dở
        const h = await loadHome();
        if (h?.active) enter(h.active);
        else setPhase("lobby");
      }
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }, [phase, busy, run, beat, loadHome]);

  // Diễn lại nhịp vừa đặt: khớp ngay -> giá đi -> (chuông reo) -> nhịp sau hoặc kết quả phiên
  useEffect(() => {
    if (!placed || (phase !== "hit" && phase !== "move" && phase !== "bell")) return;
    const r = placed.result, over = r.rem === 0 || r.bell != null;
    const ms = phase === "hit" ? (r.now ? HOLD_MS.hit : HOLD_MS.wait) : HOLD_MS[phase];
    const id = window.setTimeout(() => {
      if (phase === "hit" && !(r.rem === 0 && !r.wait)) return setPhase("move");
      if (phase !== "bell" && r.bell) return setPhase("bell");
      if (over) {
        window.scrollTo({ top: 0 });
        return setPhase("result");
      }
      setBeat(placed.beat);
      setStep(-1);
      setPhase("pick");
    }, calm() ? CALM_MS : ms);
    return () => window.clearTimeout(id);
  }, [phase, placed]);

  // Layout effect: bộ nghe phím đổi cùng lúc bàn chơi mở khóa, phím bấm ngay lúc đó không rơi
  useLayoutEffect(() => {
    if (phase !== "pick" || !beat) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || el?.closest?.("input, textarea, select, [role=dialog]")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        setStep((s) => moveStep(beat.mission, s, e.key === "ArrowRight" ? 1 : -1));
      } else if (e.repeat) return;
      else if (e.key === "Enter" && !el?.closest?.("button, a")) {
        e.preventDefault();
        void place(step);
      } else if (e.key === "m" || e.key === "M") void place(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, beat, step, place]);

  if (phase === "lobby" || !run || !beat) {
    return (
      <MotionConfig reducedMotion="user">
        <OrderLobby home={home} busy={busy} error={error} onStart={() => void start()} onResume={() => home?.active && enter(home.active)} onRetry={() => void loadHome()} />
      </MotionConfig>
    );
  }
  if (phase === "result") {
    const review = run.reviews[run.reviews.length - 1];
    return (
      <SessionResult key={review.mission.id} review={review} last={!!run.finished} onNext={() => {
        window.scrollTo({ top: 0 });
        if (run.finished) setPhase("summary");
        else enter(run);
      }} />
    );
  }
  if (phase === "summary") {
    return <RunSummary key={run.id} run={run} busy={busy} error={error} onAgain={() => void start()} receipt={<SeedReceipt receipt={receipt} challenge className="sm:items-start" />} />;
  }

  const m = beat.mission, r = placed?.result, buy = m.side === "buy", live = phase === "pick", u = beat.a + step;
  // Khi giá đi: cầu thang vẽ ở vị trí mới, hàng của nhịp sau nếu còn cùng phiên
  const moved = phase === "move" || phase === "bell";
  const stage: OrderBeat = moved && r ? { ...(placed?.beat?.mission.id === m.id ? placed.beat : beat), beat: beat.beat, a: r.a } : beat;
  const rem = live ? beat.rem : phase === "hit" && r ? beat.rem - r.now : (r?.rem ?? 0);
  const [come, trend] = r ? moveText(m, r) : [null, ""];
  const p = previewOf(beat, u);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-3">
        <header className={`${CARD} grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 px-3.5 py-2.5 sm:px-5 lg:grid-cols-[1fr_auto_auto]`}>
          <h1 className="m-0 text-lg leading-tight font-bold text-fg sm:text-[21px]">{m.name}: {goalOf(m)}</h1>
          <ol aria-label={`Nhịp ${beat.beat} trên ${m.beats}`} className="m-0 flex list-none gap-1 p-0 sm:gap-1.5">
            {Array.from({ length: m.beats + 1 }, (_, i) => {
              const bell = i === m.beats, on = bell ? phase === "bell" : i + 1 === beat.beat && phase !== "bell";
              return (
                <li key={i} aria-current={on ? "step" : undefined}
                  className={cx("grid size-7 place-items-center rounded-lg bg-game-elev-3 text-sm font-bold tabular-nums sm:size-[34px] sm:text-base", on ? "text-fg outline-3 outline-ride-me" : "text-muted", bell && m.forced && "text-neg")}>
                  {bell ? <BellIcon className="size-5" /> : i + 1}
                </li>
              );
            })}
          </ol>
          <div role="img" aria-label={`Còn ${rem} trên ${run.crates} thùng`} className="col-span-2 flex gap-1 lg:col-span-1">
            {Array.from({ length: run.crates }, (_, i) => (
              <svg key={i} viewBox="-2 -2 28 28" className={cx("size-6 transition-opacity sm:size-7", (buy ? i >= run.crates - rem : i >= rem) && "opacity-20")}><Crate s={24} /></svg>
            ))}
          </div>
        </header>

        <section aria-label="Chợ" className={`${CARD} relative overflow-hidden bg-none! p-0`}>
          <div className="relative bg-linear-to-b from-stair-sky to-stair-sky-low">
            <div className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex justify-between sm:inset-x-[18px]">
              <Crowd side="buy" count={buy ? beat.mine : beat.them} />
              <Crowd side="sell" count={buy ? beat.them : beat.mine} />
            </div>
            <StairStage beat={stage} live={live} gone={phase === "hit" ? r?.climbed : 0} move={phase === "move" ? r?.move : 0} man={moved ? null : u} onPick={setStep} />
            {live && beat.beat === 1 && run.session === 1 && (
              <p className="pointer-events-none absolute top-[62px] left-3 z-10 m-0 max-w-[54%] rounded-xl border border-line bg-surface px-3 py-2 text-sm leading-snug font-semibold text-fg shadow-lg sm:left-[18px] sm:max-w-[330px] sm:text-base">
                Chạm một bậc giá. Bậc thấp thì rẻ nhưng phải chờ, bậc cao thì có ngay.
              </p>
            )}
            {!live && r && (
              <p key={phase} role="status" className="pointer-events-none absolute top-[27%] left-1/2 z-20 m-0 w-max max-w-[92%] -translate-x-1/2 rounded-2xl border-2 border-ride-me bg-surface px-5 py-1 text-center text-2xl leading-snug font-bold text-ride-me tabular-nums sm:text-[32px]">
                {phase === "hit" ? (r.now ? `${buy ? "Lấy" : "Bán"} ${r.now} thùng` : "Đứng chờ…")
                  : phase === "bell" && r.bell ? <>Chuông reo, còn {r.bell.qty} thùng<Sub>{m.forced ? "Bị bán giải chấp" : "Khớp giá chung ATC"} ở {fmtPrice(r.bell.price_vnd / 1000)}</Sub></>
                    : <>{come}{come ? <Sub>{trend}</Sub> : trend}</>}
              </p>
            )}
          </div>
        </section>

        <section aria-label="Đặt lệnh" className={`${CARD} grid grid-cols-2 items-center gap-2.5 p-3 sm:grid-cols-[1fr_auto_auto] sm:px-5 sm:py-3.5`}>
          <p aria-live="polite" className="col-span-2 m-0 min-h-[66px] text-base leading-snug font-semibold text-fg tabular-nums sm:col-span-1 sm:min-h-[50px] sm:text-lg">
            {p.now
              ? `${buy ? "Lấy" : "Bán"} ngay ${p.now} thùng${p.take.length > 1 ? `, leo ${p.take.length} bậc` : ""}${p.rest ? `, ${p.rest} thùng còn lại đứng chờ ở ${fmtPrice(priceK(m, u))}` : ""}.`
              : `${p.rest} thùng đứng chờ ${buy ? "hàng" : "khách"} tới ở ${fmtPrice(priceK(m, u))}.`}
            {error
              ? <span role="alert" className="block text-sm font-medium text-neg">{error} Bấm đặt lệnh để thử lại.</span>
              : <span className="block text-sm font-medium text-muted">{!p.now ? `${buy ? "Rẻ hơn" : "Được giá hơn"}, nhưng có thể không ai tới.` : p.take.length > 1 ? `Bậc càng xa giá càng ${buy ? "đắt" : "rẻ"}.` : "Chắc chắn khớp, trả thêm một bậc."}</span>}
          </p>
          <button type="button" onClick={() => void place(step)} disabled={!live || busy} className={PRIMARY}>Đặt LO {fmtPrice(priceK(m, u))}</button>
          <button type="button" onClick={() => void place(null)} disabled={!live || busy} className={SECOND}>MP: {buy ? "lấy" : "bán"} hết ngay</button>
        </section>
        <Disclaimer />
      </div>
    </MotionConfig>
  );
}

const Sub = ({ children }: { children: React.ReactNode }) => <span className="block text-[0.7em] text-fg-2">{children}</span>;
