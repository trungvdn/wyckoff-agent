"use client";

// Vòng Quay Khủng Hoảng (#103): sảnh chờ -> 8 quý (bản tin vĩ mô, phân bổ 4 lớp tài sản, kết quả quý) -> tổng kết.
// Server (wyckoff/cycle_game.py) giữ chuỗi sự kiện và lợi suất, tự tính NAV, ghi Hạt Mầm vào sổ chung khi hết ván;
// trình duyệt chỉ gửi tỷ trọng từng quý và hiển thị (docs/games.md#vòng-quay-khủng-hoảng).
import { useEffect, useState } from "react";
import { ApiError, allocateCycle, getCycle, startCycle } from "@/lib/api";
import { refreshSeedWallet } from "@/lib/games/arcade";
import { EQUAL_WEIGHTS, type CycleHome, type CycleRun, type Weights } from "@/lib/games/cycle";
import { AllocationStation } from "./AllocationStation";
import { CycleHud } from "./CycleHud";
import { CycleLobby } from "./CycleLobby";
import { CycleSummary } from "./CycleSummary";
import { MacroNewsCard } from "./MacroNewsCard";
import { QuarterRecap } from "./QuarterRecap";

type Phase = "lobby" | "allocate" | "recap" | "summary";

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Không kết nối được máy chủ, thử lại sau.");

export function CycleGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [home, setHome] = useState<CycleHome | null>(null);
  const [run, setRun] = useState<CycleRun | null>(null);
  const [weights, setWeights] = useState<Weights>(EQUAL_WEIGHTS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seedsTotal, setSeedsTotal] = useState<number | null>(null);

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

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [phase, run?.quarter]);

  const enter = (r: CycleRun) => {
    setRun(r);
    setWeights(r.quarter === 0 ? EQUAL_WEIGHTS : r.weights);
    setError(null);
    setPhase(r.finished ? "summary" : "allocate");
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

  const confirm = async () => {
    if (!run?.news) return;
    setBusy(true);
    setError(null);
    try {
      const next = await allocateCycle(run.id, run.news.quarter, weights);
      setRun(next);
      if (next.seeds_total != null) setSeedsTotal(next.seeds_total);
      if (next.finished) void refreshSeedWallet();     // ví Hạt Mầm, Giọt Sương ở thanh trên cùng
      setPhase("recap");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Quý đã chốt ở tab khác: tải lại ván đang dở
        const h = await loadHome().catch(() => null);
        if (h?.active) enter(h.active);
        else setPhase("lobby");
      }
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (!run) return;
    if (run.finished) {
      setPhase("summary");
      loadHome().catch(() => {});
    } else {
      setPhase("allocate");
    }
  };

  const toLobby = async () => {
    setPhase("lobby");
    await loadHome().catch(() => {});
  };

  if (phase === "lobby" || !run) {
    return (
      <div className="flex flex-col gap-3">
        <CycleLobby home={home} busy={busy} onStart={start} onResume={() => home?.active && enter(home.active)} />
        {error && <p role="alert" className="m-0 text-center text-sm text-neg">{error}</p>}
      </div>
    );
  }

  if (phase === "summary" && run.finished) {
    return <CycleSummary run={run} seedsTotal={seedsTotal} busy={busy} onNew={start} />;
  }

  const recap = phase === "recap" ? run.history[run.history.length - 1] : undefined;
  return (
    <div className="flex flex-col gap-4">
      <CycleHud run={run} current={recap ? recap.quarter : (run.news?.quarter ?? run.quarters)} />
      {/* Kết quả quý hiện trong popup; bàn phân bổ phía sau khóa (busy) tới khi sang quý sau */}
      {recap && <QuarterRecap key={recap.quarter} run={run} q={recap} onNext={next} />}
      {run.news ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5"><MacroNewsCard news={run.news} prev={run.history[run.news.quarter - 2]} /></div>
          <div className="lg:col-span-7">
            <AllocationStation weights={weights} onChange={setWeights} previous={run.weights} nav={run.nav}
              quarter={run.news.quarter} busy={busy || !!recap} error={error} onConfirm={confirm} />
          </div>
        </div>
      ) : null}
      <button type="button" onClick={toLobby} className="mx-auto cursor-pointer py-2 text-xs text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">
        Về sảnh (ván được giữ lại)
      </button>
    </div>
  );
}
