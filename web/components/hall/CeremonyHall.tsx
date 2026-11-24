"use client";

// Hội trường lễ trao giải (#86 bước 7d, docs/contests.md#hội-trường): cảnh 3D, phần chữ đọc được (cũng là bản dự phòng
// khi máy không có WebGL), nút Vỗ tay, icon cảm xúc, âm thanh (nhạc, thuyết minh, vỗ tay; mặc định tắt), tạm dừng cho
// admin, xem lại sau lễ. Đồng hồ: server trả số giây kịch bản đã chạy; trình duyệt cộng thêm thời gian từ lúc nhận.
// Trong lễ, tín hiệu đang xem gửi 5 giây một lần và lấy lại kịch bản, người có mặt.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { ceremonyBeat, setCeremonyPaused } from "@/lib/api";
import { CEREMONY_COLORS, MEDAL_STYLE, REACTION_ICONS } from "@/lib/ceremony";
import { fmtClock, fmtInt, fmtPct2 } from "@/lib/format";
import type { CeremonyReaction, CeremonyState, HostLine, MedalKind, ShowSegment } from "@/lib/types";
import { createHallAudio, type ClapLevel, type HallAudio } from "./hallAudio";
import { HallStage, segmentAt, type StageState } from "./HallStage";

const BEAT_MS = 5000;
const CLAP_GAP_MS = 1000;
const REACT_GAP_MS = 1000;
const REVEAL_S = 3;

function segTitle(s: ShowSegment): string {
  if (s.kind === "intro") return "Mở màn";
  if (s.kind === "prize") return s.data?.label ?? "Trao giải";
  if (s.kind === "speech") return s.data ? `${s.data.label} chia sẻ cảm nhận` : "Phát biểu";
  if (s.kind === "group") return "Vinh danh";
  if (s.kind === "board") return "Bảng xếp hạng chung cuộc";
  return "Bế mạc";
}

function clapLevel(n: number): ClapLevel {
  return n <= 2 ? "light" : n <= 6 ? "medium" : "heavy";
}

interface Given { key: string; label: string; nickname: string; medal: MedalKind }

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
    elapsed, timeline: show.timeline, seats: data.hall?.seats ?? [], seatsAt: 0, myClapAt: -1e9, myReaction: null,
    contestName: name, onCue: () => {},
  });

  // Cập nhật trạng thái cho cảnh 3D mỗi khi có dữ liệu mới
  useEffect(() => {
    const st = stageState.current;
    st.elapsed = elapsed;
    st.timeline = show.timeline;
    st.seats = data.hall?.seats ?? [];
    st.seatsAt = performance.now();
    st.onCue = (big) => audio.current?.applause(big ? "heavy" : "medium");
  }, [data, show.timeline, elapsed]);

  // Nhận trạng thái mới từ server
  const apply = useCallback((next: CeremonyState) => {
    setData(next);
    if (next.show && !next.show.replay) {
      sync.current = { base: next.show.elapsed_s, at: performance.now(), running: !next.show.paused };
    }
    const others = next.hall?.seats.filter((s) => s.clap_ms != null && !s.you).length ?? 0;
    if (others) audio.current?.applause(clapLevel(others));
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

  // Nhịp vẽ lại phần chữ (đoạn hiện tại, thời gian) và nhịp âm thanh (nhạc, thuyết minh)
  const [now, setNow] = useState(0);
  const [speaking, setSpeaking] = useState<HostLine | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setNow(elapsed()), 500);
    const aid = window.setInterval(() => {
      const a = audio.current;
      if (!a) return;
      const e = elapsed();
      a.tick({ elapsed: e, running: sync.current.running && e < show.duration_s, seg: segmentAt(stageState.current.timeline, e) });
      setSpeaking(a.speaking());
    }, 250);
    return () => {
      window.clearInterval(id);
      window.clearInterval(aid);
    };
  }, [elapsed, show.duration_s]);
  const seg = segmentAt(show.timeline, now);

  const lastClap = useRef(0);
  async function clap() {
    const t = performance.now();
    if (t - lastClap.current < CLAP_GAP_MS) return;
    lastClap.current = t;
    stageState.current.myClapAt = t;
    audio.current?.applause("mine");
    if (!live) return;
    try {
      apply(await ceremonyBeat(code, true));
    } catch {
      // lỗi mạng: lần tín hiệu sau thử lại
    }
  }

  const lastReact = useRef(0);
  // `t`: event.timeStamp, cùng mốc với performance.now()
  async function sendReaction(kind: CeremonyReaction, t: number) {
    if (t - lastReact.current < REACT_GAP_MS) return;
    lastReact.current = t;
    stageState.current.myReaction = { kind, at: t };
    if (!live) return;
    try {
      apply(await ceremonyBeat(code, false, kind));
    } catch {
      // lỗi mạng: icon vẫn hiện ở máy mình
    }
  }

  function toggleAudio() {
    if (audioOn) {
      audio.current?.close();
      audio.current = null;
      setAudioOn(false);
      setSpeaking(null);
    } else {
      audio.current = createHallAudio(code, show.music);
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

  // Đã trao: giải đã qua phần công bố (giải gộp tính theo từng người)
  const given: Given[] = [];
  for (const s of show.timeline) {
    if (!s.data || now < s.at + (s.kind === "prize" || s.kind === "group" ? s.data.announce_s : 0)) continue;
    if (s.kind === "prize") given.push({ key: `${s.i}`, label: s.data.label, nickname: s.data.nickname, medal: s.data.medal });
    if (s.kind === "group") s.data.rows.forEach((r, j) => given.push({ key: `${s.i}-${j}`, label: r.label, nickname: r.nickname, medal: r.medal }));
  }
  const chapters = useMemo(() => show.timeline.filter((s) => s.kind !== "speech" && s.kind !== "outro"), [show.timeline]);
  const hall = data.hall;
  const guest = seg?.kind === "speech" && seg.data ? seg.data.nickname : null;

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
      <div role="group" aria-label="Gửi cảm xúc" className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Cảm xúc:</span>
        {REACTION_ICONS.map((r) => (
          <button key={r.id} type="button" title={r.label} aria-label={r.label} onClick={(e) => void sendReaction(r.id, e.timeStamp)}
            className="grid size-10 place-items-center rounded-full border border-line bg-surface text-xl transition hover:bg-sunken active:scale-90">
            <span aria-hidden>{r.icon}</span>
          </button>
        ))}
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
              <span className="text-sm text-muted">Đang ở: {seg ? segTitle(seg) : "—"} ({fmtClock(now)} / {fmtClock(show.duration_s)})</span>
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
            {seg?.kind === "prize" && seg.data && now - seg.at >= REVEAL_S && (
              <p className="m-0 text-sm">
                <b className="font-semibold">{seg.data.nickname}</b>
                {seg.data.roi_pct != null && <> · ROI <span className={seg.data.roi_pct >= 0 ? "text-pos" : "text-neg"}>{fmtPct2(seg.data.roi_pct)}</span></>}
                {` · ${seg.data.prize} · ${MEDAL_STYLE[seg.data.medal].label}`}
              </p>
            )}
            {seg?.data?.host.filter((line) => now - seg.at >= line.t).map((line, i) => (
              <p key={i} className={cx("m-0 text-sm", speaking === line ? "font-medium text-fg" : "text-fg-2")}>
                {line.voice === "guest" ? `${guest ?? "Người nhận giải"}: “${line.text}”` : `Người dẫn: ${line.text}`}
              </p>
            ))}
            {seg?.kind === "group" && seg.data && (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
                {seg.data.rows.map((r) => <li key={r.seat}>{r.label}: <b className="font-medium">{r.nickname}</b></li>)}
              </ul>
            )}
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
              {given.map((g) => (
                <li key={g.key} className="flex justify-between gap-3">
                  <span>{g.label}<span className="text-muted"> · {MEDAL_STYLE[g.medal].label}</span></span>
                  <span className="text-right font-medium break-all">{g.nickname}</span>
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
