"use client";

// Đường diễn biến nhỏ trong thẻ chỉ số vĩ mô (#83): 12 kỳ gần nhất, nét màu trung tính `macro` kèm vùng đổ bóng nhạt phía
// dưới, chấm ở kỳ cuối. Chỉ vẽ số API trả (`spark`), không làm mượt hay nội suy.
import { useId } from "react";
import { cx } from "@/components/ui/Card";

export function MacroSpark({ values, label, className }: { values: number[]; label: string; className?: string }) {
  const gid = useId().replace(/:/g, "");
  if (values.length < 2) {
    return (
      <div aria-hidden="true" className={cx("grid place-items-center rounded-md border border-dashed border-line text-[11px] text-faint", className)}>
        Chưa đủ kỳ để vẽ
      </div>
    );
  }
  const W = 120, H = 36, PAD = 3;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, PAD + (1 - (v - lo) / span) * (H - 2 * PAD)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    // Chấm kỳ cuối là phần tử HTML đặt theo %: trong SVG co giãn (preserveAspectRatio none) hình tròn sẽ méo thành elip
    <div className={cx("relative", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className="block size-full overflow-visible">
        <defs>
          <linearGradient id={`sp-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-macro)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-macro)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#sp-${gid})`} />
        <path d={line} fill="none" stroke="var(--color-macro)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span aria-hidden="true" className="absolute size-1.5 -translate-1/2 rounded-full bg-macro ring-2 ring-surface"
        style={{ left: `${(lx / W) * 100}%`, top: `${(ly / H) * 100}%` }} />
    </div>
  );
}
