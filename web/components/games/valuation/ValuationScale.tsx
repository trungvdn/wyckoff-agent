"use client";

// Chiếc cân 2 đĩa của Cân Định Giá (#103): đĩa trái "Giá trị nhận được", đĩa phải "Thị giá phải trả". Rẻ thì đĩa Giá trị nặng
// hơn (nghiêng trái), Hợp lý cân bằng, Đắt thì đĩa Giá nặng hơn (nghiêng phải). Đòn cân xoay quanh trục, đĩa luôn treo
// thẳng đứng (tính vị trí đầu đòn theo góc). Chưa chọn thì cân đung đưa nhẹ; giảm chuyển động thì đứng yên.
import { cx } from "@/components/ui/Card";
import { VERDICT_TONE } from "@/lib/games/valuation";
import type { Verdict } from "@/lib/games/valuationCases";

const W = 320;
const PIVOT = { x: 160, y: 46 };
const ARM = 108;
const MAX_DEG = 11;
const STRING = 46;

export function ValuationScale({ tilt, verdict, idle, compact = false }: {
  /** -1 nghiêng trái, 0 cân bằng, 1 nghiêng phải */
  tilt: -1 | 0 | 1;
  /** Kết luận đang xem trước hoặc đã chọn: tô màu đĩa nặng hơn */
  verdict: Verdict | null;
  /** Chưa chọn gì: đung đưa nhẹ */
  idle: boolean;
  /** Bản thu nhỏ (khoảng 65%) trong thẻ doanh nghiệp */
  compact?: boolean;
}) {
  const deg = tilt * MAX_DEG;
  const rad = (deg * Math.PI) / 180;
  const dx = ARM * Math.cos(rad);
  const dy = ARM * Math.sin(rad);
  const left = { x: PIVOT.x - dx, y: PIVOT.y - dy };
  const right = { x: PIVOT.x + dx, y: PIVOT.y + dy };
  const tone = verdict ? VERDICT_TONE[verdict] : null;
  const heavy = tilt < 0 ? "left" : tilt > 0 ? "right" : verdict ? "both" : null;
  const label = verdict == null ? "Cân đang chờ bạn chốt định giá"
    : tilt < 0 ? "Cân nghiêng về đĩa Giá trị: rẻ" : tilt > 0 ? "Cân nghiêng về đĩa Thị giá: đắt" : "Cân thăng bằng: hợp lý";

  return (
    <svg viewBox={`0 0 ${W} 170`} role="img" aria-label={label} className={cx("mx-auto block h-auto w-full", compact ? "max-w-[240px]" : "max-w-[340px]")}>
      {/* Quầng sáng sau trục: vàng khi chưa chốt, theo màu kết luận khi nghiêng thử hoặc đã chốt */}
      <circle
        cx={PIVOT.x} cy={PIVOT.y + 24} r={70} aria-hidden
        className={cx("transition-[fill,opacity] duration-500", tone ? tone.fill : "fill-medal-gold")}
        style={{ filter: "blur(26px)", opacity: tone ? 0.3 : 0.14 }}
      />
      {/* Chân và cột */}
      <path d="M120 162 Q160 146 200 162 Z" className="fill-raised stroke-line-strong" strokeWidth={1.5} />
      <rect x={156} y={PIVOT.y} width={8} height={112} rx={3} className="fill-line-strong" />
      <g className={cx(idle && "motion-safe:animate-scale-sway")} style={{ transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}>
        {/* Đòn cân */}
        <line
          x1={PIVOT.x - ARM} x2={PIVOT.x + ARM} y1={PIVOT.y} y2={PIVOT.y} strokeWidth={5} strokeLinecap="round"
          className={cx("stroke-fg-2 transition-transform duration-500 ease-[cubic-bezier(.3,1.4,.5,1)]")}
          style={{ transform: `rotate(${deg}deg)`, transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}
        />
        <Pan cx={left.x} cy={left.y} title="Giá trị" sub="nhận được" active={heavy === "left" || heavy === "both"} fill={tone?.fill} />
        <Pan cx={right.x} cy={right.y} title="Thị giá" sub="phải trả" active={heavy === "right" || heavy === "both"} fill={tone?.fill} />
      </g>
      <circle cx={PIVOT.x} cy={PIVOT.y} r={9} className={cx("transition-colors duration-300", tone ? tone.fill : "fill-medal-gold")} />
      <circle cx={PIVOT.x} cy={PIVOT.y} r={3.5} className="fill-surface" />
    </svg>
  );
}

function Pan({ cx: x, cy: y, title, sub, active, fill }: { cx: number; cy: number; title: string; sub: string; active: boolean; fill?: string }) {
  return (
    <g className="transition-transform duration-500 ease-[cubic-bezier(.3,1.4,.5,1)]" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <line x1={0} y1={0} x2={-34} y2={STRING} className="stroke-muted" strokeWidth={1.2} />
      <line x1={0} y1={0} x2={34} y2={STRING} className="stroke-muted" strokeWidth={1.2} />
      <circle r={4} className="fill-fg-2" />
      <path
        d={`M-44 ${STRING} Q0 ${STRING + 30} 44 ${STRING} Z`}
        className={cx("stroke-line-strong transition-[fill,opacity] duration-300", active && fill ? fill : "fill-raised")}
        strokeWidth={1.5} fillOpacity={active ? 0.9 : 1}
      />
      <text y={STRING + 13} textAnchor="middle" className={cx("text-[11px] font-bold", active && fill ? "fill-on-verdict" : "fill-fg")}>{title}</text>
      <text y={STRING - 6} textAnchor="middle" className="fill-muted text-[9px]">{sub}</text>
    </g>
  );
}
