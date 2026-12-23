"use client";

// Chiếc cân của Cân Định Giá (#103): mỗi quả cân đang mở nằm trên đĩa nó kéo, đòn cân và kim nghiêng theo tổng lực kéo bằng
// lò xo tắt dần. Kim chỉ vào vùng Rẻ / Hợp lý / Đắt. Đang cầm búa thì chạm một quả cân để gõ.
import { useCallback, useEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { VERDICTS, metricMeta, verdictMeta } from "@/lib/games/valuation";
import { pullOf, verdictOf, type MetricKey, type ValuationCase } from "@/lib/games/valuationCases";

const PX = 320, PY = 142, ARM = 205;
/** Độ của kim cho mỗi đơn vị lực kéo: mốc 2,5 đơn vị rơi đúng ranh 23 độ giữa hai vùng */
const DEG = 9.2;
const EDGE = 23, MAX = 72;
const WALLS: Record<string, [number, number]> = { UNDERVALUED: [-80, -EDGE], FAIR: [-EDGE, EDGE], OVERVALUED: [EDGE, 80] };

/** Làm tròn để server và trình duyệt vẽ giống nhau */
const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [Math.round((PX + r * Math.sin(a)) * 10) / 10, Math.round((PY - r * Math.cos(a)) * 10) / 10] as const;
};
const ZONES = VERDICTS.map((v) => {
  const [a, b] = WALLS[v.id];
  return { ...v, d: `M${at(124, a)}A124 124 0 0 1 ${at(124, b)}L${at(78, b)}A78 78 0 0 0 ${at(78, a)}Z`, mid: at(101, (a + b) / 2) };
});

export function BalanceScale({ c, open, broken, solid, knocking = false, onKnock, className }: {
  c: ValuationCase;
  /** Các quả đã mở, theo thứ tự mở */
  open: MetricKey[];
  /** Quả rỗng ruột đã vỡ */
  broken: MetricKey[];
  /** Quả đã gõ và đặc ruột */
  solid: MetricKey[];
  knocking?: boolean;
  onKnock?: (k: MetricKey) => void;
  className?: string;
}) {
  const beam = useRef<SVGGElement>(null);
  const needle = useRef<SVGGElement>(null);
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const motion = useRef({ angle: 0, speed: 0 });
  const pull = pullOf(c, open, broken);
  const zone = verdictOf(pull);
  const target = Math.max(-MAX, Math.min(MAX, -pull * DEG));

  const draw = useCallback(() => {
    const { angle } = motion.current;
    const tilt = angle / 4.7;
    const rad = (tilt * Math.PI) / 180;
    const dx = ARM * Math.cos(rad), dy = ARM * Math.sin(rad);
    beam.current?.setAttribute("transform", `rotate(${tilt} ${PX} ${PY})`);
    needle.current?.setAttribute("transform", `rotate(${angle} ${PX} ${PY})`);
    left.current?.setAttribute("transform", `translate(${PX - dx} ${PY - dy})`);
    right.current?.setAttribute("transform", `translate(${PX + dx} ${PY + dy})`);
  }, []);

  useEffect(() => {
    const m = motion.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      m.angle = target;
      m.speed = 0;
      draw();
      return;
    }
    let id = 0;
    let last = performance.now();
    let rest = 0;
    const step = (now: number) => {
      // Bước cố định 1/60 giây: màn hình 120 Hz không làm cân lắc nhanh gấp đôi
      rest = Math.min(rest + (now - last), 100);
      last = now;
      while (rest >= 1000 / 60) {
        m.speed = (m.speed + (target - m.angle) * 0.02) * 0.9;
        m.angle += m.speed;
        rest -= 1000 / 60;
      }
      const still = Math.abs(target - m.angle) < 0.05 && Math.abs(m.speed) < 0.05;
      if (still) Object.assign(m, { angle: target, speed: 0 });
      draw();
      if (!still) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [target, draw]);

  const pan = (side: 1 | -1) => {
    const keys = open.filter((k) => Math.sign(c.metrics[k].w) === side);
    return keys.map((k, i) => {
      const row = Math.floor(i / 3);
      const inRow = Math.min(3, keys.length - row * 3);
      const force = Math.abs(c.metrics[k].w);
      const h = 24 + force * 6, w = 17 + force * 2.5;
      const gone = broken.includes(k), rang = solid.includes(k);
      const canKnock = knocking && !gone && !rang;
      return (
        <g key={k} transform={`translate(${((i % 3) - (inRow - 1) / 2) * 56} ${158 - row * 50})`} onClick={canKnock ? () => onKnock?.(k) : undefined}
          className={cx(canKnock && "cursor-pointer")}>
          <g className={cx("[transform-box:fill-box] origin-bottom", gone ? "motion-safe:animate-weight-crack motion-reduce:hidden" : canKnock ? "motion-safe:animate-weight-wobble" : "motion-safe:animate-weight-drop")}>
            <path d={`M${-w + 5} ${-h}H${w - 5}L${w} 0H${-w}Z`} fill="url(#cg-brass)" strokeWidth={rang ? 2.5 : 1.5} className={rang ? "stroke-fg" : "stroke-game-brass-deep"} />
            <path d={`M-5 ${-h}v-4a6 6 0 1 1 10 0v4z`} fill="url(#cg-brass)" strokeWidth={1.5} className="stroke-game-brass-deep" />
            <text y={-h / 2 + 5} textAnchor="middle" className="fill-on-game-brass text-[16px] font-bold lg:text-[13px]">{metricMeta(c, k).tag}</text>
          </g>
        </g>
      );
    });
  };

  return (
    <svg viewBox="0 0 640 452" role="img" className={cx("block w-full", className)}
      aria-label={`Chiếc cân, kim đang chỉ ${verdictMeta(zone).label}. Đĩa trái là Giá trị, đĩa phải là Giá phải trả.`}>
      <defs>
        <linearGradient id="cg-brass" x1="0" x2="1">
          <stop stopColor="var(--color-game-brass-deep)" />
          <stop offset="0.3" stopColor="var(--color-game-brass)" />
          <stop offset="1" stopColor="var(--color-game-brass-deep)" />
        </linearGradient>
      </defs>
      {ZONES.map((z) => (
        <g key={z.id} className={cx("transition-opacity duration-300", z.id !== zone && "opacity-55")}>
          <path d={z.d} fill={z.color} fillOpacity={z.id === zone ? 0.42 : 0.2} stroke="var(--color-game-elev-2)" strokeWidth={4} />
          <text x={z.mid[0]} y={z.mid[1] + 5} textAnchor="middle" className="fill-fg text-[19px] font-bold lg:text-[15px]">{z.label}</text>
        </g>
      ))}
      <g className="fill-muted/60">
        <path d={`M312 ${PY}h16l5 268h-26z`} />
        <path d="M242 430c0-14 34-22 78-22s78 8 78 22v6H242z" />
      </g>
      <g ref={beam} className="fill-muted">
        <path d={`M${PX - ARM} ${PY - 4}L${PX} ${PY - 11}L${PX + ARM} ${PY - 4}v8L${PX} ${PY + 11}L${PX - ARM} ${PY + 4}z`} />
      </g>
      <g ref={needle} className="fill-fg"><path d={`M${PX - 5} ${PY}L${PX} ${PY - 74}L${PX + 5} ${PY}z`} /></g>
      <circle cx={PX} cy={PY} r={12} strokeWidth={3} className="fill-game-brass stroke-game-brass-deep" />
      {([[left, 1, "Giá trị", PX - ARM], [right, -1, "Giá phải trả", PX + ARM]] as const).map(([ref, side, label, x]) => (
        <g key={label} ref={ref} transform={`translate(${x} ${PY})`}>
          <path d="M0 0L-84 158M0 0L84 158" fill="none" strokeWidth={2.5} className="stroke-muted" />
          <circle r={6} className="fill-game-brass" />
          {pan(side)}
          <path d="M-96 158H96C90 178 50 186 0 186S-90 178-96 158Z" className="fill-game-brass-deep" />
          <text y={212} textAnchor="middle" className="fill-fg-2 text-[22px] font-semibold lg:text-[17px]">{label}</text>
        </g>
      ))}
    </svg>
  );
}
