"use client";

// Đường NAV của ván (% so với vốn ban đầu) so với Chia đều 25% cân bằng lại mỗi quý trên cùng lợi suất (#103). Số % do server tính.
import { LineSeries, type Series } from "@/components/fundamental/charts";
import { fmtPct2 } from "@/lib/format";
import type { CycleRun } from "@/lib/games/cycle";

type Point = { period: string; label: string; nav: number; equal: number };

// Đường của người chơi vẽ sau cùng để nằm trên khi trùng đường Chia đều 25%
const SERIES: Series<Point>[] = [
  { key: "equal", label: "Chia đều", color: "var(--color-muted)", get: (p) => p.equal },
  { key: "nav", label: "Quỹ của bạn", color: "var(--color-game-cycle)", get: (p) => p.nav },
];

export function NavChart({ run, height = 170 }: { run: CycleRun; height?: number }) {
  const s = run.series;
  const points: Point[] = s.nav_pct.map((v, i) => ({
    period: String(i), label: i === 0 ? "Vốn" : `Q${i}`, nav: v, equal: s.equal_pct[i],
  }));
  return <LineSeries points={points} series={SERIES} label="Tăng trưởng tài sản so với vốn ban đầu" height={height} fmt={fmtPct2} />;
}
