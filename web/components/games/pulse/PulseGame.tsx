"use client";

// Dự Đoán Phiên Mai (Daily Market Pulse, #103, docs/games.md#dự-đoán-phiên-mai), cùng luồng với Thám Tử Báo Cáo Tài Chính:
// sảnh chờ -> bàn dự đoán (thanh trạng thái, Hồ sơ phiên bên trái, từng câu bên phải, phím A–D, Enter) -> xem lại phiếu ->
// Gieo Hạt -> phiếu đã gieo (đổi được tới 08:45) -> màn Trả kết quả khi phiên đã chấm. Sảnh và phiếu đã gieo có cột phải
// 4/12 (Tiên Tri Tuần, lịch sử 5 phiên). Server tính cửa sổ phiếu (cuối tuần, ngày nghỉ), chấm từ giá đóng cửa sau 15:15
// và cộng Hạt Mầm vào sổ `game_seeds`; giao diện chỉ hiển thị. Trò chơi dự đoán, không phải khuyến nghị mua bán.
import { FlaskConical, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { ApiError, getPulse, simulatePulse, votePulse } from "@/lib/api";
import { fmtWeekdayDate } from "@/lib/format";
import {
  markResultSeen, MAX_SEEDS, outcomeOf, QUESTION_IDS, resultSeen, type PulseOutcome, type PulsePicks, type PulseView,
} from "@/lib/games/pulse";
import { PulseDossier } from "./PulseDossier";
import { PulseHud } from "./PulseHud";
import { PulseLobby } from "./PulseLobby";
import { OPTION_KEYS, PulseQuestion, PulseReview } from "./PulseQuestion";
import { PulseResult } from "./PulseResult";
import { PulseHistory, PulseLeaderboard } from "./PulseSide";
import { LastBallot, PulseTicket } from "./PulseTicket";
import { clockOffset, useServerNow } from "./useServerNow";

type Phase = "lobby" | "play" | "ticket" | "result";
type Draft = Partial<PulsePicks>;
const REVIEW = 3;

const picksOf = (v: PulseView): Draft => (v.mine ? { index: v.mine.index, sector: v.mine.sector, volume: v.mine.volume } : {});

export function PulseGame() {
  const [data, setData] = useState<PulseView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [result, setResult] = useState<{ outcome: PulseOutcome; total: number } | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [offset, setOffset] = useState(0);

  /** Nhận dữ liệu mới: phiếu vừa có kết quả thì mở màn Trả kết quả một lần mỗi phiên, không thì về phiếu hoặc sảnh. */
  const apply = useCallback((v: PulseView, keepPhase = false) => {
    setOffset(clockOffset(v.now));
    setData(v);
    setDraft(picksOf(v));
    const out = v.last ? outcomeOf(v.last) : null;
    if (out && !resultSeen(out.day)) {
      markResultSeen(out.day);
      setResult({ outcome: out, total: v.seeds });
      setPhase("result");
      window.scrollTo({ top: 0 });
    } else if (!keepPhase) {
      setPhase(v.mine ? "ticket" : "lobby");
    }
  }, []);

  const load = useCallback((signal?: AbortSignal) => {
    getPulse(signal).then((v) => apply(v)).catch((err: unknown) => {
      if (signal?.aborted) return;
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

  // Qua giờ chốt sổ hoặc giờ mở phiếu: tải lại để server chuyển phiên (đang làm phiếu thì về sảnh)
  useEffect(() => {
    if (remain == null || remain > 0) return;
    const t = window.setTimeout(() => load(), 1500);
    return () => window.clearTimeout(t);
  }, [remain, load]);

  const voted = !!data?.mine;
  const changed = !!data?.mine && QUESTION_IDS.some((q) => draft[q] !== data.mine![q]);

  const startPlay = (at = 0) => {
    setSaveError(null);
    setStep(at);
    setPhase("play");
    window.scrollTo({ top: 0 });
  };

  const pick = useCallback((id: string) => {
    if (step >= REVIEW) return;
    setDraft((d) => ({ ...d, [QUESTION_IDS[step]]: id }));
  }, [step]);

  const submit = useCallback(async () => {
    if (!QUESTION_IDS.every((q) => draft[q])) return;
    setSaving(true);
    setSaveError(null);
    try {
      const v = await votePulse(draft as PulsePicks);
      apply(v);
      setToast({ id: Date.now(), text: `Đã ghi nhận phiếu dự đoán! Quay lại vào 15:15 ${fmtWeekdayDate(v.session.day)} để nhận tới +${MAX_SEEDS} Hạt Mầm.` });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Không gieo được phiếu, thử lại sau.");
      if (err instanceof ApiError && err.status === 409) load();
    } finally {
      setSaving(false);
    }
  }, [draft, apply, load]);

  // Phím tắt ở bàn dự đoán: A–D hoặc 1–4 chọn, Enter sang câu sau (bước cuối: gieo hạt), mũi tên trái quay lại
  useEffect(() => {
    if (phase !== "play" || !data) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      const k = e.key.toUpperCase();
      if (step < REVIEW) {
        const opts = data.questions.find((q) => q.id === QUESTION_IDS[step])?.options ?? [];
        const at = OPTION_KEYS.indexOf(k as (typeof OPTION_KEYS)[number]);
        const pos = at >= 0 ? at : ["1", "2", "3", "4"].indexOf(k);
        if (pos >= 0 && opts[pos]) {
          e.preventDefault();
          pick(opts[pos].id);
          return;
        }
        if (k === "ENTER" && draft[QUESTION_IDS[step]] && target?.tagName !== "BUTTON") {
          e.preventDefault();
          setStep(step + 1);
          return;
        }
      }
      if (k === "ARROWLEFT" && step > 0) {
        e.preventDefault();
        setStep(step - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, step, data, draft, pick]);

  const simulate = async () => {
    setSimulating(true);
    try {
      const r = await simulatePulse();
      setData((d) => (d ? { ...d, seeds: r.total } : d));
      setResult({ outcome: { ...r, simulated: true }, total: r.total });
      setPhase("result");
      window.scrollTo({ top: 0 });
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
  if (!data || !s) return <PulseSkeleton />;

  const devButton = data.dev && (
    <button type="button" onClick={simulate} disabled={simulating || !voted} title={voted ? undefined : "Gieo phiếu trước khi giả lập"}
      className="inline-flex w-fit cursor-pointer items-center gap-1.5 self-start rounded-lg border border-dashed border-game-accent/60 bg-surface px-3 py-2 text-xs font-semibold text-game-accent hover:enabled:bg-raised disabled:cursor-not-allowed disabled:opacity-50">
      {simulating ? <LoaderCircle aria-hidden className="size-3.5 animate-spin" /> : <FlaskConical aria-hidden className="size-3.5" />}
      [Test] Giả lập đóng cửa phiên &amp; Trả thưởng
    </button>
  );

  if (phase === "result" && result) {
    return (
      <div className="flex flex-col gap-3">
        <PulseResult outcome={result.outcome} questions={data.questions} total={result.total} badge={data.oracle.badge}
          onClose={() => { setResult(null); setPhase(data.mine ? "ticket" : "lobby"); }} />
        <div className="mx-auto w-full max-w-[860px]">{devButton}</div>
      </div>
    );
  }

  if (phase === "play") {
    const q = step < REVIEW ? data.questions.find((x) => x.id === QUESTION_IDS[step])! : null;
    return (
      <div className="flex flex-col gap-3">
        <PulseHud step={step} picks={draft} questions={data.questions} streak={data.streak} seeds={data.seeds}
          remain={remain} lockAt={s.lock_at} onStep={setStep} />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-4">
          <div className="order-2 lg:order-none lg:col-span-7">
            <PulseDossier bulletin={data.bulletin} questions={data.questions} focus={q?.id ?? null} day={s.day} />
          </div>
          <div className="order-1 flex flex-col gap-3 lg:order-none lg:col-span-5">
            {q ? (
              <PulseQuestion key={q.id} n={step + 1} question={q} pick={draft[q.id]} crowd={data.crowd} onPick={pick}
                onBack={step > 0 ? () => setStep(step - 1) : null} onNext={() => setStep(step + 1)} />
            ) : (
              <PulseReview picks={draft} questions={data.questions} day={s.day} saving={saving} error={saveError}
                voted={voted} changed={changed} onEdit={setStep} onSubmit={submit}
                onCancel={voted ? () => { setDraft(picksOf(data)); setPhase("ticket"); } : () => setPhase("lobby")} />
            )}
          </div>
        </div>
        <p className="m-0 text-center text-xs leading-relaxed text-muted">
          Trò chơi dự đoán để luyện đọc nhịp thị trường, không phải khuyến nghị mua bán.
        </p>
        {devButton}
        <Toast toast={toast} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
        {phase === "ticket" && data.mine
          ? <PulseTicket data={data} remain={remain} onEdit={() => startPlay(REVIEW)} />
          : <PulseLobby data={data} remain={remain} onStart={() => startPlay(0)} />}
        {data.last && <LastBallot data={data} onOpen={(o) => { setResult({ outcome: o, total: data.seeds }); setPhase("result"); window.scrollTo({ top: 0 }); }} />}
        {devButton}
      </div>
      <aside className="flex min-w-0 flex-col gap-4 lg:col-span-4" aria-label="Bảng xếp hạng và lịch sử">
        <PulseLeaderboard board={data.board} />
        <PulseHistory history={data.history} />
      </aside>
      <Toast toast={toast} />
    </div>
  );
}

function PulseSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true" aria-label="Đang tải Dự Đoán Phiên Mai">
      <Skeleton className="h-[460px] w-full rounded-2xl lg:col-span-8" />
      <div className="flex flex-col gap-4 lg:col-span-4">
        <Skeleton className="h-72 w-full rounded-lg" /><Skeleton className="h-56 w-full rounded-lg" />
      </div>
    </div>
  );
}
