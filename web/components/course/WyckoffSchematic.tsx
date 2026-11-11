import { cx } from "@/components/ui/Card";

type Mark = { name: string; at: number; side: "above" | "below" };
type Diagram = {
  label: string;
  points: [number, number][];
  marks: Mark[];
  support: number;
  resistance: number;
};

// Sơ đồ minh họa, không phải dữ liệu giá. Tên điểm và pha phải khớp DIAGRAM_MARKS trong wyckoff/course.py.
const DIAGRAMS: Record<"accumulation" | "distribution", Diagram> = {
  accumulation: {
    label: "Sơ đồ Accumulation",
    points: [[10, 30], [60, 118], [100, 192], [150, 88], [200, 176], [240, 104], [280, 170], [315, 100], [360, 214], [395, 180], [440, 66], [470, 104], [510, 28]],
    marks: [
      { name: "PS", at: 1, side: "above" },
      { name: "SC", at: 2, side: "below" },
      { name: "AR", at: 3, side: "above" },
      { name: "ST", at: 4, side: "below" },
      { name: "Spring", at: 8, side: "below" },
      { name: "Test", at: 9, side: "below" },
      { name: "SOS", at: 10, side: "above" },
      { name: "LPS", at: 11, side: "below" },
    ],
    support: 186,
    resistance: 92,
  },
  distribution: {
    label: "Sơ đồ Distribution",
    points: [[10, 214], [60, 126], [100, 52], [150, 156], [200, 68], [240, 140], [280, 40], [315, 144], [360, 30], [395, 64], [440, 178], [470, 140], [510, 216]],
    marks: [
      { name: "PSY", at: 1, side: "below" },
      { name: "BC", at: 2, side: "above" },
      { name: "AR", at: 3, side: "below" },
      { name: "ST", at: 4, side: "above" },
      { name: "UT", at: 6, side: "above" },
      { name: "UTAD", at: 8, side: "above" },
      { name: "SOW", at: 10, side: "below" },
      { name: "LPSY", at: 11, side: "above" },
    ],
    support: 152,
    resistance: 58,
  },
};

const PHASES: { name: string; from: number; to: number }[] = [
  { name: "A", from: 45, to: 218 },
  { name: "B", from: 218, to: 338 },
  { name: "C", from: 338, to: 412 },
  { name: "D", from: 412, to: 488 },
  { name: "E", from: 488, to: 520 },
];

/** Sơ đồ trading range dạng nét vẽ; `highlight` là tên một điểm (SC, Spring...) hoặc một pha (A–E). */
export function WyckoffSchematic({ diagram, highlight, className, decorative }: {
  diagram: "accumulation" | "distribution";
  highlight: string;
  className?: string;
  /** Dùng làm hình trang trí (ảnh bìa thẻ khóa học): ẩn với trình đọc màn hình */
  decorative?: boolean;
}) {
  const d = DIAGRAMS[diagram];
  const what = PHASES.some((p) => p.name === highlight) ? `pha ${highlight}` : highlight;
  return (
    <svg
      viewBox="0 0 520 262"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : highlight ? `${d.label}, tô sáng ${what}` : d.label}
      className={cx("h-auto w-full", className)}
    >
      {PHASES.map((p) => {
        const on = p.name === highlight;
        return (
          <g key={p.name}>
            {on && <rect x={p.from} y={8} width={p.to - p.from} height={232} className="fill-event" opacity={0.14} />}
            <line x1={p.from} y1={8} x2={p.from} y2={240} className="stroke-line" strokeDasharray="2 4" />
            <text x={(p.from + p.to) / 2} y={257} textAnchor="middle" className={cx("text-[12px]", on ? "fill-event font-semibold" : "fill-faint")}>
              {p.name}
            </text>
          </g>
        );
      })}
      <line x1={85} y1={d.resistance} x2={500} y2={d.resistance} className="stroke-line-strong" strokeDasharray="6 4" />
      <line x1={85} y1={d.support} x2={500} y2={d.support} className="stroke-line-strong" strokeDasharray="6 4" />
      <polyline points={d.points.map((p) => p.join(",")).join(" ")} fill="none" className="stroke-fg-2" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {d.marks.map((m) => {
        const [x, y] = d.points[m.at];
        const on = m.name === highlight;
        return (
          <g key={m.name}>
            {on ? <circle cx={x} cy={y} r={9} fill="none" className="stroke-event" strokeWidth={2.5} /> : <circle cx={x} cy={y} r={2.5} className="fill-muted" />}
            <text
              x={x}
              y={m.side === "above" ? y - (on ? 15 : 9) : y + (on ? 24 : 18)}
              textAnchor="middle"
              className={cx(on ? "fill-event text-[14px] font-semibold" : "fill-muted text-[12px]")}
            >
              {m.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
