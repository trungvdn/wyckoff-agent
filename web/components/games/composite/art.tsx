// Hình vẽ của Thám tử Composite Man (#103): dấu giày, bóng người đội mũ phớt, tranh đêm trăng ở màn mở đầu.
import { cx } from "@/components/ui/Card";
import { STEPS } from "@/lib/games/compositeCases";

/** Dấu giày trong khung 20 x 29 */
export const SOLE = "M10 1c4.5 0 7 4 6.4 9.5-.4 3.8-1.6 6-2 8.5H6c-.4-2.5-1.7-4.7-2-8.5C3.5 5 5.5 1 10 1zM6 21h8.2c.5 4-.8 7-4.1 7S5.5 25 6 21z";

export function Footprint({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 20 29" aria-hidden className={cx("h-[21px] w-[15px] flex-none", className)}>
      <path d={SOLE} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={filled ? 0 : 2} />
    </svg>
  );
}

/** Bóng Composite Man, chân đứng ở gốc tọa độ, cao khoảng 275 */
export function ManShape() {
  return (
    <>
      <ellipse cy="-233" rx="47" ry="9" transform="rotate(-5 0 -233)" />
      <path d="M-28-234C-30-262-22-275-9-270-2-267 5-273 14-272 28-269 29-252 27-238z" />
      <path d="M-17-230h34v22q0 12-17 12t-17-12z" />
      <path d="M-38-197L-21-222 0-204 21-222 38-197z" />
      <path d="M-36-204C-62-195-67-166-69-124L-60-92-54-132-58-40C-30-30 30-30 58-40L54-132 60-92 69-124C67-166 62-195 36-204z" />
      <path d="M-32-40l-5 38h26l5-36zM8-38l6 36h26l-6-38z" />
    </>
  );
}

const FAR = [[20, 150, 120], [74, 110, 190], [128, 190, 130], [182, 230, 110], [236, 280, 80], [300, 300, 70], [356, 250, 110], [412, 190, 150], [470, 160, 180], [530, 110, 210], [590, 70, 240]];
const NEAR = [[-6, 120, 170, 0], [56, 176, 150, 0], [118, 250, 116, 0], [180, 300, 78, 0], [242, 286, 60, 1], [566, 176, 170, 1]];
const PRINTS = [[70, 474, 0.95, 64], [186, 446, 0.88, 68], [290, 470, 0.82, 66], [384, 440, 0.76, 70]];

function Candle({ x, y, h, w, className }: { x: number; y: number; h: number; w: number; className: string }) {
  return (
    <g className={className}>
      <path d={`M${x + w / 2} ${y - 34}V${y + h + 26}`} strokeWidth="5" />
      <rect x={x} y={y} width={w} height={h} rx="3" stroke="none" />
    </g>
  );
}

/** Bóng người đi qua dãy nến, để lại bốn dấu giày theo đúng thứ tự SC, AR, ST, Spring */
export function TrailScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 520" preserveAspectRatio="xMidYMid slice" role="img" className={cx("block bg-trail-sky", className)}
      aria-label="Bóng một người đội mũ phớt, mặc áo khoác dài đi qua dãy nến, để lại bốn dấu giày SC, AR, ST, Spring">
      <circle cx="462" cy="196" r="150" className="fill-trail-moon" />
      {FAR.map(([x, y, h]) => <Candle key={x} x={x} y={y} h={h} w={30} className="fill-trail-far stroke-trail-far" />)}
      {NEAR.map(([x, y, h, up]) => <Candle key={x} x={x} y={y} h={h} w={42} className={up ? "fill-trail-up stroke-trail-up" : "fill-trail-down stroke-trail-down"} />)}
      <path d="M0 392Q160 376 330 388T640 380V520H0z" className="fill-trail-ground" />
      <path d="M446 412L494 412 640 470V506z" className="fill-trail-coat" opacity=".35" />
      {PRINTS.map(([x, y, s, turn], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d={SOLE} transform={`rotate(${turn}) scale(${s * 1.7}) translate(-10 -14)`} className="fill-game-composite" />
          <text y="-28" textAnchor="middle" fontSize="22" fontWeight="700" className="fill-fg">{STEPS[i]}</text>
        </g>
      ))}
      <g transform="translate(470 416) scale(1.12)" className="fill-trail-coat">
        <ManShape />
        <path d="M-37-203C-61-194-66-166-68-124" fill="none" strokeWidth="3" opacity=".7" className="stroke-trail-moon" />
        <path d="M0-200V-42" fill="none" strokeWidth="2.5" opacity=".6" className="stroke-trail-sky" />
      </g>
    </svg>
  );
}
