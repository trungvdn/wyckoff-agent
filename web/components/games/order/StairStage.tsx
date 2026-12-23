"use client";

// Cầu thang giá của Bản Lĩnh Vào Lệnh (#103): tám bậc quanh ranh giới mua bán, giá cao dần sang phải. Bậc có hàng đối ứng là
// bậc khớp ngay, bậc còn lại là chỗ đứng chờ. Chạm một bậc để chọn; đổi giá thì cả cầu thang trượt tới vị trí mới.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtPrice } from "@/lib/format";
import { STEP_MAX, STEP_MIN, previewOf, priceK, type OrderBeat } from "@/lib/games/order";
import { Crate, Sack, Trader } from "./art";

const COLS = 8;
const NARROW = 700;

/** `gone`: số bậc đầu đã khớp hết, `move`: cầu thang vừa trượt mấy bậc, `man`: bậc người chơi đang đứng (null là ẩn). */
export function StairStage({ beat, man, live, gone = 0, move = 0, onPick }: {
  beat: OrderBeat; man: number | null; live: boolean; gone?: number; move?: number; onPick: (step: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; vh: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, vh: window.innerHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = size?.w ?? 0, narrow = W < NARROW, vh = size?.vh ?? 800;
  const H = narrow ? Math.max(270, Math.min(330, vh - 470)) : Math.max(280, Math.min(420, vh - 435));
  const m = beat.mission, buy = m.side === "buy", Goods = buy ? Crate : Sack;
  const cw = W / COLS, top = narrow ? 88 : 104, rise = (H - top - (narrow ? 34 : 42)) / (COLS - 1), cs = narrow ? 15 : Math.min(22, rise * 0.62);
  const uAt = (c: number) => (buy ? beat.a - 4 + c : beat.a + 3 - c), colOf = (u: number) => (buy ? u - beat.a + 4 : beat.a + 3 - u);
  const y = (c: number) => top + (COLS - 1 - c) * rise;
  const { take } = live && man != null ? previewOf(beat, man) : { take: [] };
  const stock = (u: number) => (u < beat.a + gone ? 0 : (beat.levels[u - beat.a] ?? 2));
  const pile = (n: number) => Math.ceil(n / 2) * (cs + 1);

  return (
    <div ref={box} style={{ height: H }}>
      {size && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Cầu thang giá" className="block">
          <g key={`${beat.beat}-${beat.a}-${move}`} className={cx(move !== 0 && "motion-safe:animate-stair-pan")}
            style={{ "--stair-dx": `${move * cw}px`, "--stair-dy": `${-move * rise}px` } as React.CSSProperties}>
            {Array.from({ length: COLS + 4 }, (_, i) => {
              const c = i - 2, u = uAt(c), step = u - beat.a, opposite = step >= 0, on = live && u === man, x = c * cw, q = opposite ? stock(u) : 0, k = take[step] ?? 0;
              const pickable = live && c >= 0 && c < COLS && step >= STEP_MIN && step <= STEP_MAX;
              const label = `Giá ${fmtPrice(priceK(m, u))}, ${opposite ? `có ${q} thùng` : "đứng chờ"}`;
              return (
                <g key={c} data-step={step} className={cx("group outline-none", pickable && "cursor-pointer")}
                  {...(pickable ? { role: "button", tabIndex: 0, "aria-pressed": on, "aria-label": label, onClick: () => onPick(step) } : { "aria-hidden": true })}
                  onKeyDown={(e) => {
                    if (pickable && (e.key === " " || (e.key === "Enter" && !on))) {
                      e.preventDefault();
                      e.stopPropagation();
                      onPick(step);
                    }
                  }}>
                  <rect x={x} y={y(c)} width={cw + 1} height={H + 200} className="fill-stair-step" />
                  <rect x={x} y={y(c)} width={cw + 1} height={narrow ? 5 : 7} className={opposite === buy ? "fill-ride-back" : "fill-ride-go"} />
                  <path d={`M${x} ${y(c)}V${H + 200}`} className="stroke-stair-edge" strokeWidth="2" />
                  <text x={x + cw / 2} y={y(c) + (narrow ? 22 : 30)} textAnchor="middle" className="fill-stair-ink font-bold tabular-nums" fontSize={narrow ? 12.5 : 16}>{fmtPrice(priceK(m, u))}</text>
                  {Array.from({ length: q }, (_, j) => (
                    <Goods key={j} s={cs} x={x + cw / 2 + ((j % 2) - (Math.min(q - (j - (j % 2)), 2) - 1) / 2) * (cs + 2) - cs / 2} y={y(c) - (Math.floor(j / 2) + 1) * (cs + 1)}
                      className={take.length > 0 && j >= k ? "opacity-50" : undefined} />
                  ))}
                  {k > 0 && <text x={x + cw / 2} y={y(c) - pile(q) - 6} textAnchor="middle" className="fill-ride-me font-bold tabular-nums" fontSize={narrow ? 14 : 17}>{buy ? "lấy" : "bán"} {k}</text>}
                  {/* Vùng chạm trùm cả cột, sáng lên khi chọn */}
                  <rect x={x + 1} width={Math.max(0, cw - 2)} height={H} rx="8" strokeWidth="3"
                    className={cx("fill-ride-me stroke-transparent group-focus-visible:stroke-ride-me", on ? "opacity-[.13] group-focus-visible:opacity-40" : pickable ? "opacity-0 group-hover:opacity-10 group-focus-visible:opacity-40" : "opacity-0")} />
                </g>
              );
            })}
          </g>
          {man != null && (
            <g pointerEvents="none" className="text-ride-me" transform={`translate(${colOf(man) * cw + cw / 2} ${y(colOf(man)) - (man >= beat.a ? pile(stock(man)) + (take[man - beat.a] ? 22 : 0) : 0) - 2})`}>
              <g className="motion-safe:animate-ride-bob"><Trader scale={narrow ? 0.82 : 1.1} /></g>
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
