// Tranh khu vườn của Dự Đoán Phiên Mai (#103): cụm mầm trong một ô, hoa nở ở ô trúng, con bướm.
import { cx } from "@/components/ui/Card";

/** Chỗ đứng của 10 mầm trong ô 100 x 150: [ngang, lùi xuống]. */
const SPOTS: [number, number][] = [[50, 0], [28, 4], [72, 4], [40, 13], [62, 13], [16, 14], [84, 14], [29, 22], [73, 22], [50, 24]];
const GROUND = 114;
const PETALS = [0, 60, 120, 180, 240, 300];
const GROW = "origin-bottom [transform-box:fill-box]";

export function PlotArt({ seeds, bloom, dim }: { seeds: number; bloom?: boolean; dim?: boolean }) {
  const plants = SPOTS.slice(0, seeds).map(([x, drop], i) => ({ x, y: GROUND + drop, i })).sort((a, b) => a.y - b.y);
  return (
    <svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMax slice" aria-hidden className={cx("pointer-events-none absolute inset-0 size-full overflow-visible", dim && "opacity-45")}>
      {[18, 50, 82].map((x) => <path key={x} d={`M${x - 9} 119q9-5 18 0`} fill="none" strokeWidth={3} className="stroke-garden-ridge" />)}
      {plants.map(({ x, y, i }) => (bloom ? <Flower key={`f${i}`} x={x} y={y} i={i} /> : <Sprout key={`s${i}`} x={x} y={y} />))}
    </svg>
  );
}

function Sprout({ x, y }: { x: number; y: number }) {
  return (
    <g className={cx("motion-safe:animate-garden-sprout", GROW)}>
      <path d={`M${x} ${y}v-15`} strokeWidth={2.5} className="stroke-garden-stem" />
      <path d={`M${x} ${y - 9}c-10 1-12-6-12-9 8-1 12 3 12 9zM${x} ${y - 13}c0-8 6-10 12-9 0 6-4 10-12 9z`} className="fill-garden-leaf" />
    </g>
  );
}

function Flower({ x, y, i }: { x: number; y: number; i: number }) {
  const h = 34 + ((i * 7) % 13);
  const scale = i < 2 ? 1.15 : i < 4 ? 0.95 : 0.72;
  return (
    <g className={cx("motion-safe:animate-garden-bloom", GROW)} style={{ animationDelay: `${i * 90}ms` }}>
      <path d={`M${x} ${y}v-${h}`} strokeWidth={3} className="stroke-garden-stem" />
      <path d={`M${x} ${y - 10}c-9 1-12-5-12-8 8-1 12 2 12 8z`} className="fill-garden-leaf" />
      <g transform={`translate(${x} ${y - h}) scale(${scale})`}>
        {PETALS.map((a) => <ellipse key={a} cy={-9} rx={5.5} ry={8.5} transform={`rotate(${a})`} className={i % 3 === 1 ? "fill-garden-petal-2" : "fill-garden-petal"} />)}
        <circle r={5.5} className="fill-garden-core" />
      </g>
    </g>
  );
}

/** Con bướm; `zone` là ô đang đậu (-1: còn ngoài vườn), `low`: đậu hẳn xuống hoa. */
export function Butterfly({ zone, low }: { zone: number; low?: boolean }) {
  return (
    <svg viewBox="0 0 44 40" aria-hidden className="pointer-events-none absolute z-[4] h-10 w-11 transition-[left,top] duration-[620ms] ease-in-out motion-reduce:transition-none"
      style={{ left: `calc(${(zone + 0.5) * 20}% - 22px)`, top: low ? 46 : 24 }}>
      <g transform="translate(2 0)">
        <g className="origin-center [transform-box:fill-box] motion-safe:animate-garden-flap">
          <path d="M20 18C14 2 0 2 2 13s12 11 18 7zM20 18C26 2 40 2 38 13s-12 11-18 7z" className="fill-garden-wing" />
          <path d="M20 20c-8 0-13 8-8 13s9-5 8-13zM20 20c8 0 13 8 8 13s-9-5-8-13z" className="fill-garden-wing-2" />
        </g>
      </g>
      <path d="M22 14v18M22 14l-4-7M22 14l4-7" strokeWidth={2.6} strokeLinecap="round" className="stroke-garden-body" />
    </svg>
  );
}

/** Mặt trời hoặc mặt trăng, đất trồng. */
export function GardenSky({ day }: { day?: boolean }) {
  return (
    <>
      <span aria-hidden className={cx("absolute top-[34px] left-[calc(80%-14px)] size-7 rounded-full", day ? "bg-garden-petal ring-8 ring-garden-petal/25" : "bg-garden-moon")} />
      <span aria-hidden className="absolute inset-x-0 top-[76%] bottom-0 border-t-[3px] border-garden-ridge bg-linear-to-b from-garden-soil to-garden-soil-deep" />
    </>
  );
}

export const skyClass = (day?: boolean) =>
  day ? "bg-linear-to-b from-garden-day via-garden-day-mid via-60% to-garden-day-low" : "bg-linear-to-b from-garden-night via-garden-night-mid via-60% to-garden-night-low";
