// Hình vẽ của Thử Thách Bản Lĩnh Vào Lệnh (#103): thùng hàng, túi tiền, người, chuông, tranh ở sảnh. SVG, màu lấy từ token.
import { cx } from "@/components/ui/Card";
import type { Mission } from "@/lib/games/order";

export const CARD = "game-card rounded-2xl";
const BUTTON = "inline-flex h-[54px] cursor-pointer items-center justify-center rounded-xl px-4 text-[15px] font-bold whitespace-nowrap tabular-nums transition-[transform,opacity] active:enabled:translate-y-0.5 disabled:cursor-default disabled:opacity-50 sm:px-6 sm:text-[17px]";
export const PRIMARY = `${BUTTON} border-0 bg-ride-me text-on-ride-me shadow-[inset_0_-4px_0_var(--color-game-shadow)] sm:min-w-[200px]`;
export const SECOND = `${BUTTON} border-2 border-line-strong bg-surface text-fg hover:enabled:border-ride-me`;
/** Chữ và vạch màu của người mua, người bán (không dùng xanh, đỏ của lãi lỗ). */
export const SIDE_TEXT = { buy: "text-ride-go", sell: "text-ride-back" } as const;

export function Crate({ x = 0, y = 0, s, className }: { x?: number; y?: number; s: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y})`} className={className}>
      <rect width={s} height={s} rx={s * 0.12} className="fill-stair-wood stroke-stair-wood-deep" strokeWidth={s * 0.1} />
      <path d={`M${s * 0.12} ${s * 0.38}H${s * 0.88}M${s * 0.12} ${s * 0.66}H${s * 0.88}`} className="stroke-stair-wood-deep" strokeWidth={s * 0.08} />
    </g>
  );
}

export function Sack({ x = 0, y = 0, s, className }: { x?: number; y?: number; s: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className={className}>
      <path d="M.32.22Q-.12.55.1.95H.9Q1.12.55.68.22Z" className="fill-stair-sack stroke-stair-sack-deep" strokeWidth={0.08} />
      <path d="M.26.04H.74L.64.24H.36Z" className="fill-stair-sack-deep" />
    </g>
  );
}

/** Người đứng trên bậc thang, gốc (0,0) là chân; màu theo `currentColor`. */
export function Trader({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path d="M-7 0L-4-13L0-22L5-13L8 0M0-22V-36M0-34L-10-25M0-34L11-27" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cy="-45" r="7" className="fill-ride-skin" stroke="currentColor" strokeWidth="1.8" />
      <path d="M-8-47Q0-58 8-47H13" fill="currentColor" stroke="currentColor" strokeWidth="2" />
    </g>
  );
}

export function BellIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path d="M12 3a6 6 0 0 0-6 6v5l-2 3h16l-2-3V9a6 6 0 0 0-6-6Zm-2 16a2 2 0 0 0 4 0Z" fill="currentColor" />
    </svg>
  );
}

/** Một phía của chợ: tên và từng người. */
export function Crowd({ side, count }: { side: Mission["side"]; count: number }) {
  return (
    <p className={cx("m-0 flex flex-col gap-0.5 text-sm font-bold sm:flex-row sm:items-center sm:gap-2 sm:text-base", SIDE_TEXT[side], side === "sell" && "items-end sm:flex-row-reverse")}>
      {side === "buy" ? "Người mua" : "Người bán"}<span className="sr-only">: {count}</span>
      <span aria-hidden className="flex">
        {Array.from({ length: count }, (_, i) => (
          <svg key={i} viewBox="-9 -20 18 30" className="h-[25px] w-[14px] sm:h-[30px] sm:w-[17px]">
            <circle cy="-12" r="5" fill="currentColor" /><path d="M-7 9V0Q-7-6 0-6T7 0V9Z" fill="currentColor" />
          </svg>
        ))}
      </span>
    </p>
  );
}

export function MissionIcon({ id, className }: { id: Mission["id"]; className?: string }) {
  if (id === "gap") return <BellIcon className={cx("text-neg", className)} />;
  return (
    <svg viewBox="0 0 64 56" aria-hidden className={className}>
      {id === "dong"
        ? [[4, 34], [24, 34], [44, 34], [14, 15], [34, 15]].map(([x, y]) => <Crate key={`${x}-${y}`} x={x} y={y} s={18} />)
        : <><Sack x={6} y={22} s={28} /><path d="M40 50H60M40 40H60" className="stroke-line-strong" strokeWidth="4" strokeDasharray="6 5" /></>}
    </svg>
  );
}

const PILE = [0, 0, 0, 2, 3, 4, 3];

export function LobbyArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 420" preserveAspectRatio="xMidYMid slice" aria-hidden className={cx("block bg-linear-to-b from-stair-sky to-stair-sky-low", className)}>
      <circle cx="110" cy="92" r="38" className="fill-sea-sun" />
      {PILE.map((n, c) => {
        const x = c * 92, y = 350 - c * 38;
        return (
          <g key={c}>
            <rect x={x} y={y} width="93" height="420" className="fill-stair-step" />
            <rect x={x} y={y} width="93" height="8" className={c < 3 ? "fill-ride-go" : "fill-ride-back"} />
            <path d={`M${x} ${y}V420`} className="stroke-stair-edge" strokeWidth="2" />
            {Array.from({ length: n }, (_, j) => <Crate key={j} x={x + 32 + ((j % 2) - (Math.min(n - (j - (j % 2)), 2) - 1) / 2) * 30} y={y - (Math.floor(j / 2) + 1) * 29} s={28} />)}
          </g>
        );
      })}
      <g transform="translate(230 272)" className="text-ride-me"><g className="motion-safe:animate-ride-bob"><Trader scale={1.9} /></g></g>
      <g transform="translate(46 348)" className="text-ride-go"><Trader scale={1.3} /></g>
      <g transform="translate(138 310)" className="text-ride-go"><Trader scale={1.3} /></g>
    </svg>
  );
}
