"use client";

// Biểu đồ của một con sóng (#103): vùng đi ngang là mặt nước, hai biên là mép bờ; cột bên phải là nơi giá dừng ở nến chấm
// (Đi tiếp / Quay lại). Chỉ vẽ `shown` nến đầu; trục giá chỉ tính từ nến đã hiện nên không lộ diễn biến sau.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { JUDGE, LEAD, isUp, type Wave, type WaveCall } from "@/lib/games/replay";
import { Surfer } from "./art";

const TOTAL = LEAD + 1 + JUDGE;
export type SurferMood = "ride" | "hop" | "fall";

/** Bề rộng khung và chiều cao màn hình, đo lại khi đổi cỡ. */
function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, vh: 800 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: Math.floor(el.clientWidth), vh: window.innerHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    window.addEventListener("resize", read);
    return () => { ro.disconnect(); window.removeEventListener("resize", read); };
  }, []);
  return { ref, ...size };
}

export function WaveChart({ wave, shown, mine, system, near, mood, review = false }: {
  wave: Wave; shown: number;
  mine?: WaveCall; system?: WaveCall;
  /** Có thì vẽ dải sát mép bờ (nửa độ rung mỗi bên) */
  near?: number;
  mood?: SurferMood;
  review?: boolean;
}) {
  const { ref, w: W, vh } = useSize();
  const small = W < 760;
  const H = small ? Math.max(230, Math.min(review ? 300 : 360, vh - 350)) : Math.max(300, Math.min(470, vh - (review ? 420 : 340)));
  return (
    <div ref={ref} style={{ height: H }} className="w-full">
      {W > 0 && <Drawing {...{ wave, shown, mine, system, near, mood, W, H, small }} />}
    </div>
  );
}

function Drawing({ wave, shown, mine, system, near, mood, W, H, small }: {
  wave: Wave; shown: number; mine?: WaveCall; system?: WaveCall; near?: number; mood?: SurferMood; W: number; H: number; small: boolean;
}) {
  const up = isUp(wave.family), edge = up ? wave.resistance : wave.support, ended = shown >= TOTAL;
  const from = small ? 10 : 0, zone = small ? 76 : 128, left = small ? 6 : 14;
  const dx = (W - left - zone - 8) / (TOTAL - from), X = (i: number) => left + (i - from + 0.5) * dx;
  const bars = wave.bars.slice(0, shown).map((b, i) => ({ ...b, i })).slice(from);
  let lo = Math.min(wave.support, ...bars.map((b) => b.l)), hi = Math.max(wave.resistance, ...bars.map((b) => b.h));
  const pad = Math.max((hi - lo) * 0.16, wave.atr * 1.1);
  lo -= pad;
  hi += pad * 1.4;
  const volH = small ? 34 : 52, floor = H - volH - 10;
  const Y = (p: number) => 10 + ((hi - p) / (hi - lo)) * (floor - 10);
  const volMax = Math.max(1, ...bars.map((b) => b.v));
  const top = Y(wave.resistance), bottom = Y(wave.support), wall = W - zone, sea = wall - 8, half = near ? ((near * wave.atr) / (hi - lo)) * (floor - 10) : 0;
  const last = wave.bars[shown - 1];
  // Mép bờ gợn sóng: nhịp 26 px
  const ripple = (y: number) => `M0 ${y}${"q6.5-5 13 0t13 0".repeat(Math.max(1, Math.floor(sea / 26)))}`;

  const landing = (out: boolean, y1: number, y2: number) => {
    const hit = ended && wave.real === out, miss = ended && wave.real !== out, h = Math.max(0, y2 - y1);
    return (
      <g className={cx("transition-opacity", out ? "text-ride-go" : "text-ride-back")} opacity={miss ? 0.3 : 1}>
        <rect x={wall} y={y1} width={zone - 6} height={h} rx="10" fill="currentColor" fillOpacity={hit ? 0.38 : 0.14} stroke="currentColor" strokeWidth={hit ? 4 : 2} />
        {h > 24 && <text x={wall + (zone - 6) / 2} y={(y1 + y2) / 2 + 5} textAnchor="middle" fill="currentColor" className={cx("font-bold", small ? "text-[13px]" : "text-[17px]")}>{out ? "Đi tiếp" : "Quay lại"}</text>}
      </g>
    );
  };
  const mark = (call: WaveCall, letter: string, tone: string, shift: number) => {
    const b = wave.bars[LEAD + call.w], y = up ? Y(b.l) + 16 + shift : Y(b.h) - 16 - shift;
    return (
      <g transform={`translate(${X(LEAD + call.w)} ${Math.max(14, Math.min(floor, y))})`} className={tone}>
        <circle r="12" fill="currentColor" />
        <text y="5" textAnchor="middle" className="fill-surface text-[13px] font-bold">{letter}</text>
      </g>
    );
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="block h-full w-full"
      aria-label={`Giá vừa ${up ? "vượt đỉnh" : "thủng đáy"} vùng đi ngang, đang hiện ${shown - LEAD > 0 ? shown - LEAD : 0} nến từ lúc vượt${ended ? `, kết quả: ${wave.real ? "đi tiếp" : "quay lại"}` : ""}`}>
      <rect y={top} width={sea} height={bottom - top} className="fill-sea-water/25" />
      {[wave.resistance, wave.support].map((p) => (
        <path key={p} d={ripple(Y(p))} fill="none" className="stroke-sea-water" strokeWidth={p === edge ? 4 : 2.5} />
      ))}
      {half > 0 && (
        <rect x={X(LEAD) - dx * 0.7} y={Y(edge) - half} width={dx * 4.4} height={2 * half} rx="6" className="fill-ride-sys/15 stroke-ride-sys" strokeWidth="1.5" strokeDasharray="5 4" />
      )}
      {up ? <>{landing(true, 10, top - 3)}{landing(false, top + 3, floor)}</> : <>{landing(false, 10, bottom - 3)}{landing(true, bottom + 3, floor)}</>}
      {bars.map((b) => {
        const w = Math.max(3, dx * 0.62), a = Math.min(Y(b.o), Y(b.c)), v = (b.v / volMax) * volH;
        return (
          <g key={b.i}>
            <g className={b.c > b.o ? "fill-pos stroke-pos" : b.c < b.o ? "fill-neg stroke-neg" : "fill-muted stroke-muted"}>
              <path d={`M${X(b.i)} ${Y(b.h)}V${Y(b.l)}`} strokeWidth="1.8" />
              <rect x={X(b.i) - w / 2} y={a} width={w} height={Math.max(2, Math.abs(Y(b.o) - Y(b.c)))} rx="1.5" stroke="none" />
            </g>
            <rect x={X(b.i) - w / 2} y={H - 4 - v} width={w} height={v} rx="1.5" className={b.i >= LEAD ? "fill-sea-water" : "fill-sea-water/50"} />
          </g>
        );
      })}
      {Array.from({ length: Math.max(0, TOTAL - shown) }, (_, k) => (
        <path key={k} d={`M${X(shown + k)} ${floor - 3}v-6`} className="stroke-line-strong" strokeWidth="3" strokeLinecap="round" />
      ))}
      {system && mark(system, "H", "text-ride-sys", mine?.w === system.w ? 27 : 0)}
      {mine && mark(mine, "B", "text-ride-me", 0)}
      {mood && last && (
        <g className="text-ride-me transition-transform duration-200 ease-linear" style={{ transform: `translate(${X(shown - 1)}px, ${Math.max(small ? 46 : 58, Y(last.h) - 7)}px)` }}>
          <g className={mood === "fall" ? "animate-ride-fall" : mood === "hop" ? "animate-ride-hop" : "animate-ride-bob"}><Surfer scale={small ? 0.95 : 1.2} /></g>
        </g>
      )}
    </svg>
  );
}
