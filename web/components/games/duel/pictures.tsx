// Hình vẽ của Đấu Trường Nến Mù (#103): nhân vật đeo băng đầu, lưới đỡ, hình của từng lựa chọn, đai kỷ luật. Màu bên nào theo
// `currentColor` (text-duel-me, text-game-duel, text-duel-sys).
import { cx } from "@/components/ui/Card";
import type { Pick } from "@/lib/games/duelNet";

/** Nhân vật trong khung 34 x 40; `up`: giơ tay (đang trên lưới), không thì đứng chờ */
export function Fighter({ up = true }: { up?: boolean }) {
  return (
    <>
      <path d="M17 20v10m0 0-6 8m6-8 6 8" className="fill-none stroke-current" strokeWidth={4.5} strokeLinecap="round" />
      <path d={up ? "M17 21 6 13M17 21l11-8" : "M17 21 8 28M17 21l9 7"} className="stroke-current" strokeWidth={4} strokeLinecap="round" />
      <circle cx={17} cy={10} r={7.5} className="fill-duel-skin" />
      <path d="M9.5 8.5h15" className="stroke-current" strokeWidth={5} />
      <path d="m24 8 6-3m-6 4 6 2" className="stroke-current" strokeWidth={2.5} strokeLinecap="round" />
    </>
  );
}

export function FighterIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 34 40" aria-hidden="true" className={cx("shrink-0", className)}><Fighter up={false} /></svg>;
}

/** Lưới đỡ: mép trái ở (x, y), rộng `w`, võng xuống giữa */
export function Net({ x, y, w }: { x: number; y: number; w: number }) {
  const s = w * 0.22;
  const mesh = [1, 2, 3, 4, 5].map((k) => {
    const u = k / 6, yy = y + 4 * s * u * (1 - u);
    return `M${x + w * u} ${yy}l${-w * 0.09} ${s * 0.7}M${x + w * u} ${yy}l${w * 0.09} ${s * 0.7}`;
  }).join("");
  return (
    <g className="fill-none stroke-current">
      <path d={`M${x} ${y}Q${x + w / 2} ${y + 2 * s} ${x + w} ${y}`} strokeWidth={3} />
      <path d={`${mesh}M${x + 4} ${y + 3}Q${x + w / 2} ${y + 3.4 * s} ${x + w - 4} ${y + 3}`} strokeWidth={1.5} />
      <path d={`M${x} ${y - 6}v12M${x + w} ${y - 6}v12`} strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

const ARROW = "fill-none stroke-pos";
const PICTURES: Record<Pick, React.ReactNode> = {
  O: <><path d="M8 56h72" className="stroke-line-strong" strokeWidth={4} strokeLinecap="round" /><g transform="translate(27 16)"><Fighter up={false} /></g></>,
  N: <><g transform="translate(27 0)"><Fighter /></g><Net x={18} y={42} w={52} /></>,
  F: <><g transform="translate(34 -2) scale(.62)"><Fighter /></g><Net x={18} y={48} w={52} /><path d="M44 28v14" className="stroke-line-strong" strokeWidth={2} strokeDasharray="3 3" /></>,
  H: <><g transform="translate(27 0)"><Fighter /></g><Net x={18} y={46} w={52} /></>,
  U: <><g transform="translate(27 -2)"><Fighter /></g><Net x={18} y={40} w={52} /><path d="M8 58V34m0 0-5 6m5-6 5 6M80 58V34m0 0-5 6m5-6 5 6" className={ARROW} strokeWidth={3.5} strokeLinecap="round" /></>,
  X: <><path d="M44 58h36" className="stroke-line-strong" strokeWidth={4} strokeLinecap="round" /><g transform="translate(46 18)"><Fighter up={false} /></g><path d="M10 20q18-16 30 8m0 0-10-3m10 3 3-10" className={ARROW} strokeWidth={3.5} strokeLinecap="round" /></>,
};

export function PickPicture({ pick, className }: { pick: Pick; className?: string }) {
  return <svg viewBox="0 0 88 64" aria-hidden="true" className={cx("shrink-0", className)}>{PICTURES[pick]}</svg>;
}

export function BeltPicture({ won, className }: { won: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 60 40" aria-hidden="true" className={cx("shrink-0", won ? "text-duel-me" : "text-line-strong", className)}>
      <path d="M5 13h50M27 17 17 35M33 17l10 18" className="fill-none stroke-current" strokeWidth={8} strokeLinecap="round" strokeDasharray={won ? undefined : "1 11"} />
      {won && <rect x={22} y={6} width={16} height={14} rx={4} className="fill-current stroke-surface" strokeWidth={2} />}
    </svg>
  );
}
