// Thước của một vị thế: % so với giá vốn, từ mức chốt lỗ qua giá vốn, giá hiện tại tới mức chốt lãi. Mọi mã dùng chung một
// thang nên so được bằng mắt. Con số do server tính (wyckoff/paper/holdings.py), ở đây chỉ đổi ra vị trí.
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtPct2, fmtPctInt } from "@/lib/format";
import type { PaperHolding } from "@/lib/types";

export type Scale = { lo: number; hi: number; ticks: number[] };
const LIMIT = { lo: -40, hi: 60 };    // mã lệch xa thì ghim ở mép, không ép các mã khác dồn về giữa
const STEPS = [5, 10, 20];

export function scaleOf(rows: PaperHolding[]): Scale {
  const all = rows.flatMap((p) => [p.unrealized_pct, p.loss?.pct, p.profit?.pct]).filter((x): x is number => x != null);
  const lo = Math.max(LIMIT.lo, Math.min(-6, ...all) * 1.12), hi = Math.min(LIMIT.hi, Math.max(6, ...all) * 1.12);
  const step = STEPS.find((s) => (hi - lo) / s <= 5) ?? STEPS[STEPS.length - 1];
  const ticks: number[] = [];    // "+ 0": Math.ceil(-0,3) là -0, sẽ hiện "-0%"
  for (let t = Math.ceil(lo / step) * step + 0; t <= hi; t += step) ticks.push(t);
  return { lo, hi, ticks };
}

const at = (s: Scale, pct: number) => Math.min(100, Math.max(0, ((pct - s.lo) / (s.hi - s.lo)) * 100));

export function LadderAxis({ scale }: { scale: Scale }) {
  return (
    <span className="relative block h-4">
      {scale.ticks.map((t) => (
        <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${at(scale, t)}%` }}>{t > 0 && "+"}{fmtPctInt(t)}</span>
      ))}
    </span>
  );
}

export function Ladder({ p, scale }: { p: PaperHolding; scale: Scale }) {
  const now = p.unrealized_pct;
  const zero = at(scale, 0), x = now == null ? null : at(scale, now);
  const label = [
    now == null ? "Chưa có giá" : `Lãi lỗ ${fmtPct2(now)} so với giá vốn`,
    p.loss ? `mức chốt lỗ ${fmtBoardPrice(p.loss.trigger)}` : "chưa có mức chốt lỗ",
    p.profit ? `mức chốt lãi ${fmtBoardPrice(p.profit.trigger)}` : "chưa có mức chốt lãi",
  ].join(", ");
  return (
    <span role="img" aria-label={label} className="relative block h-7">
      <span className="absolute inset-x-0 top-[13px] h-0.5 rounded-full bg-line-strong" />
      <span className="absolute top-1.5 h-4 w-px bg-muted" style={{ left: `${zero}%` }} />
      {x != null && <span className={cx("absolute top-3 h-1 rounded-full", (now ?? 0) < 0 ? "bg-neg" : "bg-pos")} style={{ left: `${Math.min(zero, x)}%`, width: `${Math.abs(x - zero)}%` }} />}
      {([["loss", "bg-neg"], ["profit", "bg-pos"]] as const).map(([side, cls]) => {
        const lv = p[side];
        return lv?.pct != null && <span key={side} title={`${side === "loss" ? "Chốt lỗ" : "Chốt lãi"} ${fmtBoardPrice(lv.trigger)} (${fmtPct2(lv.pct)})`}
          className={cx("absolute top-1 h-5 w-[3px] -translate-x-1/2 rounded-[1px]", cls)} style={{ left: `${at(scale, lv.pct)}%` }} />;
      })}
      {x != null && <span className="absolute top-2 size-3 -translate-x-1/2 rounded-full border-2 border-surface bg-fg" style={{ left: `${x}%` }} />}
    </span>
  );
}
