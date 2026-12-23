"use client";

// Cần gạt lãi suất năm nấc của Thống Đốc Ngân Hàng (#103): kéo hoặc chạm vào nấc. Bàn phím và trình đọc màn hình dùng thanh
// trượt ẩn đặt cùng chỗ (mũi tên trái, phải).
import { useRef } from "react";
import { cx } from "@/components/ui/Card";
import { fmtNotch, fmtRateValue } from "@/lib/games/governor";
import { NOTCHES, RATE_STEP } from "@/lib/games/governorEvents";

const CX = 165, CY = 158, W = 330, H = 178;
/** Làm tròn để server và trình duyệt vẽ giống nhau */
const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [Math.round((CX + r * Math.sin(a)) * 10) / 10, Math.round((CY - r * Math.cos(a)) * 10) / 10] as const;
};
const MARKS = NOTCHES.map((n) => ({ n, dot: at(104, n * 30), label: at(133, n * 30) }));

export function RateLever({ rate, notch, locked, onChange }: { rate: number; notch: number; locked: boolean; onChange: (n: number) => void }) {
  const dragging = useRef(false);
  const set = (n: number) => {
    const v = Math.max(-2, Math.min(2, n));
    if (!locked && v !== notch) onChange(v);
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * W - CX;
    const y = CY - ((e.clientY - b.top) / b.height) * H;
    set(Math.round((Math.atan2(x, Math.max(8, y)) * 180) / Math.PI / 30));
  };
  return (
    <div className="flex flex-col items-center">
      <label className="relative block w-full max-w-[290px]">
        <span className="sr-only">Cần lãi suất</span>
        <input type="range" min={-2} max={2} step={1} value={notch} disabled={locked} onChange={(e) => set(Number(e.target.value))}
          aria-valuetext={`${fmtNotch(notch)}, lãi suất ${fmtRateValue(rate + notch * RATE_STEP)}`} className="peer pointer-events-none absolute inset-0 size-full opacity-0" />
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden
          onPointerDown={(e) => { if (locked) return; dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
          onPointerMove={(e) => { if (dragging.current) move(e); }}
          onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}
          className={cx("relative block w-full touch-none rounded-xl select-none peer-focus-visible:outline-2 peer-focus-visible:outline-game-governor", locked ? "cursor-default" : "cursor-grab active:cursor-grabbing")}>
          <path d={`M${at(104, -72)}A104 104 0 0 1 ${at(104, 72)}`} fill="none" strokeWidth={12} strokeLinecap="round" className="stroke-line" />
          {MARKS.map((m) => (
            <g key={m.n}>
              <circle cx={m.dot[0]} cy={m.dot[1]} r={8} className={m.n === notch ? "fill-game-governor" : "fill-line-strong"} />
              <text x={m.label[0]} y={m.label[1] + 5} textAnchor="middle" className={cx("font-mono text-[15px] font-semibold", m.n === notch ? "fill-fg" : "fill-fg-2")}>{fmtNotch(m.n)}</text>
            </g>
          ))}
          <g className="transition-transform duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)]" style={{ transform: `rotate(${notch * 30}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
            <path d="M160 158 162 68h6l2 90z" className="fill-muted" />
            <circle cx={165} cy={60} r={17} className="fill-game-governor" />
            <circle cx={160} cy={54} r={5} className="fill-gov-collar opacity-45" />
          </g>
          <path d="M120 178q0-32 45-32t45 32z" className="fill-gov-brass-deep" />
          <circle cx={165} cy={160} r={7} className="fill-gov-brass" />
        </svg>
      </label>
      <p className="m-0 font-mono text-[21px] leading-tight font-semibold whitespace-nowrap text-fg tabular-nums">
        {notch ? <>{fmtRateValue(rate)} → {fmtRateValue(rate + notch * RATE_STEP)}</> : <><span className="font-sans text-sm font-medium text-muted">Lãi suất </span>{fmtRateValue(rate)}</>}
      </p>
    </div>
  );
}
