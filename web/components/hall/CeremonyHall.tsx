"use client";

// Hội trường lễ trao giải (#86 bước 7d, docs/contests.md#hội-trường): cảnh 3D, phần chữ đọc được (cũng là bản dự phòng
// khi máy không có WebGL), nút Vỗ tay, âm thanh (mặc định tắt), tạm dừng cho admin, xem lại sau lễ.
// Đồng hồ: server trả số giây kịch bản đã chạy; trình duyệt cộng thêm thời gian từ lúc nhận. Trong lễ, tín hiệu đang
// xem gửi 5 giây một lần và lấy lại kịch bản, người có mặt.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { ceremonyBeat, setCeremonyPaused } from "@/lib/api";
import { CEREMONY_COLORS } from "@/lib/ceremony";
import { fmtClock, fmtInt, fmtPct2 } from "@/lib/format";
import type { CeremonyState, ShowSegment } from "@/lib/types";
import { createHallAudio, type HallAudio } from "./hallAudio";
import { HallStage, segmentAt, type StageState } from "./HallStage";

const BEAT_MS = 5000;
const CLAP_GAP_MS = 1000;

function segTitle(s: ShowSegment): string {
  if (s.kind === "intro") return "Mở màn";
  if (s.kind === "prize") return s.data?.label ?? "Trao giải";
  if (s.kind === "board") return "Bảng xếp hạng chung cuộc";
  return "Giao lưu";
}

export function CeremonyHall({ code, name, initial, isAdmin }: {
  code: string; name: string; initial: CeremonyState; isAdmin: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const show = data.show ?? initial.show!;
  const live = data.ceremony?.status === "live";
  const palette = CEREMONY_COLORS[data.ceremony?.palette ?? "tim-hong"] ?? CEREMONY_COLORS["tim-hong"];

  // Đồng hồ: lễ đang diễn ra theo server; xem lại theo đồng hồ của trình duyệt
  const sync = useRef({ base: show.elapsed_s, at: 0, running: !show.paused && !show.replay });
  const [playing, setPlaying] = useState(false);
  const elapsed = useCallback(() => {
    const s = sync.current;
    const e = s.running ? s.base + (performance.now() - s.at) / 1000 : s.base;
    return Math.max(0, Math.min(e, show.duration_s));
  }, [show.duration_s]);

  const [audioOn, setAudioOn] = useState(false);
  const audio = useRef<HallAudio | null>(null);
  const stageState = useRef<StageState>({
    elapsed, timeline: show.timeline, seats: data.hall?.seats ?? [], seatsAt: 0, myClapAt: -1e9, contestName: name,
    onCue: () => {},
  });

  // Cập nhật trạng thái cho cảnh 3D mỗi khi có dữ liệu mới
  useEffect(() => {
    const st = stageState.current;
    st.elapsed = elapsed;
    st.timeline = show.timeline;
    st.seats = data.hall?.seats ?? [];
    st.seatsAt = performance.now();
    st.onCue = (big) => {
      audio.current?.fanfare(big);
      audio.current?.clap(big ? 40 : 24, 2.5);
    };
  }, [data, show.timeline, elapsed]);

  // Nhận trạng thái mới từ server
  const apply = useCallback((next: CeremonyState) => {
    setData(next);
    if (next.show && !next.show.replay) {
      sync.current = { base: next.show.elapsed_s, at: performance.now(), running: !next.show.paused };
    }
    const others = next.hall?.seats.filter((s) => s.clap_ms != null && !s.you).length ?? 0;
    if (others) audio.current?.clap(others * 3, 1.5);
  }, []);

  useEffect(() => {
    sync.current.at = performance.now();
  }, []);

  // Tín hiệu đang xem, 5 giây một lần trong lúc lễ diễn ra (tab ẩn thì nghỉ)
  const [beatError, setBeatError] = useState<string | null>(null);
  useEffect(() => {
    if (!live) return;
    let alive = true;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const next = await ceremonyBeat(code);
        if (!alive) return;
        apply(next);
        setBeatError(null);
        if (next.ceremony?.status !== "live") router.refresh();
      } catch (err) {
        if (alive) setBeatError(errMessage(err, "Mất kết nối với hội trường, đang thử lại…").message);
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), BEAT_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [live, code, apply, router]);

  // Nhịp vẽ lại phần chữ (đoạn hiện tại, thời gian)
  const [now, setNow] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setNow(elapsed()), 500);
    return () => window.clearInterval(id);
  }, [elapsed]);
  const seg = segmentAt(show.timeline, now);

  const lastClap = useRef(0);
  async function clap() {
    const t = performance.now();
    if (t - lastClap.current < CLAP_GAP_MS) return;
    lastClap.current = t;
    stageState.current.myClapAt = t;
    audio.current?.clap(6, 0.6);
    if (!live) return;
    try {
      apply(await ceremonyBeat(code, true));
    } catch {
      // lỗi mạng: lần tín hiệu sau thử lại
    }
  }

  function toggleAudio() {
    if (audioOn) {
      audio.current?.close();
      audio.current = null;
      setAudioOn(false);
    } else {
      audio.current = createHallAudio();
      setAudioOn(audio.current != null);
    }
  }
  useEffect(() => () => audio.current?.close(), []);

  // Xem lại: phát, dừng, nhảy tới đoạn
  function play(from?: number) {
    const base = from ?? elapsed();
    sync.current = { base: base >= show.duration_s - 1 ? 0 : base, at: performance.now(), running: true };
    setPlaying(true);
    setNow(sync.current.base);
  }
  function pauseReplay() {
    sync.current = { base: elapsed(), at: performance.now(), running: false };
    setPlaying(false);
  }

  // Admin: tạm dừng, chạy tiếp
  const [confirmPause, setConfirmPause] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  async function togglePause() {
    setAdminBusy(true);
    setAdminError(null);
    try {
      await setCeremonyPaused(code, !show.paused);
      apply(await ceremonyBeat(code));
      setConfirmPause(false);
    } catch (err) {
      setAdminError(errMessage(err, "Không đổi được trạng thái kịch bản.").message);
    } finally {
      setAdminBusy(false);
    }
  }

  const given = show.timeline.filter((s): s is Extract<ShowSegment, { kind: "prize" }> => s.kind === "prize" && !!s.data && s.at <= now);
  const chapters = useMemo(() => show.timeline.filter((s) => s.kind !== "mingle"), [show.timeline]);
  const hall = data.hall;

  return (
    <div className="flex flex-col gap-4">
      {show.paused && live && (
        <p role="status" className="m-0 rounded-lg bg-event-soft px-3 py-2 text-sm text-event">Người vận hành đang tạm dừng buổi lễ. Kịch bản chạy tiếp ngay khi bật lại.</p>
      )}
      <div className="relative">
        <HallStage palette={palette} state={stageState} />
        <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md bg-surface/90 px-2 py-1 text-xs text-fg">
            {live ? `${fmtInt(hall?.present ?? 0)} người đang xem · ${fmtInt(hall?.claps ?? 0)} lượt vỗ tay` : "Xem lại buổi lễ"}
            {hall && hall.others > 0 ? ` · +${fmtInt(hall.others)} người ngoài khán phòng` : ""}
          </span>
          <span className="flex flex-wrap gap-2">
            <Button variant="ghost" className="bg-surface/90" aria-pressed={audioOn} onClick={toggleAudio}>{audioOn ? "Tắt âm thanh" : "Bật âm thanh"}</Button>
            <Button onClick={() => void clap()}>Vỗ tay</Button>
          </span>
        </div>
      </div>
      {beatError && live && <p role="alert" className="m-0 text-sm text-neg">{beatError}</p>}

      {show.replay && (
        <Card labelledBy="replay-h" className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Eyebrow id="replay-h">Xem lại</Eyebrow>
            <span className="font-mono text-sm tabular-nums text-muted">{fmtClock(now)} / {fmtClock(show.duration_s)}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {playing ? <Button onClick={pauseReplay}>Dừng</Button> : <Button onClick={() => play()}>Phát</Button>}
            {chapters.map((s) => (
              <Button key={s.i} variant="ghost" aria-current={seg?.i === s.i ? "step" : undefined}
                className={cx(seg?.i === s.i && "border-pos text-pos")} onClick={() => play(s.at)}>
                {segTitle(s)}
              </Button>
            ))}
          </div>
        </Card>
      )}

      {isAdmin && live && (
        <Card labelledBy="host-ctl-h" className="gap-2">
          <Eyebrow id="host-ctl-h">Điều khiển (admin)</Eyebrow>
          {!confirmPause ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={() => setConfirmPause(true)}>{show.paused ? "Chạy tiếp" : "Tạm dừng"}</Button>
              <span className="text-sm text-muted">Đang ở: {seg ? segTitle(seg) : "—"} ({fmtClock(now)})</span>
            </div>
          ) : (
            <div role="alertdialog" aria-label="Xác nhận" className="flex flex-col gap-2 rounded-lg border border-event-dim bg-event-soft p-3">
              <p className="m-0 text-sm">
                {show.paused ? "Chạy tiếp kịch bản cho mọi người đang xem." : "Tạm dừng kịch bản cho mọi người đang xem. Thời gian dừng được cộng vào giờ kết thúc lễ."}
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" disabled={adminBusy} onClick={() => setConfirmPause(false)}>Quay lại</Button>
                <Button disabled={adminBusy} onClick={() => void togglePause()}>{adminBusy ? "Đang gửi…" : "Xác nhận"}</Button>
              </div>
            </div>
          )}
          {adminError && <p role="alert" className="m-0 text-sm text-neg">{adminError}</p>}
        </Card>
      )}

      <div className="grid gap-4 wide:grid-cols-[minmax(0,1fr)_340px]">
        <Card labelledBy="now-h" className="gap-2">
          <Eyebrow id="now-h">Đang diễn ra</Eyebrow>
          <div aria-live="polite" className="flex flex-col gap-1.5">
            <h2 className="m-0 text-base font-semibold">{seg ? segTitle(seg) : "—"}</h2>
            {seg?.kind === "prize" && seg.data && now - seg.at >= 4 && (
              <p className="m-0 text-sm">
                <b className="font-semibold">{seg.data.nickname}</b>
                {seg.data.roi_pct != null && <> · ROI <span className={seg.data.roi_pct >= 0 ? "text-pos" : "text-neg"}>{fmtPct2(seg.data.roi_pct)}</span></>}
                {` · ${seg.data.prize}`}
              </p>
            )}
            {seg?.data?.host.map((line, i) => <p key={i} className="m-0 text-sm text-fg-2">Người dẫn: {line}</p>)}
            {seg?.kind === "board" && seg.data && (
              <ol className="m-0 flex flex-col gap-0.5 p-0 pl-5 text-sm">
                {seg.data.rows.map((r) => (
                  <li key={r.rank}>{r.nickname} · <span className={r.roi_pct >= 0 ? "text-pos" : "text-neg"}>{fmtPct2(r.roi_pct)}</span></li>
                ))}
              </ol>
            )}
          </div>
        </Card>
        <Card labelledBy="given-h" className="gap-2">
          <Eyebrow id="given-h">Đã trao</Eyebrow>
          {given.length === 0 ? (
            <p className="m-0 text-sm text-muted">Chưa trao giải nào.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
              {given.map((s) => (
                <li key={s.i} className="flex justify-between gap-3">
                  <span>{s.data!.label}</span>
                  <span className="text-right font-medium break-all">{s.data!.nickname}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="m-0 text-xs text-muted">Phần thưởng đã cộng vào tài khoản trước buổi lễ. Tiền ảo, không phải khuyến nghị mua bán.</p>
        </Card>
      </div>
    </div>
  );
}
