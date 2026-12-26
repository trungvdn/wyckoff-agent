// Tỷ lệ giai đoạn của Toàn cảnh Wyckoff (docs/wyckoff-overview.md#tỷ-lệ-giai-đoạn): kiểu dữ liệu của `/api/wyckoff/breadth`
// (wyckoff/stage_breadth.py), đổi số đếm ra tỷ lệ và sắp bảng ngành.
import type { Scope, ScopeCount } from "./overview";

/** Số mã [Markup, trong range hoặc chưa rõ xu hướng, Markdown] của một phiên */
export type TrendCounts = [number, number, number];
export interface StageDay { day: string; index: number | null; liquid: TrendCounts; all: TrendCounts }

/** Số mã [Accumulation, Markup, Distribution, Markdown, chưa phân định]; Accumulation và Distribution gồm cả Re- */
export type StageCounts = [number, number, number, number, number];
export interface SectorStageRow {
  id: string; label: string; count: ScopeCount; stages: Record<Scope, StageCounts>;
  /** Thay đổi của ngành trừ VN-Index, điểm %, trên mọi mã của ngành */
  rs60: number | null; rs20: number | null;
}

export interface WyckoffBreadth {
  as_of: string | null;
  locked: boolean;
  liquid_bn: number;
  /** Câu kết luận so phiên cuối với phiên cách chừng này phiên */
  compare_sessions: number;
  history: StageDay[];
  /** null: hạng có giới hạn số mã xem mỗi ngày, hoặc chưa có lượt quét */
  sectors: SectorStageRow[] | null;
}

/** % từng nhóm trong tổng; chưa có mã nào -> null */
export function shares(counts: readonly number[]): number[] | null {
  const total = counts.reduce((a, b) => a + b, 0);
  return total ? counts.map((n) => (n / total) * 100) : null;
}

export type SectorSort = "rs60" | "rs20" | "markdown" | "count";

/** Bỏ ngành không có mã trong phạm vi, xếp giảm dần theo cột đang chọn; ngành thiếu số xuống cuối, bằng nhau thì giữ thứ tự cũ. */
export function sortSectors(rows: readonly SectorStageRow[], scope: Scope, by: SectorSort): SectorStageRow[] {
  const key = (r: SectorStageRow) => (by === "count" ? r.count[scope] : by === "markdown" ? r.stages[scope][3] / r.count[scope] : r[by]) ?? -Infinity;
  return rows.filter((r) => r.count[scope] > 0).sort((a, b) => { const x = key(a), y = key(b); return x === y ? 0 : y > x ? 1 : -1; });
}
