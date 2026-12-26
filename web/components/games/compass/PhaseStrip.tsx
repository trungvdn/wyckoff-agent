"use client";

// Dải tranh bốn pha (#103): triền ruộng từ bình minh tới đêm mưa, người chơi đi bộ sang pha kế, pha đã xong có con dấu điểm.
// Dải mỏng (35, 44, 58px theo bề ngang bàn chơi); cảnh vẽ theo khung đo được nên hình không bị kéo dẹt.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { PHASES, groundAt, hillPath, spotOf } from "@/lib/games/compass";
import { WALKER, landscape } from "./art";
import { calm } from "./styles";

const WALK_MS = 1300;

export function PhaseStrip({ round, scores }: { /** Pha đang chơi, 0 tới 3 */ round: number; /** Điểm các pha đã hiện kết quả */ scores: number[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const [step, setStep] = useState(() => spotOf(round));
  const from = useRef(step);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize([el.clientWidth, el.clientHeight]);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const a = from.current, b = spotOf(round), ms = a === b || calm() ? 0 : WALK_MS;
    let id = 0, t0 = 0;
    const go = (now: number) => {
      t0 ||= now;
      const p = ms ? Math.min(1, (now - t0) / ms) : 1, e = p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2;
      from.current = a + (b - a) * e;
      setStep(from.current);
      if (p < 1) id = requestAnimationFrame(go);
    };
    id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
  }, [round]);

  const [w, h] = size;
  const scene = useMemo(() => (w && h ? landscape(w, h) : ""), [w, h]);
  return (
    <div ref={box} className="relative -mx-2 h-[35px] overflow-hidden rounded-[10px] bg-compass-lac shadow-[0_18px_40px_-26px_var(--color-game-shadow)] @min-[600px]:mx-0 @min-[600px]:h-11 @min-[600px]:rounded-[14px] @min-[860px]:h-[58px]">
      <svg aria-hidden className="absolute inset-0 size-full">
        <g dangerouslySetInnerHTML={{ __html: scene }} />
        {w > 0 && (
          <>
            <clipPath id="compass-walked"><rect width={step * w} height={h} /></clipPath>
            <path d={hillPath(w, h)} fill="none" stroke="var(--color-art-gold-68)" strokeWidth="2" clipPath="url(#compass-walked)" />
            <g transform={`translate(${step * w} ${groundAt(step) * h}) scale(${(h / 108) * 1.12})`} dangerouslySetInnerHTML={{ __html: WALKER }} />
          </>
        )}
      </svg>
      <ol aria-label="Bốn pha của chu kỳ" className="absolute inset-0 m-0 grid list-none grid-cols-4 p-0">
        {PHASES.map((name, i) => {
          const on = i === round, soon = i > round;
          return (
            <li key={name} aria-current={on ? "step" : undefined}
              className={cx("relative flex items-end justify-center pb-px text-[13px] leading-tight font-semibold whitespace-nowrap @min-[600px]:justify-start @min-[600px]:px-2 @min-[600px]:pb-[3px] @min-[600px]:text-sm @min-[860px]:px-3 @min-[860px]:pb-[5px] @min-[860px]:text-[15px]",
                i > 0 && "border-l border-compass-gold/45", soon ? "bg-compass-veil text-compass-soft" : "bg-linear-to-b from-transparent from-22% to-compass-scrim to-78% text-compass-cream", on && "font-bold")}>
              {on && <span aria-hidden className="absolute inset-px rounded-[9px] shadow-[inset_0_0_0_1.5px_var(--color-compass-gold)] @min-[600px]:inset-0.5 @min-[600px]:rounded-[11px] @min-[600px]:shadow-[inset_0_0_0_2px_var(--color-compass-gold)]" />}
              <span className="relative">{name}</span>
              {scores[i] != null && (
                <span className="absolute top-0.5 right-[3px] grid h-[15px] min-w-[21px] place-items-center rounded-md bg-compass-gold px-0.5 text-xs font-bold text-compass-ink tabular-nums shadow-[0_0_0_1px_var(--color-compass-ink)] @min-[600px]:top-auto @min-[600px]:right-1.5 @min-[600px]:bottom-[5px] @min-[600px]:size-[26px] @min-[600px]:rounded-full @min-[600px]:shadow-[inset_0_0_0_1.5px_var(--color-compass-gold-2),0_0_0_2px_var(--color-compass-ink)]">
                  {fmtInt(scores[i])}<span className="sr-only"> điểm</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_var(--color-compass-gold-2)]" />
    </div>
  );
}
