"use client";

// Lưới 2x2 thẻ chỉ số của Cân Định Giá (#103): P/E, P/B, tăng trưởng EPS, ROE. Mỗi thẻ có tên kèm giải thích 2-3 chữ, số
// của doanh nghiệp cỡ lớn đối chiếu "Ngành: …", thanh đo tương quan (vạch Trung bình ngành ở giữa, chấm vị trí doanh
// nghiệp) và một badge dễ hiểu. Hai nửa thanh tô nhạt theo vùng: phía kéo định giá về rẻ xanh ngọc, phía rủi ro đỏ (P/E
// thấp là vùng tích cực, ROE cao là vùng tích cực). Màu chấm là gợi ý từng chỉ số, không phải đáp án.
import { cx } from "@/components/ui/Card";
import { METRIC_INFO, METRIC_ORDER, badgeOf, benchPos, leanOf } from "@/lib/games/valuation";
import type { MetricKey, ValuationCase } from "@/lib/games/valuationCases";

const LEAN_TONE = {
  good: { dot: "bg-verdict-cheap", text: "text-verdict-cheap", chip: "border-verdict-cheap/40 bg-verdict-cheap/10" },
  bad: { dot: "bg-verdict-rich", text: "text-verdict-rich", chip: "border-verdict-rich/40 bg-verdict-rich/10" },
  neutral: { dot: "bg-verdict-fair", text: "text-verdict-fair", chip: "border-verdict-fair/40 bg-verdict-fair/10" },
};

export function MetricsBoard({ c }: { c: ValuationCase }) {
  return (
    <ul aria-label="Chỉ số so với trung bình ngành" className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-2.5 p-0">
      {METRIC_ORDER.map((k) => <KpiCard key={k} k={k} c={c} />)}
    </ul>
  );
}

function KpiCard({ k, c }: { k: MetricKey; c: ValuationCase }) {
  const m = c.metrics[k];
  const info = METRIC_INFO[k];
  const tone = LEAN_TONE[leanOf(k, m)];
  const pos = benchPos(k, m);
  const badge = badgeOf(k, m);
  // Nửa trái là vùng "thấp hơn ngành": tích cực với P/E, P/B; rủi ro với tăng trưởng, ROE
  const lowGood = info.lowerIsCheaper;
  return (
    <li className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-line bg-sunken/60 px-3 py-2">
      <p className="m-0 truncate text-xs text-muted">
        <span className="font-semibold text-fg">{info.label}</span> • {info.hint}
      </p>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx("font-mono text-2xl leading-none font-bold tabular-nums", tone.text)}>{info.fmt(m.value)}</span>
        <span className="text-xs whitespace-nowrap text-muted">Ngành: <b className="font-mono font-semibold text-fg-2 tabular-nums">{info.fmt(m.industry)}</b></span>
      </div>
      <div className="relative mb-2.5 h-3" role="img" aria-label={`${info.label} ${info.fmt(m.value)}, trung bình ngành ${info.fmt(m.industry)}: ${badge}`}>
        <span aria-hidden className="absolute inset-x-0 top-1/2 flex h-1.5 -translate-y-1/2 overflow-hidden rounded-full">
          <span className={cx("h-full w-1/2", lowGood ? "bg-verdict-cheap/25" : "bg-verdict-rich/25")} />
          <span className={cx("h-full w-1/2", lowGood ? "bg-verdict-rich/25" : "bg-verdict-cheap/25")} />
        </span>
        <span aria-hidden className="absolute top-0 left-1/2 h-3 w-0.5 -translate-x-1/2 rounded-full bg-fg-2" />
        <span aria-hidden className="absolute top-3.5 left-1/2 -translate-x-1/2 text-[10px] leading-none text-faint">Ngành</span>
        <span
          aria-hidden
          className={cx("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface transition-[left] duration-500", tone.dot)}
          style={{ left: `${pos}%` }}
        />
      </div>
      <span className={cx("w-fit max-w-full truncate rounded-full border px-2 py-0.5 text-[11px] font-semibold", tone.chip, tone.text)}>{badge}</span>
    </li>
  );
}
