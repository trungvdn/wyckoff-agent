"use client";

// Vòng quay chu kỳ (#103): 5 pha quanh một vòng tròn. Trước khi chốt, người chơi chạm một pha để đoán nền kinh tế đang ở
// đâu; chốt xong kim quay tới pha thật, tâm vòng hiện lãi lỗ của quý. Các quý đã qua là hạt số quanh vành.
import { motion, useReducedMotion } from "framer-motion";
import { cx } from "@/components/ui/Card";
import { fmtPct } from "@/lib/format";
import { PHASES, phaseOf, toneOf, type CycleQuarter, type PhaseId } from "@/lib/games/cycle";

export const SPIN_MS = 1700;
const STEP = 360 / PHASES.length;

/** Điểm trên đường tròn bán kính r, góc tính từ đỉnh theo chiều kim đồng hồ; làm tròn để server và trình duyệt vẽ giống nhau. */
function at(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [Math.round(r * Math.sin(a) * 10) / 10, Math.round(-r * Math.cos(a) * 10) / 10];
}

const SECTORS = PHASES.map((p, i) => {
  const a = (i - 0.5) * STEP;
  const b = a + STEP;
  return { ...p, d: `M${at(232, a)}A232 232 0 0 1 ${at(232, b)}L${at(128, b)}A128 128 0 0 0 ${at(128, a)}Z`, mid: at(186, i * STEP), low: i === 2 || i === 3 };
});

export function CycleWheel({ stage, history, guess, onGuess, demo }: {
  stage: "play" | "spin" | "result";
  /** Các quý đã công bố; đang quay thì phần tử cuối là quý đang quay */
  history: CycleQuarter[];
  guess: PhaseId | null;
  onGuess: (p: PhaseId | null) => void;
  /** Hình minh họa ở sảnh: không có lời mời đoán */
  demo?: boolean;
}) {
  const reduce = useReducedMotion();
  const last = history[history.length - 1];
  const shown = stage === "spin" ? history.slice(0, -1) : history;
  const hit = stage === "result" && last ? last.phase : null;
  const open = stage === "play";
  // Mỗi quý quay thêm hai vòng rồi dừng ở pha của quý
  const angle = last ? history.length * 720 + PHASES.findIndex((p) => p.id === last.phase) * STEP : 0;
  const glow = hit ? phaseOf(hit).color : "var(--color-game-cycle)";
  const count = (id: PhaseId) => shown.filter((h) => h.phase === id).length;

  return (
    <section aria-label="Vòng quay chu kỳ" className="game-card-hi relative grid place-items-center overflow-hidden rounded-2xl p-2 sm:p-3">
      <div aria-hidden className="pointer-events-none absolute size-[85%] rounded-full opacity-20 blur-3xl transition-colors duration-500" style={{ background: glow }} />
      <svg viewBox="-260 -260 520 520" className="relative block w-full max-w-[400px] lg:max-w-[510px]">
        {SECTORS.map((s) => {
          const picked = guess === s.id;
          const on = hit === s.id;
          const Icon = s.icon;
          const [x, y] = s.mid;
          const pick = () => open && onGuess(picked ? null : s.id);
          return (
            <g key={s.id} role="button" tabIndex={open ? 0 : -1} aria-pressed={picked} aria-disabled={!open} aria-label={`Đoán ${s.label}`}
              onClick={pick} onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  pick();
                }
              }}
              className={cx("group outline-none", open ? "cursor-pointer" : "cursor-default")}>
              <path d={s.d} strokeWidth={5} className={cx("transition-[fill-opacity] duration-300 group-focus-visible:stroke-fg", open && !picked && "group-hover:[fill-opacity:0.34]")}
                style={{ fill: s.color, fillOpacity: on ? 0.95 : picked ? 0.46 : open ? 0.2 : 0.12, stroke: picked && !on ? s.color : undefined }}
                stroke="var(--color-game-elev-2)" />
              <Icon x={x - 17} y={s.low ? y - 1 : y - 31} width={34} height={34} strokeWidth={2} style={{ color: on ? "var(--color-bg)" : s.color }} aria-hidden />
              <text x={x} y={s.low ? y - 14 : y + 25} textAnchor="middle"
                className={cx("pointer-events-none text-[20px] font-semibold lg:text-[16px]", on ? "fill-bg" : "fill-fg")}>{s.label}</text>
            </g>
          );
        })}
        {last && (
          <motion.g initial={false} animate={{ rotate: angle }} transition={{ duration: reduce ? 0 : SPIN_MS / 1000, ease: [0.16, 0.9, 0.24, 1] }}
            style={{ transformBox: "view-box", transformOrigin: "50% 50%" }}>
            {/* Hình tròn trong suốt giữ khung quay cân tâm */}
            <circle r={126} fill="none" />
            <path d="M0-126L-11-104H11Z" className="fill-fg" />
          </motion.g>
        )}
        {shown.map((h, i) => {
          const nth = shown.slice(0, i).filter((x) => x.phase === h.phase).length;
          const [x, y] = at(240, PHASES.findIndex((p) => p.id === h.phase) * STEP + (nth - (count(h.phase) - 1) / 2) * 9);
          return (
            <g key={h.quarter} aria-hidden>
              <circle cx={x} cy={y} r={15} strokeWidth={3} stroke="var(--color-game-elev-2)" style={{ fill: phaseOf(h.phase).color }} />
              <text x={x} y={y + 5} textAnchor="middle" className="fill-bg font-mono text-[14px] font-semibold tabular-nums">{h.quarter}</text>
            </g>
          );
        })}
      </svg>
      <div aria-live="polite" className="pointer-events-none absolute grid w-[40%] max-w-[210px] gap-0.5 text-center">
        {stage === "result" && last ? (
          <>
            <b className={cx("animate-game-pop font-mono text-[26px] leading-tight font-bold whitespace-nowrap tabular-nums sm:text-[38px]", toneOf(last.quarter_pct))}>{fmtPct(last.quarter_pct)}</b>
            <span className="text-[13px] leading-tight text-fg-2 sm:text-sm">
              {last.guess_ok == null ? last.phase_label : last.guess_ok ? "Đoán đúng pha!" : `Thật ra là ${last.phase_label}`}
            </span>
          </>
        ) : stage === "spin" ? (
          <b className="text-lg leading-tight text-fg sm:text-xl">Đang quay...</b>
        ) : demo ? (
          <b className="text-lg leading-tight text-balance text-fg sm:text-xl">8 quý, 5 pha</b>
        ) : (
          <>
            <b className="text-[17px] leading-tight text-fg sm:text-[21px]">Ta đang ở đâu?</b>
            <span className="text-[13px] leading-tight text-fg-2 sm:text-sm">{guess ? phaseOf(guess).label : "Chạm vòng quay để đoán"}</span>
          </>
        )}
      </div>
    </section>
  );
}
