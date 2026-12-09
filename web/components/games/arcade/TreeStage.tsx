"use client";

// Sân khấu của Cây Hạt Mầm (#103): nền tối có chiều sâu (vầng sáng và tia sáng từ trên chiếu xuống gốc cây, đom đóm lơ lửng),
// ụ đất lơ lửng, cây đung đưa quanh gốc, hình dáng cây đổi theo cấp (1 hạt nảy mầm, 2 mầm hai lá có giọt sương, 3 cây non có
// hào quang, 4 cây có quả, 5 cổ thụ có vầng sáng lớn). Hiệu ứng tưới (`burst`): xô nghiêng, giọt rơi, gợn sóng trên đất, vòng
// hào quang, hạt lấp lánh và số thưởng bay lên. Chuyển động chạy bằng CSS keyframes (globals.css) và framer-motion; giảm
// chuyển động thì tắt hết (MotionConfig và quy tắc prefers-reduced-motion cuối globals.css).
import { AnimatePresence, motion, type useAnimationControls } from "framer-motion";
import { useId } from "react";
import { fmtInt } from "@/lib/format";

export type Burst = { key: number; seeds: number };

// [trái %, đáy %, cỡ px, trễ s, chu kỳ s, trôi x, trôi y]
const FIREFLIES: [number, number, number, number, number, number, number][] = [
  [12, 22, 3, 0, 7, 10, -14], [24, 58, 2, 1.2, 8, -8, -10], [38, 36, 3, 2.4, 6.5, 12, -18], [62, 48, 2, 0.6, 7.5, -12, -12],
  [76, 26, 3, 1.8, 8.5, 8, -16], [88, 54, 2, 3, 6, -10, -8], [50, 70, 2, 2, 9, 14, -10], [18, 78, 2, 3.6, 7, 6, -12],
  [82, 74, 3, 0.9, 8, -6, -14],
];
const DROPS = [-18, -8, 2, 12, 20, -2];
// Hạt lấp lánh: [dx, dy, màu, cỡ]
const SPARKLES: [number, number, string, number][] = [
  [-62, -78, "pos", 6], [-40, -108, "pos-hover", 4], [-14, -122, "medal-gold", 5], [16, -118, "pos", 4], [44, -104, "medal-gold", 6],
  [66, -72, "pos-hover", 5], [-74, -40, "medal-gold", 4], [74, -36, "pos", 4], [-28, -64, "pos-hover", 3], [30, -60, "medal-gold", 3],
  [-52, -22, "pos", 3], [54, -18, "pos-hover", 3],
];

export function TreeStage({ level, burst, controls }: { level: number; burst: Burst | null; controls: ReturnType<typeof useAnimationControls> }) {
  return (
    <div className="relative h-[136px] w-full sm:flex-1 sm:min-h-[136px] overflow-hidden rounded-xl border border-pos/15 bg-linear-to-b from-game-elev-2 via-sunken to-bg shadow-[inset_0_1px_0_var(--color-game-rim-hi),inset_0_-24px_32px_-16px_var(--color-game-shadow)]">
      {/* Vầng sáng và tia sáng từ trên chiếu xuống gốc cây */}
      <div aria-hidden className="pointer-events-none absolute -top-10 left-1/2 h-48 w-64 -translate-x-1/2 rounded-full bg-pos/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute inset-0 animate-tree-ray"
        style={{
          background: "conic-gradient(from 152deg at 50% -8%, transparent 0deg, color-mix(in srgb, var(--color-pos) 20%, transparent) 7deg, transparent 15deg, color-mix(in srgb, var(--color-pos-hover) 15%, transparent) 24deg, transparent 33deg, color-mix(in srgb, var(--color-pos) 20%, transparent) 42deg, transparent 52deg)",
          maskImage: "linear-gradient(to bottom, black, transparent 82%)", WebkitMaskImage: "linear-gradient(to bottom, black, transparent 82%)",
        }} />
      {/* Đom đóm */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {FIREFLIES.map(([l, b, size, delay, dur, fx, fy], i) => (
          <span key={i} className="absolute rounded-full bg-pos-hover shadow-[0_0_8px_var(--color-pos-hover)] animate-tree-firefly"
            style={{ left: `${l}%`, bottom: `${b}%`, width: size, height: size, animationDelay: `${delay}s`, animationDuration: `${dur}s`, "--fx": `${fx}px`, "--fy": `${fy}px` } as React.CSSProperties} />
        ))}
      </div>

      <motion.div animate={controls} className="absolute inset-x-0 top-2 bottom-0 origin-bottom">
        <TreeArt level={level} />
      </motion.div>

      <AnimatePresence>
        {burst && (
          <motion.div key={burst.key} aria-hidden className="pointer-events-none absolute inset-0" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {/* Xô tưới nghiêng đổ nước */}
            <motion.div className="absolute top-2 left-1/2 h-12 w-14 origin-[30%_70%]"
              initial={{ opacity: 0, x: 46, y: -14, rotate: 0 }}
              animate={{ opacity: [0, 1, 1, 1, 0], x: [46, 8, 8, 8, 46], y: [-14, 0, 0, 0, -14], rotate: [0, 0, -34, -34, 0] }}
              transition={{ duration: 1.7, times: [0, 0.25, 0.4, 0.8, 1], ease: "easeInOut" }}>
              <WateringCan />
            </motion.div>
            {/* Giọt nước rơi xuống ụ đất */}
            {DROPS.map((dx, i) => (
              <motion.span key={`d${i}`} className="absolute top-[52px] left-1/2 h-3 w-2 rounded-[50%_50%_50%_50%/60%_60%_40%_40%] bg-game-accent shadow-[0_0_6px_var(--color-game-accent)]"
                initial={{ x: dx, y: 0, opacity: 0 }} animate={{ y: 88, opacity: [0, 1, 1, 0] }}
                transition={{ duration: 0.5, delay: 0.6 + i * 0.07, ease: "easeIn" }} />
            ))}
            {/* Gợn sóng trên mặt đất */}
            {[0, 1, 2].map((i) => (
              <motion.span key={`r${i}`} className="absolute bottom-[14px] left-1/2 h-4 w-24 -translate-x-1/2 rounded-[50%] border border-game-accent"
                initial={{ scaleX: 0.2, scaleY: 0.2, opacity: 0 }} animate={{ scaleX: [0.2, 1.2], scaleY: [0.2, 1.2], opacity: [0.9, 0] }}
                transition={{ duration: 0.9, delay: 1.0 + i * 0.22, ease: "easeOut" }} />
            ))}
            {/* Vòng hào quang xanh ngọc tỏa ra từ cây */}
            <motion.span className="absolute bottom-6 left-1/2 size-28 -translate-x-1/2 rounded-full border-2 border-pos shadow-[0_0_24px_var(--color-pos),inset_0_0_24px_var(--color-pos)]"
              initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: [0.3, 1.5], opacity: [0.9, 0] }} transition={{ duration: 1.0, delay: 1.05, ease: "easeOut" }} />
            {/* Hạt lấp lánh bay quanh cây */}
            {SPARKLES.map(([dx, dy, color, size], i) => (
              <motion.span key={`s${i}`} className="absolute bottom-10 left-1/2 rounded-full"
                style={{ width: size, height: size, background: `var(--color-${color})`, boxShadow: `0 0 8px var(--color-${color})` }}
                initial={{ x: 0, y: 0, opacity: 0, scale: 0.3 }}
                animate={{ x: dx, y: dy, opacity: [0, 1, 1, 0], scale: [0.3, 1.2, 0.6] }}
                transition={{ duration: 1.1, delay: 1.0 + i * 0.04, ease: "easeOut" }} />
            ))}
            {/* Số thưởng bay lên */}
            <motion.span className="absolute top-10 left-1/2 -translate-x-1/2 font-mono text-2xl font-black whitespace-nowrap text-pos tabular-nums drop-shadow-[0_0_10px_var(--color-pos)]"
              initial={{ y: 30, opacity: 0, scale: 0.6 }} animate={{ y: -8, opacity: [0, 1, 1, 0], scale: [0.6, 1.25, 1.1] }} transition={{ duration: 1.5, delay: 1.0, times: [0, 0.25, 0.7, 1] }}>
              +{fmtInt(burst.seeds)} <span className="text-sm font-bold">Hạt Mầm</span>
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Cây theo cấp trên ụ đất lơ lửng; tán đung đưa quanh gốc. Màu theo token. */
function TreeArt({ level }: { level: number }) {
  const gid = useId().replace(/:/g, "");
  const lv = Math.min(5, Math.max(1, level));
  const trunk = [0, 10, 26, 48, 62, 72][lv];
  const ground = 134;
  const top = ground - trunk;
  const leaf = "var(--color-pos)";
  const leaf2 = "var(--color-pos-hover)";
  const gold = "var(--color-medal-gold)";
  const canopy: [number, number, number][] = lv >= 5
    ? [[100, top - 4, 34], [72, top + 10, 24], [128, top + 10, 24], [86, top - 22, 20], [116, top - 22, 20]]
    : lv === 4 ? [[100, top - 2, 28], [78, top + 10, 18], [122, top + 10, 18]]
      : lv === 3 ? [[100, top - 4, 20]] : [];
  const fruits: [number, number][] = lv >= 5
    ? [[78, top + 6], [100, top - 18], [122, top + 4], [92, top + 12], [112, top - 6], [70, top + 18], [130, top + 18]]
    : lv === 4 ? [[88, top + 4], [110, top - 6], [118, top + 12]] : [];
  const auraR = lv === 3 ? 44 : lv === 4 ? 62 : lv >= 5 ? 82 : 0;
  const auraY = lv === 3 ? top - 4 : top;
  return (
    <svg viewBox="0 0 200 150" className="h-full w-full" role="img" aria-label={`Cây Hạt Mầm cấp ${lv}`}>
      <defs>
        <radialGradient id={`${gid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0" style={{ stopColor: lv >= 5 ? gold : leaf2, stopOpacity: lv >= 5 ? 0.5 : 0.4 }} />
          <stop offset="1" style={{ stopColor: leaf, stopOpacity: 0 }} />
        </radialGradient>
        <radialGradient id={`${gid}-mound`} cx="50%" cy="30%" r="70%">
          <stop offset="0" style={{ stopColor: "var(--color-medal-bronze)" }} /><stop offset="1" style={{ stopColor: "var(--color-event-dim)" }} />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy={ground + 12} rx="46" ry="5" style={{ fill: "#000", fillOpacity: 0.35 }} />
      {/* Ụ đất và cây lơ lửng nhẹ */}
      <g className="animate-tree-float">
        <ellipse cx="100" cy={ground + 5} rx="52" ry="10" style={{ fill: "var(--color-event-dim)" }} />
        <ellipse cx="100" cy={ground + 1} rx="46" ry="8" fill={`url(#${gid}-mound)`} />
        <ellipse cx="100" cy={ground - 1} rx="34" ry="4" style={{ fill: "#fff", fillOpacity: 0.12 }} />
        <g className="origin-bottom animate-tree-sway [transform-box:fill-box]">
          {auraR > 0 && <circle cx="100" cy={auraY} r={auraR} fill={`url(#${gid}-aura)`} className="animate-tree-ray" />}
          {lv === 1 ? (
            <g>
              <circle cx="104" cy={ground - 14} r="14" fill={`url(#${gid}-aura)`} className="animate-tree-ray" />
              <ellipse cx="100" cy={ground - 3} rx="8" ry="5" style={{ fill: gold }} />
              <path d={`M100 ${ground - 6} C100 ${ground - 16} 104 ${ground - 20} 112 ${ground - 24}`} fill="none" style={{ stroke: leaf2 }} strokeWidth="2.5" strokeLinecap="round" />
              <path d={`M112 ${ground - 24} C108 ${ground - 28} 112 ${ground - 32} 118 ${ground - 30} C118 ${ground - 24} 116 ${ground - 22} 112 ${ground - 24} Z`} style={{ fill: leaf }} />
            </g>
          ) : (
            <g>
              <path d={`M100 ${ground} C${lv >= 4 ? 96 : 100} ${ground - trunk / 2} 100 ${top + 6} 100 ${top}`} fill="none"
                style={{ stroke: lv >= 3 ? "var(--color-medal-bronze)" : leaf2 }} strokeWidth={lv >= 4 ? 8 : lv === 3 ? 5 : 3} strokeLinecap="round" />
              {lv === 2 && (
                <>
                  <path d={`M100 ${top + 2} C90 ${top} 84 ${top - 10} 86 ${top - 14} C94 ${top - 12} 100 ${top - 6} 100 ${top + 2}`} style={{ fill: leaf }} />
                  <path d={`M100 ${top + 2} C110 ${top} 116 ${top - 10} 114 ${top - 14} C106 ${top - 12} 100 ${top - 6} 100 ${top + 2}`} style={{ fill: leaf2 }} />
                  {/* giọt sương phát sáng ở đầu lá */}
                  {[[86, top - 14], [114, top - 14]].map(([x, y], i) => (
                    <g key={i} className="origin-center animate-tree-dew [transform-box:fill-box]" style={{ animationDelay: `${i * 0.8}s` }}>
                      <circle cx={x} cy={y} r="4.2" style={{ fill: "var(--color-game-accent)", fillOpacity: 0.45 }} />
                      <circle cx={x} cy={y} r="2.4" style={{ fill: "#fff", fillOpacity: 0.9 }} />
                    </g>
                  ))}
                </>
              )}
              {canopy.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} style={{ fill: i % 2 ? leaf : leaf2, fillOpacity: i % 2 ? 0.9 : 1 }} />)}
              {fruits.map(([x, y], i) => (
                <g key={i}>
                  <circle cx={x} cy={y} r="4.5" style={{ fill: gold }} />
                  <circle cx={x - 1.4} cy={y - 1.4} r="1.3" style={{ fill: "#fff", fillOpacity: 0.7 }} />
                </g>
              ))}
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}

/** Xô tưới: vòi bên trái, nghiêng đổ nước rồi biến mất (animation do TreeStage điều khiển). */
function WateringCan() {
  return (
    <svg viewBox="0 0 56 48" className="h-full w-full" aria-hidden>
      <path d="M44 20 C54 20 54 36 42 36" fill="none" style={{ stroke: "var(--color-game-accent)" }} strokeWidth="3" strokeLinecap="round" />
      <path d="M10 16 L1 7 L5 4 L14 13 Z" style={{ fill: "var(--color-game-accent)" }} />
      <path d="M9 14 H43 L39 44 H13 Z" style={{ fill: "var(--color-raised)", stroke: "var(--color-game-accent)" }} strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="26" cy="14" rx="17" ry="4" style={{ fill: "var(--color-sunken)", stroke: "var(--color-game-accent)" }} strokeWidth="2" />
      <path d="M16 24 H36" style={{ stroke: "var(--color-game-accent)", strokeOpacity: 0.5 }} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
