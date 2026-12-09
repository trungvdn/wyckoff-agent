"use client";

// Thử Thách Bản Lĩnh Vào Lệnh (Tactical Order Simulator, #103): Giới thiệu -> 3 vòng (ATO, khớp lệnh liên tục, ATC), mỗi
// vòng đọc Kịch bản (bối cảnh, biểu đồ, sổ lệnh, tài khoản) và tự đặt một lệnh trong 60 giây -> bảng chấm 100 điểm theo 4
// trụ cột -> Tổng kết. Kịch bản và bảng điểm ở server (`wyckoff/order_drill.py`): trình duyệt chỉ gửi lệnh lên
// `/api/games/order/score`; thưởng cả ván gửi `/api/games/plays` (`game: "order"`), server chấm lại từ nhật ký lệnh.
import { MotionConfig } from "framer-motion";
import { Clock3, RotateCcw, Sprout } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, scoreOrderDrill, startOrderDrill } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { newPlayRef, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import { ROUNDS, WARN_SECONDS, type DrillBrief, type DrillOrderInput, type DrillRound } from "@/lib/games/order";
import type { Receipt } from "../arcade/SeedReceipt";
import { DebriefModal } from "./DebriefModal";
import { DrillBook } from "./DrillBook";
import { DrillChart } from "./DrillChart";
import { DrillTicket } from "./DrillTicket";
import { OrderLobby } from "./OrderLobby";
import { OrderSummary } from "./OrderSummary";
import { AccountPanel, ScenarioBanner } from "./ScenarioBanner";

type Phase = "lobby" | "deciding" | "debrief" | "summary";
const TICK_MS = 200;
const DANGER_SECONDS = 5;

export function OrderGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [run, setRun] = useState<DrillBrief[]>([]);
  const [index, setIndex] = useState(0);
  const [rounds, setRounds] = useState<DrillRound[]>([]);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  // Lỗi mạng lúc chấm (khác lệnh không hợp lệ): hiện hộp Thử lại, đồng hồ dừng
  const [retry, setRetry] = useState<{ input: DrillOrderInput | null; ms: number } | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [pick, setPick] = useState<{ price: number; n: number } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const remainingRef = useRef(0);
  const playRef = useRef("");
  const wallet = useSeedWallet();
  const brief = run[index] as DrillBrief | undefined;
  const totalMs = (brief?.seconds ?? 60) * 1000;

  const openRound = (b: DrillBrief | undefined) => {
    const ms = (b?.seconds ?? 60) * 1000;
    remainingRef.current = ms;
    setRemainingMs(ms);
    setOrderError(null);
    setRetry(null);
    setPick(null);
    setPhase("deciding");
  };

  const begin = async () => {
    setStarting(true);
    setStartError(null);
    try {
      const { run: next } = await startOrderDrill();
      playRef.current = newPlayRef();
      setReceipt(null);
      setRun(next);
      setIndex(0);
      setRounds([]);
      openRound(next[0]);
    } catch (e) {
      setStartError(errMessage(e, "Không tải được tình huống.").message);
      setPhase("lobby");
    } finally {
      setStarting(false);
    }
  };

  const submit = useCallback(async (input: DrillOrderInput | null) => {
    if (!brief || busy) return;
    const ms = Math.round(totalMs - remainingRef.current);
    setBusy(true);
    setOrderError(null);
    try {
      const score = await scoreOrderDrill(input ?? { scenario: brief.id, timeout: true });
      setRounds((rs) => [...rs, { brief, input, score, ms }]);
      setRetry(null);
      setPhase("debrief");
    } catch (e) {
      // Lệnh không hợp lệ (422: bước giá, biên độ, lô, sức mua): báo ngay dưới thẻ, sửa rồi gửi lại;
      // lỗi mạng hay máy chủ: dừng đồng hồ, hiện Thử lại
      if (input && e instanceof ApiError && e.status === 422) setOrderError(e.message);
      else setRetry({ input, ms });
    } finally {
      setBusy(false);
    }
  }, [brief, busy, totalMs]);
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });

  // Vào tổng kết hay vòng mới: cuộn về đầu trang để thấy danh hiệu, đề bài (vòng trước có thể đã cuộn xuống thẻ Đặt lệnh)
  useEffect(() => {
    if (phase === "summary" || phase === "deciding") window.scrollTo({ top: 0 });
  }, [phase, brief]);

  // Đồng hồ 60 giây theo mốc hết giờ; dừng khi đang chấm hoặc chờ thử lại
  useEffect(() => {
    if (phase !== "deciding" || retry || busy) return;
    const deadline = Date.now() + remainingRef.current;
    const id = window.setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      remainingRef.current = left;
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(id);
        void submitRef.current(null);
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [phase, index, retry, busy]);

  const next = () => {
    if (index + 1 >= ROUNDS) {
      setReceipt("pending");
      const answers = rounds.map((r) => (r.input ? { ...r.input, ms: r.ms } : { scenario: r.brief.id, timeout: true, ms: r.ms }));
      // Điểm của ván (kỷ lục, bảng xếp hạng) là điểm trung bình 3 lệnh, thang 100
      const avg = Math.round(rounds.reduce((s, r) => s + r.score.total, 0) / Math.max(1, rounds.length));
      void reportPlay({ game: "order", ref: playRef.current, score: avg, won: rounds.some((r) => r.score.passed), seeds: 0, detail: { answers } })
        .then((r) => setReceipt(r ?? "error"));
      setPhase("summary");
      return;
    }
    setIndex((i) => i + 1);
    openRound(run[index + 1]);
  };

  if (phase === "lobby") {
    return (
      <MotionConfig reducedMotion="user">
        <OrderLobby onStart={() => void begin()} busy={starting} error={startError} />
      </MotionConfig>
    );
  }
  if (phase === "summary") {
    return (
      <MotionConfig reducedMotion="user">
        <OrderSummary rounds={rounds} receipt={receipt} onNewRun={() => void begin()} />
      </MotionConfig>
    );
  }
  if (!brief) return <ArenaSkeleton />;

  const secs = Math.ceil(remainingMs / 1000);
  const timerTone = secs <= DANGER_SECONDS ? "text-neg" : secs <= WARN_SECONDS ? "text-notice-warn" : "text-game-order";
  const barTone = secs <= DANGER_SECONDS ? "bg-neg" : secs <= WARN_SECONDS ? "bg-notice-warn" : "bg-game-order";
  const last = phase === "debrief" ? rounds[rounds.length - 1] : undefined;
  return (
    <MotionConfig reducedMotion="user">
      <div className="@container flex flex-col gap-3">
        {/* HUD: vòng, kết quả các vòng, đồng hồ đếm ngược có thanh năng lượng, ví Hạt Mầm */}
        <div className="game-card sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted">Vòng</span>
            <span className="font-mono text-sm font-black text-fg tabular-nums">{index + 1}/{ROUNDS}</span>
            <ol aria-label="Kết quả các vòng" className="m-0 flex list-none gap-1 p-0">
              {Array.from({ length: ROUNDS }, (_, i) => {
                const r = rounds[i];
                return (
                  <li key={i} aria-label={r ? `Vòng ${i + 1}: ${r.score.total} điểm` : `Vòng ${i + 1}: chưa chơi`}
                    className={cx("h-2 w-6 rounded-full", r ? (r.score.passed ? "bg-pos" : "bg-neg") : i === index ? "bg-game-order/60" : "bg-raised")} />
                );
              })}
            </ol>
          </div>
          <div className="flex min-w-[180px] flex-1 items-center gap-2" role="timer" aria-label={`Còn ${secs} giây`}>
            <Clock3 className={cx("size-4 shrink-0", timerTone)} aria-hidden />
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised">
              <div className={cx("h-full origin-left rounded-full transition-transform duration-200 ease-linear", barTone)} style={{ transform: `scaleX(${remainingMs / totalMs})` }} />
            </div>
            <span className={cx("w-12 text-right font-mono text-lg font-black tabular-nums", timerTone, phase === "deciding" && secs <= WARN_SECONDS && "motion-safe:animate-game-heartbeat")}>{secs}s</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <Sprout className="size-4 text-pos" aria-hidden />
            <b className="font-mono text-sm text-fg tabular-nums">{wallet ? fmtInt(wallet.balance) : "—"}</b> Hạt Mầm
          </span>
        </div>

        <div className="grid grid-cols-1 items-start gap-3 @4xl:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] @4xl:gap-4">
          <div key={brief.id} className="game-card flex min-w-0 animate-game-rise flex-col gap-3 rounded-2xl p-3.5 sm:p-4">
            <ScenarioBanner brief={brief} />
            <DrillChart brief={brief} className="hidden @xl:block" />
            <DrillChart brief={brief} compact className="@xl:hidden" />
            <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Sổ lệnh 3 bước giá</h3>
                <DrillBook brief={brief} disabled={phase !== "deciding"} onPick={(price) => setPick((p) => ({ price, n: (p?.n ?? 0) + 1 }))} />
              </div>
              <AccountPanel brief={brief} />
            </div>
          </div>
          <div className="min-w-0 @4xl:sticky @4xl:top-20">
            <DrillTicket key={brief.id} brief={brief} busy={busy} error={orderError} locked={phase !== "deciding" || retry != null || remainingMs <= 0}
              pick={pick} onSubmit={(o) => void submit(o)} />
          </div>
        </div>
        <p className="m-0 text-center text-xs leading-relaxed text-muted">
          Tình huống hư cấu dựng để luyện tư duy đặt lệnh; không phải cổ phiếu thật, không phải khuyến nghị mua bán.
        </p>

        {retry && (
          <div role="alertdialog" aria-modal="true" aria-labelledby="drill-retry" className="fixed inset-0 z-50 grid place-items-center bg-bg/75 p-4 backdrop-blur-sm">
            <div className="game-card-hi flex max-w-sm flex-col items-center gap-3 rounded-2xl p-5 text-center">
              <p id="drill-retry" className="m-0 text-base font-bold text-fg">Chưa gửi được lệnh để chấm</p>
              <p className="m-0 text-sm text-fg-2">Kết nối tới máy chủ bị gián đoạn. Đồng hồ đã dừng; lệnh của bạn vẫn giữ nguyên.</p>
              <button type="button" autoFocus onClick={() => void submit(retry.input)} disabled={busy}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-bold text-on-pos hover:brightness-110 disabled:opacity-50">
                <RotateCcw className="size-4" aria-hidden />Thử lại
              </button>
            </div>
          </div>
        )}
        {last && <DebriefModal key={last.brief.id} round={last} index={index} isLast={index + 1 >= ROUNDS} onNext={next} />}
      </div>
    </MotionConfig>
  );
}

/** Khung chờ đúng bố cục vòng chơi (dùng khi tình huống chưa về). */
export function ArenaSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Đang tải tình huống">
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[58fr_42fr]">
        <Skeleton className="h-[620px] w-full rounded-2xl" />
        <Skeleton className="h-[620px] w-full rounded-2xl" />
      </div>
    </div>
  );
}
