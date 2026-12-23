"use client";

// Dự Đoán Phiên Mai (Daily Market Pulse, #103, docs/games.md#dự-đoán-phiên-mai): sảnh -> gieo 10 hạt mỗi luống cho phiên kế tiếp ->
// vườn ngủ (dời hạt được tới 08:45) -> trời sáng sau 15:15, bướm đậu ô trúng, hoa nở. Thêm vườn tập trên phiên thật đã qua. Server
// giữ cửa sổ phiếu, chấm từ giá đóng cửa và cộng Hạt Mầm; giao diện chỉ hiển thị. Trò chơi, không phải khuyến nghị mua bán.
import { FlaskConical, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { ApiError, getPulse, simulatePulse, votePulse } from "@/lib/api";
import { fmtDate, fmtDateShort } from "@/lib/format";
import { markResultSeen, resultSeen, type PulsePlots, type PulseRound, type PulseView } from "@/lib/games/pulse";
import { GardenHud } from "./GardenHud";
import { BoardSkeleton, PracticeWalk } from "./PracticeWalk";
import { PulseLobby } from "./PulseLobby";
import { PulseHistory, PulseLeaderboard } from "./PulseSide";
import { LastBallot, SleepingGarden } from "./PulseTicket";
import { RevealBoard } from "./RevealBoard";
import { SowBoard } from "./SowBoard";
import { clockOffset, useServerNow } from "./useServerNow";

/** home: sảnh hoặc phiếu đang ngủ · sow: đang gieo · walk: vườn tập · locked: phiếu phiên trước chờ kết quả · reveal: trời sáng */
type Phase = "home" | "sow" | "walk" | "locked" | "reveal";

export function PulseGame() {
  const [data, setData] = useState<PulseView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("home");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [shown, setShown] = useState<{ round: PulseRound; simulated: boolean } | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [offset, setOffset] = useState(0);

  const go = useCallback((p: Phase) => {
    setPhase(p);
    window.scrollTo({ top: 0 });
  }, []);

  /** Phiếu vừa có kết quả thì mở màn trời sáng một lần mỗi phiên. `quiet`: tải lại ngầm, không kéo người đang ở vườn tập ra. */
  const apply = useCallback((v: PulseView, quiet = false) => {
    setOffset(clockOffset(v.now));
    setData(v);
    const round = v.last?.round;
    if (round?.win && !resultSeen(v.last!.day)) {
      if (quiet) return;
      markResultSeen(v.last!.day);
      setShown({ round, simulated: false });
      go("reveal");
    } else if (!quiet) go("home");
  }, [go]);

  const load = useCallback((signal?: AbortSignal, quiet = false) => {
    getPulse(signal).then((v) => apply(v, quiet)).catch((err: unknown) => {
      if (signal?.aborted || quiet) return;
      setError(err instanceof ApiError ? err.message : "Không tải được trò chơi, thử lại sau.");
    });
  }, [apply]);

  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal);
    return () => ac.abort();
  }, [load]);

  const now = useServerNow(offset);
  const s = data?.session;
  const open = s?.status === "open";
  const deadline = s ? Date.parse(open ? s.lock_at : s.opens_at) : null;
  const remain = deadline == null ? null : deadline - now;
  const over = remain != null && remain <= 0;

  // Qua giờ chốt sổ hoặc giờ mở: tải lại để server chuyển phiên. Đang ở vườn tập hay xem hoa nở thì chỉ cập nhật số liệu.
  const busyElsewhere = phase === "walk" || phase === "reveal";
  useEffect(() => {
    if (!over) return;
    const t = window.setTimeout(() => load(undefined, busyElsewhere), 1500);
    return () => window.clearTimeout(t);
  }, [over, load, busyElsewhere]);

  const submit = async (plots: PulsePlots) => {
    setSaving(true);
    setSaveError(null);
    try {
      const v = await votePulse(plots);
      setOffset(clockOffset(v.now));
      setData(v);
      go("home");
      setToast({ id: Date.now(), text: `Đã gieo cho phiên ${fmtDateShort(v.session.day)}. Sau 15:15 quay lại xem hoa nở.` });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Không gieo được, thử lại sau.");
      if (err instanceof ApiError && err.status === 409) load();
    } finally {
      setSaving(false);
    }
  };

  const simulate = async () => {
    setSimulating(true);
    try {
      const r = await simulatePulse();
      setData((d) => (d ? { ...d, seeds: r.total } : d));
      setShown({ round: r.round, simulated: true });
      go("reveal");
    } catch (err) {
      setToast({ id: Date.now(), text: err instanceof ApiError ? err.message : "Không giả lập được." });
    } finally {
      setSimulating(false);
    }
  };

  if (error) {
    return (
      <Card className="mx-auto w-full max-w-[640px]">
        <p className="m-0 text-sm text-neg">{error}</p>
        <Button variant="ghost" onClick={() => { setError(null); load(); }} className="w-fit">Thử lại</Button>
      </Card>
    );
  }
  if (!data || !s) return <div className="mx-auto w-full max-w-[1240px]"><BoardSkeleton /></div>;

  const mine = data.mine?.plots ?? null;
  const last = data.last;
  const hud = { streak: data.streak, seeds: data.seeds };
  const rules = { beds: data.beds, yields: data.yields };
  const practice = () => go("walk");
  const goSow = () => { setSaveError(null); go("sow"); };
  const board = "mx-auto flex w-full max-w-[1240px] flex-col gap-2 lg:gap-3";

  if (phase === "walk") {
    return <div className={board}><PracticeWalk {...hud} home={mine || !open ? "Về vườn" : "Gieo cho phiên mai"} onHome={() => (mine || !open ? go("home") : goSow())} /></div>;
  }
  if (phase === "reveal" && shown) {
    return (
      <div className={board}>
        <GardenHud {...hud} title={`${shown.simulated ? "[Test] Giả lập phiên" : "Phiên"} ${fmtDate(shown.round.day)}`} />
        <RevealBoard key={shown.round.day} {...rules} round={shown.round} next="Về vườn" onNext={() => { setShown(null); go("home"); }} />
      </div>
    );
  }
  if (phase === "locked" && last?.round) {
    return (
      <div className={board}>
        <GardenHud {...hud} title={`Phiên ${fmtDate(last.day)}`} />
        <SleepingGarden {...rules} round={last.round} resultsAt={last.results_at} onHome={() => go("home")} />
      </div>
    );
  }
  if (phase === "sow" && open) {
    return (
      <div className={board}>
        <GardenHud {...hud} title={`Vườn phiên ${fmtDate(s.day)}`} remain={remain} />
        <SowBoard {...rules} strip={data.strip} initial={mine} submit="Gieo phiếu" busy={saving} error={saveError} onSubmit={submit} onCancel={() => go("home")} />
        <StaleNote strip={data.strip?.day} refDay={s.ref_day} />
        <Toast toast={toast} />
      </div>
    );
  }

  return (
    <div className={board}>
      {mine ? (
        <>
          <GardenHud {...hud} title={`Đã gieo cho phiên ${fmtDate(s.day)}`} remain={remain} />
          <SleepingGarden {...rules} round={{ day: s.day, plots: mine, strip: data.strip, machine: null }} crowd={data.crowd} resultsAt={s.results_at} lockAt={s.lock_at} onEdit={goSow} onPractice={practice} />
        </>
      ) : <PulseLobby data={data} remain={remain} onSow={goSow} onPractice={practice} />}
      {last && (
        <LastBallot last={last} onOpen={() => {
          if (!last.round?.win) return go("locked");
          setShown({ round: last.round, simulated: false });
          go("reveal");
        }} />
      )}
      <div className="grid items-start gap-2 md:grid-cols-2 lg:gap-3">
        <PulseLeaderboard board={data.board} />
        <PulseHistory history={data.history} />
      </div>
      {data.dev && (
        <button type="button" onClick={simulate} disabled={simulating || !mine} title={mine ? undefined : "Gieo hạt trước khi giả lập"}
          className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-game-accent/60 bg-surface px-3 py-2 text-xs font-semibold text-game-accent hover:enabled:bg-raised disabled:cursor-not-allowed disabled:opacity-50">
          {simulating ? <LoaderCircle aria-hidden className="size-3.5 animate-spin" /> : <FlaskConical aria-hidden className="size-3.5" />}
          [Test] Giả lập trời sáng
        </button>
      )}
      <Toast toast={toast} />
    </div>
  );
}

/** Dữ liệu trong cache chưa có phiên vừa đóng cửa (khoảng 15:00 tới lúc đồng bộ): nói rõ dải lịch sử dừng ở đâu. */
function StaleNote({ strip, refDay }: { strip?: string; refDay: string }) {
  if (!strip || strip >= refDay) return null;
  return <p className="m-0 text-center text-sm text-muted">Dải lịch sử đang dừng ở phiên {fmtDate(strip)}, phiên {fmtDate(refDay)} sẽ có sau khi cập nhật giá.</p>;
}
