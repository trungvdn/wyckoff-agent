"use client";

// Biểu đồ nhiều đường theo phiên và thanh phát lại, dùng chung cho trang Giải tháng (../month/MonthTrack.tsx) và trang một giải
// nhóm (components/leagues/race/LeagueTrack.tsx). Chỉ vẽ số đã có: điểm, ROI hoặc hạng của từng người ở mỗi phiên.
import { Pause, Play } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt, fmtNum2, fmtRate } from "@/lib/format";
import { roiTicks, valueAt, type TrackPoint } from "@/lib/race";
import type { RaceState } from "./useRace";

export type ChartView = "score" | "roi" | "rank";
export interface ChartLine { i: number; name: string; you: boolean; color: string; track: TrackPoint[] }

const LEFT = 36, RIGHT = 16, TOP = 14, BOTTOM = 30;
const VIEW_NAME: Record<ChartView, string> = { score: "Điểm", roi: "ROI", rank: "Thứ hạng" };
const TICK: Record<ChartView, (v: number) => string> = { score: fmtNum2, roi: fmtRate, rank: (v) => `#${fmtInt(v)}` };

/** Khoảng trục đứng làm tròn theo bước chia, để vạch trên cùng và dưới cùng trùng mép biểu đồ. ROI luôn có vạch 0 */
function valueScale(values: number[], zero: boolean) {
  const all = zero ? [0, ...values] : values.length ? values : [0];
  const lo = Math.min(...all), hi = Math.max(lo + (zero ? 0.5 : 5), ...all);
  const t = roiTicks(lo, hi);
  const step = t.length > 1 ? t[1] - t[0] : hi - lo;
  const a = Math.floor(lo / step + 1e-9), b = Math.ceil(hi / step - 1e-9);
  return Array.from({ length: b - a + 1 }, (_, i) => Math.round((a + i) * step * 1e6) / 1e6);
}

function rankScale(values: number[]) {
  const max = Math.max(2, ...values);
  const every = [1, 2, 5, 10, 20, 50].find((k) => max / k <= 6) ?? 100;
  const out = [1];
  for (let v = every; v < max; v += every) if (v > 1) out.push(v);
  return [...out, max];
}

export function LineChart({ race, state, view, duel, lines, pack, glow, show, className }: {
  race: { sessions: string[]; last: number }; state: RaceState; view: ChartView;
  /** Đối đầu: `lines` là hai người, người đầu vẽ liền có nền, người sau vẽ nét đứt */
  duel: boolean; lines: ChartLine[];
  /** Người ngoài nhóm có tên: đường mờ, không nhãn */
  pack: TrackPoint[][];
  /** Người đang được làm nổi; null là không ai */
  glow: number | null;
  show: (v: number | null | undefined) => string; className?: string;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");
  const { pos, session, playing } = state;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    if (!size || size.w < 50) return null;
    const { w, h } = size;
    const values = [...lines.map((l) => l.track), ...pack].flatMap((t) => t.map((p) => p.v));
    const ticks = view === "rank" ? rankScale(values) : valueScale(values, view === "roi");
    const lo = ticks[0], span = ticks[ticks.length - 1] - lo || 1, inner = h - TOP - BOTTOM;
    // Ngày cách đều từ phiên 1, luôn có phiên mới nhất; ngày sát phiên mới nhất thì bỏ để chữ không dính nhau
    const every = Math.max(1, Math.ceil((race.last - 1) / (w < 410 ? 3 : 6)));
    const days = [race.last];
    for (let s = 1; s <= race.last - every; s += every) days.push(s);
    return {
      w, h, ticks, days,
      x: (s: number) => LEFT + ((s - 1) * (w - LEFT - RIGHT)) / Math.max(1, race.last - 1),
      y: (v: number) => (view === "rank" ? TOP + ((v - lo) * inner) / span : TOP + ((lo + span - v) * inner) / span),
    };
  }, [size, lines, pack, view, race.last]);

  const hovered = hover != null && !playing && hover <= pos ? hover : null;
  const d = (t: TrackPoint[]) => t.map((p, i) => `${i ? "L" : "M"}${geo?.x(p.s).toFixed(1)} ${geo?.y(p.v).toFixed(1)}`).join("");
  // Đường của mình (Cả nhóm) hoặc người bên trái (Đối đầu) nằm trên cùng
  const front = duel ? lines[0] : lines.find((l) => l.you);
  const drawn = [...lines.filter((l) => l !== front), ...(front ? [front] : [])];

  /** Số từng người ở phiên đang rê; Cả nhóm xếp từ cao xuống thấp */
  function tips(s: number) {
    const out = lines.map((l) => ({ l, v: l.track.find((p) => p.s === s)?.v }));
    return duel ? out : out.sort((x, y) => (view === "rank" ? (x.v ?? Infinity) - (y.v ?? Infinity) : (y.v ?? -Infinity) - (x.v ?? -Infinity)));
  }

  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (!geo || !box.current) return;
    const px = e.clientX - box.current.getBoundingClientRect().left;
    const s = 1 + Math.round((px - geo.x(1)) / (geo.x(2) - geo.x(1)));
    setHover(s >= 1 && s <= pos ? s : null);
  }

  return (
    <div ref={box} onPointerMove={onMove} onPointerLeave={() => setHover(null)} className={cx("relative", className)}>
      {geo && (
        <>
          <svg width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`} className="absolute inset-0 block overflow-visible" role="img"
            aria-label={`${VIEW_NAME[view]} của ${duel ? lines.map((l) => l.name).join(" và ") : "cả nhóm"} qua từng phiên, tới phiên ${fmtDate(race.sessions[session - 1])}`}>
            <defs>
              <linearGradient id={`${id}-fill`} x2="0" y2="1">
                <stop style={{ stopColor: "var(--color-pos)" }} stopOpacity={0.22} /><stop offset="1" style={{ stopColor: "var(--color-pos)" }} stopOpacity={0.01} />
              </linearGradient>
              <clipPath id={`${id}-clip`}><rect x={0} y={0} width={Math.max(0, geo.x(pos)) + 0.5} height={geo.h} /></clipPath>
            </defs>
            <g className="fill-muted text-[11px] tabular-nums">
              {geo.ticks.map((v) => {
                const zero = view === "roi" && v === 0;
                return (
                  <g key={v}>
                    <path d={`M${LEFT} ${geo.y(v)}H${geo.w - RIGHT}`} strokeDasharray={zero ? undefined : "4 3"} className={zero ? "stroke-faint/60" : "stroke-line"} />
                    <text x={0} y={geo.y(v) + 4}>{TICK[view](v)}</text>
                  </g>
                );
              })}
              {geo.days.map((s) => <text key={s} x={geo.x(s)} y={geo.h - 5} textAnchor="middle">{fmtDateShort(race.sessions[s - 1])}</text>)}
            </g>
            <g clipPath={`url(#${id}-clip)`} fill="none" strokeLinejoin="round">
              {pack.map((t, i) => <path key={i} d={d(t)} className="stroke-faint" opacity={glow == null ? 0.45 : 0.15} />)}
              {drawn.filter((l) => l.track.length > 0).map((l) => (
                <g key={l.i} opacity={glow == null || glow === l.i ? 1 : 0.12} className="transition-opacity">
                  {duel && l === front && view !== "rank" && <path d={`${d(l.track)}V${geo.h - BOTTOM}H${geo.x(l.track[0].s).toFixed(1)}Z`} fill={`url(#${id}-fill)`} />}
                  <path d={d(l.track)} style={{ stroke: l.color }} strokeWidth={duel ? 2.5 : l.you ? 2.8 : 1.8} strokeDasharray={duel && l !== front ? "6 4" : undefined} />
                </g>
              ))}
            </g>
            {hovered != null && <path d={`M${geo.x(hovered)} ${TOP}V${geo.h - BOTTOM}`} strokeDasharray="3 4" className="stroke-muted" />}
            {drawn.map((l) => {
              if (l.track.length === 0 || pos < l.track[0].s) return null;
              const s = Math.min(pos, l.track[l.track.length - 1].s), x = geo.x(s), y = geo.y(valueAt(l.track, s) as number);
              return (
                <g key={l.i} style={{ fill: l.color }} opacity={glow == null || glow === l.i ? 1 : 0.12}>
                  <circle cx={x} cy={y} r={8} opacity={0.15} /><circle cx={x} cy={y} r={4.6} className="stroke-surface" strokeWidth={2} />
                </g>
              );
            })}
          </svg>
          {hovered != null && (
            <div style={geo.x(hovered) > geo.w / 2 ? { right: geo.w - geo.x(hovered) + 10 } : { left: geo.x(hovered) + 10 }}
              className="pointer-events-none absolute top-3.5 z-10 min-w-40 rounded-[7px] border border-line-strong bg-surface p-3 text-[13px] shadow-lg">
              <p className="m-0 mb-1 text-xs text-muted tabular-nums">Phiên {fmtDate(race.sessions[hovered - 1])}</p>
              {tips(hovered).map(({ l, v }) => (
                <p key={l.i} className="m-0 flex justify-between gap-4 leading-relaxed" style={{ color: l.color }}>
                  <span className="max-w-32 truncate">{l.name}</span><b className="font-semibold tabular-nums">{show(v)}</b>
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Thanh phát lại: nút chạy, thanh chọn phiên, ngày của phiên đang xem */
export function RacePlayer({ race, state }: { race: { sessions: string[]; last: number }; state: RaceState }) {
  const { pos, playing } = state;
  const day = fmtDate(race.sessions[state.session - 1]);
  return (
    <div className="flex items-center gap-3 border-t border-line px-3 py-2.5 sm:px-[19px] sm:py-3">
      <button type="button" onClick={state.toggle} aria-label={playing ? "Tạm dừng" : "Phát lại cuộc đua"}
        className="grid size-10 flex-none cursor-pointer place-items-center rounded-full bg-raised text-fg transition-colors hover:bg-line-strong focus-visible:outline-2 focus-visible:outline-pos">
        {playing ? <Pause className="size-[15px]" fill="currentColor" strokeWidth={0} aria-hidden="true" /> : <Play className="ml-0.5 size-[15px]" fill="currentColor" strokeWidth={0} aria-hidden="true" />}
      </button>
      <span className="text-[13px] whitespace-nowrap text-muted max-sm:hidden" aria-hidden="true">Phát lại</span>
      <input type="range" min={1} max={Math.max(1, race.last)} step={playing ? 0.01 : 1} value={pos} onChange={(e) => state.seek(Number(e.target.value))}
        aria-label="Chọn phiên" aria-valuetext={`phiên ${day}`} className="weight-range min-w-0 flex-1"
        style={{ "--fill": `${race.last > 1 ? (100 * (pos - 1)) / (race.last - 1) : 100}%` } as CSSProperties} />
      <span className="flex-none text-right text-[13px] whitespace-nowrap text-muted tabular-nums">{day}</span>
    </div>
  );
}
