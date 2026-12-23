"use client";

// Đường đua (#86, docs/contests.md#đường-đua): ROI hoặc hạng của cả giải qua từng phiên, phát lại từ vạch xuất phát.
// Giải nhóm (#102) dùng chung, thêm cách xem Điểm; nhóm nhỏ thì ai cũng có nhãn tên.
// Đường của cả đoàn vẽ mờ một lần; khi phát lại chỉ khung cắt và nhãn ở đầu đường di chuyển.
import { Pause, Play } from "lucide-react";
import { memo, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDateShort, fmtDec2, fmtInt, fmtPct2, fmtRate } from "@/lib/format";
import { latestAt, roiTicks, roiTrack, spreadLabels, valueAt, type TrackPoint } from "@/lib/race";
import type { ContestRace, RacePerson } from "@/lib/types";
import { AvatarBadge } from "../AvatarBadge";
import { roiTone } from "../contestUi";
import type { RaceState } from "./useRace";

export type TrackView = "roi" | "rank" | "score";
const VIEW_NAME: Record<TrackView, string> = { score: "Điểm", roi: "ROI", rank: "Thứ hạng" };
/** Phần của dữ liệu đường đua mà biểu đồ dùng: giải tháng (`ContestRace`) và giải nhóm (`LeagueRace`) */
export interface TrackRace extends Pick<ContestRace, "sessions" | "public_to" | "last" | "index" | "freeze_from"> {
  runners: (RacePerson & { points: { s: number; roi_pct: number; rank: number; score?: number | null }[] })[];
  frames: { s: number }[];
  mine: { s: number; roi_pct: number }[];
}
/** Tới số người này thì mọi đường đều có nhãn tên (vừa chiều cao biểu đồ trên điện thoại) */
const NAME_ALL = 8;
const MEDAL = ["var(--color-jersey-lead)", "var(--color-medal-silver)", "var(--color-medal-bronze)"];
const YOU = "var(--color-pos)", RIVAL = "var(--color-jersey-climb)", INDEX = "var(--color-benchmark)";
const TOP = 22, BOTTOM = 30, LABEL_GAP = 31;

interface Geo { w: number; h: number; small: boolean; x: (s: number) => number; y: (v: number) => number; ticks: number[] }

const pathOf = (t: TrackPoint[], g: Geo) => t.map((p, i) => `${i ? "L" : "M"}${g.x(p.s).toFixed(1)} ${g.y(p.v).toFixed(1)}`).join("");

/** Đường mờ của cả đoàn: chỉ vẽ lại khi đổi kích thước hoặc cách xem */
const Pack = memo(function Pack({ paths }: { paths: string[] }) {
  const few = paths.length <= NAME_ALL;      // ít người: từng đường đọc được, không chỉ là nền
  return <g stroke={few ? "var(--color-muted)" : "var(--color-race-pack)"} strokeWidth={few ? 1.5 : 1} opacity={0.7}>{paths.map((d, i) => <path key={i} d={d} />)}</g>;
});

export function RaceTrack({ race, state, title = "Đường đua", views = ["roi", "rank"] }: { race: TrackRace; state: RaceState; title?: string; views?: TrackView[] }) {
  const [view, setView] = useState<TrackView>(views[0]);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");
  const { pos, session, playing } = state;
  const n = race.sessions.length;
  const frozen = race.last > race.public_to;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Đường của mình ở chế độ ROI đi tiếp trong khoảng đóng băng (`mine`); người khác dừng ở phiên công khai
  const tracks = useMemo(() => race.runners.map((r) =>
    view === "rank" ? r.points.map((p) => ({ s: p.s, v: p.rank }))
      : view === "score" ? r.points.flatMap((p) => (p.score == null ? [] : [{ s: p.s, v: p.score }])) : roiTrack(r.you ? race.mine : r.points)), [race, view]);
  const index = useMemo(() => roiTrack(race.index), [race]);

  const geo = useMemo<Geo | null>(() => {
    if (!size || size.w < 50) return null;
    const { w, h } = size, small = w < 600;
    const left = small ? 44 : 60, right = small ? 74 : 162;
    const x = (s: number) => left + (s * (w - left - right)) / n;
    const inner = h - TOP - BOTTOM;
    if (view === "rank") {
      const max = Math.max(2, ...tracks.flatMap((t) => t.map((p) => p.v)));
      const every = [1, 2, 5, 10, 20, 50].find((k) => max / k <= 5) ?? 100;
      const ticks = [1, ...Array.from({ length: Math.floor(max / every) }, (_, i) => (i + 1) * every).filter((v) => v > 1)];
      return { w, h, small, x, y: (v) => TOP + ((v - 1) * inner) / (max - 1), ticks };
    }
    if (view === "score") {
      const all = tracks.flatMap((t) => t.map((p) => p.v));
      const min = Math.min(100, ...all), max = Math.max(0, ...all), pad = Math.max(0.5, (max - min) * 0.05);
      const lo = Math.max(0, min - pad), hi = Math.max(lo + 1, Math.min(100, max + pad));
      return { w, h, small, x, y: (v) => TOP + ((hi - v) * inner) / (hi - lo), ticks: roiTicks(lo, hi) };
    }
    const all = [...tracks.flat(), ...index].map((p) => p.v);
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = Math.max(0.3, (hi - lo) * 0.05);
    return { w, h, small, x, y: (v) => TOP + ((hi + pad - v) * inner) / (hi - lo + 2 * pad), ticks: roiTicks(lo - pad, hi + pad) };
  }, [size, n, view, tracks, index]);
  const paths = useMemo(() => (geo ? tracks.map((t) => pathOf(t, geo)) : []), [geo, tracks]);
  const indexPath = useMemo(() => (geo && view === "roi" ? pathOf(index, geo) : ""), [geo, index, view]);

  const frame = latestAt(race.frames, session);
  // Người nổi bật: ba hạng đầu ở phiên đang xem, mình, người đang so găng (đường vẽ sau nằm trên)
  const top = frame
    ? race.runners.map((r, i) => ({ i, rank: r.points.find((p) => p.s === frame.s)?.rank }))
      .filter((x): x is { i: number; rank: number } => x.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 3)
    : [];
  const me = race.runners.findIndex((r) => r.you);
  const marks = new Map<number, string>(top.map((t, k) => [t.i, MEDAL[k]]));
  if (state.rival != null) marks.set(state.rival, RIVAL);
  if (me >= 0) marks.set(me, YOU);

  const labels = geo ? (() => {
    const plain = race.runners.length <= NAME_ALL ? race.runners.flatMap((_, i) => (marks.has(i) ? [] : [[i, "var(--color-line-strong)"] as const])) : [];
    const rows = [...marks, ...plain].filter(([i]) => (tracks[i][0]?.s ?? Infinity) <= Math.max(pos, 1)).map(([i, color]) => {
      const t = tracks[i];
      const s = t.length ? Math.min(pos, t[t.length - 1].s) : 0;
      const r = race.runners[i];
      return { key: `r${i}`, color, runner: r, rank: frame ? r.points.find((p) => p.s === frame.s)?.rank : undefined, x: geo.x(s), v: valueAt(t, s) };
    });
    if (view === "roi" && index.length) {
      const s = Math.min(pos, index[index.length - 1].s);
      rows.push({ key: "index", color: INDEX, runner: undefined as never, rank: undefined, x: geo.x(s), v: valueAt(index, s) });
    }
    const sorted = rows.filter((r) => r.v != null).map((r) => ({ ...r, y: geo.y(r.v as number) })).sort((a, b) => a.y - b.y);
    const ys = spreadLabels(sorted.map((r) => r.y), LABEL_GAP, geo.h - BOTTOM - 12);
    return sorted.map((r, i) => ({ ...r, y: ys[i], x: Math.min(r.x + 7, geo.w - (geo.small ? 70 : 158)) }));
  })() : [];

  const hovered = hover != null && !playing && hover <= Math.floor(pos) ? hover : null;
  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (!geo || !box.current) return;
    const px = e.clientX - box.current.getBoundingClientRect().left;
    const s = Math.round((px - geo.x(0)) / (geo.x(1) - geo.x(0)));
    setHover(s >= 1 && s <= Math.floor(pos) ? s : null);
  }
  const tip = hovered != null ? [...marks.keys()].map((i) => {
    const r = race.runners[i], p = r.points.find((q) => q.s === hovered);
    const own = r.you ? race.mine.find((q) => q.s === hovered) : undefined;
    const roi = own?.roi_pct ?? p?.roi_pct;
    return roi == null ? null : { key: i, name: r.you ? "Bạn" : r.nickname, rank: p?.rank ?? null, roi, score: view === "score" ? p?.score : null };
  }).filter((x) => x != null).sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.roi - a.roi) : [];
  const tipIndex = hovered != null ? race.index.find((p) => p.s === hovered)?.roi_pct : undefined;

  const dayTicks = geo?.small ? [1, Math.round(n / 2), n] : [1, Math.round(n * 0.25), Math.round(n * 0.5), Math.round(n * 0.75), n];
  const clip = geo ? Math.max(0, geo.x(pos) + 1.5) : 0;
  const freezeAt = race.freeze_from != null ? race.freeze_from - 1 : null;
  const dayLabel = session > 0 ? fmtDateShort(race.sessions[session - 1]) : "Xuất phát";

  return (
    <section aria-labelledby={`${id}-h`} className="game-card relative min-w-0 overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h2 id={`${id}-h`} className="m-0 text-[17px] font-semibold">{title}</h2>
          <p className="m-0 text-[13px] text-muted">
            {frozen
              ? `Cả đoàn dừng ở phiên ${race.public_to ? fmtDateShort(race.sessions[race.public_to - 1]) : "xuất phát"}. Chỉ đường của bạn và VN-Index đi tiếp.`
              : "Mỗi người một đường. Bấm phát để xem lại từ phiên đầu."}
          </p>
        </div>
        <div role="group" aria-label="Cách xem" className="inline-flex rounded-lg border border-line bg-sunken p-0.5">
          {views.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cx("h-10 rounded-md px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-pos",
                view === v ? "bg-raised text-fg shadow-[0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:text-fg")}>
              {VIEW_NAME[v]}
            </button>
          ))}
        </div>
      </div>
      <div ref={box} onPointerMove={onMove} onPointerLeave={() => setHover(null)} className="relative mt-1 h-[340px] sm:h-[430px]">
        {geo && (
          <>
            <svg width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`} className="absolute inset-0 block" role="img"
              aria-label={`${VIEW_NAME[view]} của ${fmtInt(race.runners.length)} người qua từng phiên, tới phiên ${dayLabel}`}>
              <defs>
                <pattern id={`${id}-hatch`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <path d="M0 0v8" stroke="var(--color-line-strong)" strokeWidth={2} />
                </pattern>
                <clipPath id={`${id}-clip`}><rect x={0} y={0} width={clip} height={geo.h} /></clipPath>
              </defs>
              {freezeAt != null && (
                <rect x={geo.x(freezeAt)} y={TOP} width={geo.x(n) - geo.x(freezeAt)} height={geo.h - TOP - BOTTOM} fill={`url(#${id}-hatch)`} opacity={0.45} />
              )}
              <g className="fill-muted font-mono text-xs tabular-nums">
                {geo.ticks.map((v) => (
                  <g key={v}>
                    <path d={`M${geo.x(0)} ${geo.y(v)}H${geo.x(n)}`} stroke={view === "roi" && v === 0 ? "var(--color-faint)" : "var(--color-line)"} />
                    <text x={geo.x(0) - 7} y={geo.y(v) + 4} textAnchor="end">{view === "roi" ? `${v > 0 ? "+" : ""}${fmtRate(v)}` : fmtInt(v)}</text>
                  </g>
                ))}
                {dayTicks.map((s) => <text key={s} x={geo.x(s)} y={geo.h - 10} textAnchor="middle">{fmtDateShort(race.sessions[s - 1])}</text>)}
                {!geo.small && pos < n - 2 && <text x={geo.x(n) + 9} y={TOP + 12}>Đích</text>}
                {freezeAt != null && !geo.small && <text x={geo.x(freezeAt) + 8} y={geo.h - BOTTOM - 10}>Đóng băng</text>}
              </g>
              <path d={`M${geo.x(n)} ${TOP}V${geo.h - BOTTOM}`} stroke="var(--color-fg-2)" strokeWidth={3} strokeDasharray="6 6" />
              <g clipPath={`url(#${id}-clip)`} fill="none" strokeLinejoin="round" strokeLinecap="round">
                <Pack paths={paths} />
                {indexPath && <path d={indexPath} stroke={INDEX} strokeWidth={2} strokeDasharray="5 5" />}
                {[...marks].map(([i, c]) => <path key={i} d={paths[i]} stroke={c} strokeWidth={i === me ? 3.5 : 2.4} />)}
              </g>
              {hovered != null && <path d={`M${geo.x(hovered)} ${TOP}V${geo.h - BOTTOM}`} stroke="var(--color-fg-2)" />}
            </svg>
            <div aria-hidden="true">
              {labels.map((l) => (
                <span key={l.key} style={{ borderColor: l.color, transform: `translate(${l.x}px, ${l.y - 14}px)` }}
                  className={cx("pointer-events-none absolute top-0 left-0 inline-flex h-7 items-center gap-1.5 rounded-full border-[1.5px] bg-game-elev-1 text-[13px] font-semibold whitespace-nowrap",
                    l.runner ? "pr-2.5 pl-0.5" : "px-2.5")}>
                  {l.runner && <AvatarBadge avatar={l.runner.avatar} seed={l.runner.nickname} size={22} />}
                  {geo.small
                    ? <span className="font-mono text-xs tabular-nums">{l.runner ? (l.runner.you ? "Bạn" : fmtInt(l.rank)) : "VNI"}</span>
                    : <span className="max-w-[106px] truncate">{l.runner ? (l.runner.you ? "Bạn" : l.runner.nickname) : "VN-Index"}</span>}
                </span>
              ))}
            </div>
            {hovered != null && (
              <div style={{ left: Math.max(4, Math.min(geo.w - 210, geo.x(hovered) > geo.w / 2 ? geo.x(hovered) - 218 : geo.x(hovered) + 12)) }}
                className="pointer-events-none absolute top-2 w-[206px] rounded-lg border border-line-strong bg-raised px-3 py-2 text-[13px] shadow-[0_10px_30px_-10px_var(--color-game-shadow)]">
                <p className="m-0 mb-1 font-semibold tabular-nums">Phiên {fmtDateShort(race.sessions[hovered - 1])}</p>
                {tip.map((t) => (
                  <p key={t.key} className="m-0 flex justify-between gap-3">
                    <span className="truncate">{t.rank != null && <span className="text-muted tabular-nums">{fmtInt(t.rank)}. </span>}{t.name}</span>
                    {t.score != null ? <span className="font-mono tabular-nums">{fmtDec2(t.score)}</span> : <span className={cx("font-mono tabular-nums", roiTone(t.roi))}>{fmtPct2(t.roi)}</span>}
                  </p>
                ))}
                {tipIndex != null && (
                  <p className="m-0 flex justify-between gap-3"><span>VN-Index</span><span className={cx("font-mono tabular-nums", roiTone(tipIndex))}>{fmtPct2(tipIndex)}</span></p>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line bg-sunken px-3 py-2.5 sm:gap-4 sm:px-5">
        <button type="button" onClick={state.toggle} aria-label={playing ? "Tạm dừng" : "Phát lại cuộc đua"}
          className="grid size-11 flex-none place-items-center rounded-full bg-fg text-bg transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
          {playing ? <Pause className="size-4.5" fill="currentColor" strokeWidth={0} aria-hidden="true" /> : <Play className="ml-0.5 size-4.5" fill="currentColor" strokeWidth={0} aria-hidden="true" />}
        </button>
        <input type="range" min={0} max={race.last} step={playing ? 0.01 : 1} value={pos} onChange={(e) => state.seek(Number(e.target.value))}
          aria-label="Chọn phiên" aria-valuetext={session > 0 ? `phiên ${dayLabel}` : dayLabel} className="h-11 min-w-0 flex-1 cursor-pointer accent-pos" />
        <span className="w-[76px] flex-none text-right font-mono text-sm font-semibold whitespace-nowrap tabular-nums sm:w-[164px]">
          {session > 0 && <span className="text-muted max-sm:hidden">Phiên {fmtInt(session)}/{fmtInt(n)} · </span>}{dayLabel}
        </span>
      </div>
    </section>
  );
}
