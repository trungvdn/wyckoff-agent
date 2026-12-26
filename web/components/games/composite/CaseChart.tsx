"use client";

// Biểu đồ một vụ của Thám tử Composite Man (#103), SVG tự vẽ: chỉ vẽ `shown` nến đầu, cửa sổ trượt theo nến cuối. Dấu giày đánh các
// bước đã xong, nhãn 1, 2, 3 ở ba nến tình nghi (chạm được), dải hỗ trợ và kháng cự hiện từ sau AR. Chiều cao do lớp CSS quyết định.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { STEPS, type Case } from "@/lib/games/compositeCases";
import { ManShape, SOLE } from "./art";

export type Mark = { bar: number; step: number; hit: boolean };
const EMPTY: number[] = [];
/** Dấu của AR nằm trên đỉnh nến, các dấu khác nằm dưới đáy */
const above = (step: number) => step === 1;

export function CaseChart({ k, shown, step = 0, suspects = EMPTY, marks, range, wrong = -1, fresh = -1, man = false, className, onPick }: {
  k: Case; shown: number; step?: number;
  /** Ba lựa chọn đang hỏi (-1 là Chưa có Spring, không vẽ) */
  suspects?: number[];
  marks: Mark[]; range: boolean;
  /** Nến chọn sai ở bước vừa trả lời */
  wrong?: number;
  /** Bước vừa trả lời: dấu giày nảy lên */
  fresh?: number;
  man?: boolean; className?: string; onPick?: (choice: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ob = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return <div ref={box} className={cx("overflow-hidden", className)}>{size.w > 0 && plot(size.w, size.h)}</div>;

  function plot(W: number, H: number) {
    const small = W < 700;
    const span = small ? Math.min(Math.max(34, shown + 3), 46) : Math.max(40, shown + 3), from = Math.max(0, shown + 3 - span);
    const pad = small ? 4 : 10, dx = (W - pad * 2) / span, bodyW = Math.max(2.6, dx * 0.64);
    const x = (i: number) => pad + (i - from + 0.5) * dx;
    const bars = k.bars.slice(from, shown).map((b, i) => ({ ...b, i: from + i }));
    let lo = Math.min(...bars.map((b) => b.l)), hi = Math.max(...bars.map((b) => b.h));
    if (range) {
      lo = Math.min(lo, k.support);
      hi = Math.max(hi, k.resistance);
    }
    const volH = small ? 46 : 68, floor = H - volH - 14, head = 58;
    const y = (p: number) => head + ((hi - p) / (hi - lo)) * (floor - 46 - head);
    const maxV = Math.max(...bars.map((b) => b.v));
    const tags = suspects.map((bar, choice) => ({ bar, choice })).filter((t) => t.bar >= 0);
    const hot = new Set([...tags.map((t) => t.bar), ...marks.map((m) => m.bar)]);

    // Nhãn 1, 2, 3 đẩy nhau ra để không chồng, rồi kéo cả nhóm vào trong khung
    const at = tags.map((t) => x(t.bar)), need = small ? 36 : 34;
    for (let n = 0; n < 6; n++) {
      for (let j = 1; j < at.length; j++) {
        const d = need - (at[j] - at[j - 1]);
        if (d > 0) {
          at[j - 1] -= d / 2;
          at[j] += d / 2;
        }
      }
    }
    const shift = Math.max(0, 18 - (at[0] ?? 99)) - Math.max(0, (at[at.length - 1] ?? 0) - (W - 18));

    const left = Math.max(0, x(k.steps[0].truth));
    const wall = [
      { at: y(k.resistance), text: "Kháng cự", dy: -7, x: W - 8, anchor: "end" as const },
      // Dưới hỗ trợ, đoạn giữa SC và AR luôn trống vì giá đang hồi lên
      { at: y(k.support), text: "Hỗ trợ", dy: 17, x: Math.max(32, (left + x(k.steps[1].truth)) / 2), anchor: "middle" as const },
    ];
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" className="block"
        aria-label={`Biểu đồ nến mô phỏng, ${shown} phiên${marks.length ? `, đã đánh dấu ${marks.map((m) => STEPS[m.step]).join(", ")}` : ""}`}>
        {range && (
          <>
            <rect x={left} y={wall[0].at} width={W - left} height={wall[1].at - wall[0].at} className="fill-game-composite" opacity=".07" />
            {wall.map((l) => (
              <g key={l.text}>
                <path d={`M${left} ${l.at}H${W}`} className="stroke-game-composite" strokeWidth="1.5" strokeDasharray="6 5" opacity=".75" />
                <text x={l.x} y={l.at + l.dy} textAnchor={l.anchor} fontSize="13" className="fill-fg-2">{l.text}</text>
              </g>
            ))}
          </>
        )}
        {tags.map((t) => <rect key={t.bar} x={x(t.bar) - dx / 2 - 1} y="8" width={dx + 2} height={H - 14} rx="4" className="fill-fg" opacity=".09" />)}
        {bars.map((b) => {
          const v = Math.max(2, (b.v / maxV) * volH);
          return (
            <g key={b.i} className={b.c >= b.o ? "fill-pos stroke-pos" : "fill-neg stroke-neg"}>
              <path d={`M${x(b.i)} ${y(b.h)}V${y(b.l)}`} strokeWidth="1.6" />
              <rect x={x(b.i) - bodyW / 2} y={y(Math.max(b.o, b.c))} width={bodyW} height={Math.max(2, Math.abs(y(b.o) - y(b.c)))} rx="1" stroke="none" />
              <rect x={x(b.i) - bodyW / 2} y={H - 6 - v} width={bodyW} height={v} rx="1" stroke="none" className={hot.has(b.i) ? "fill-fg-2" : "fill-vol"} />
            </g>
          );
        })}
        {marks.filter((m) => m.bar >= from).map((m) => {
          const b = k.bars[m.bar], top = above(m.step), half = STEPS[m.step].length * 4 + 3;
          // Nến sát mép: nhãn lùi vào cho đủ chữ
          const nudge = Math.max(0, half - x(m.bar)) - Math.max(0, x(m.bar) + half - W);
          return (
            <g key={m.step} transform={`translate(${x(m.bar)} ${top ? y(b.h) - 34 : y(b.l) + 7})`}>
              <g className={m.step === fresh ? "origin-center animate-game-pop [transform-box:fill-box]" : undefined}>
                <path d={SOLE} transform="translate(-8 0) scale(.8)" strokeWidth="2" className={m.hit ? "fill-game-composite" : "fill-game-elev-1 stroke-neg"} />
              </g>
              <text x={nudge} y={top ? -4 : 37} textAnchor="middle" fontSize="14" fontWeight="700" strokeWidth="4" paintOrder="stroke"
                className={cx("stroke-game-elev-1", m.hit ? "fill-game-composite" : "fill-neg")}>{STEPS[m.step]}</text>
            </g>
          );
        })}
        {wrong >= 0 && (
          <path d={`M${x(wrong) - 7} ${(above(step) ? y(k.bars[wrong].h) - 16 : y(k.bars[wrong].l) + 16) - 7}l14 14m0-14l-14 14`} className="stroke-neg" strokeWidth="4" strokeLinecap="round" />
        )}
        {tags.map((t, j) => {
          const b = k.bars[t.bar], top = above(step), tagX = at[j] + shift, cy = top ? Math.max(18, y(b.h) - 27) : Math.min(floor - 8, y(b.l) + 29);
          return (
            <g key={t.bar} data-suspect={t.choice + 1} onClick={onPick && (() => onPick(t.choice))} className="cursor-pointer">
              <path d={`M${x(t.bar)} ${top ? y(b.h) - 3 : y(b.l) + 3}L${tagX} ${top ? cy + 12 : cy - 12}`} className="stroke-fg" strokeWidth="1.5" />
              <rect x={tagX - 20} y={cy - 22} width="40" height="44" fill="transparent" />
              <circle cx={tagX} cy={cy} r="14" className="fill-fg" />
              <text x={tagX} y={cy + 5.5} textAnchor="middle" fontSize="16" fontWeight="700" className="fill-bg">{t.choice + 1}</text>
            </g>
          );
        })}
        {/* Bóng người nhường chỗ khi nhãn nến tình nghi nằm sát mép phải */}
        {man && !at.some((a) => a + shift > W - 46) && <g transform={`translate(${W - (small ? 14 : 19)} ${floor + 3}) scale(${small ? 0.13 : 0.17})`} className="fill-fg" opacity=".8"><ManShape /></g>}
      </svg>
    );
  }
}
