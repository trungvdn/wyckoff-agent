// Toàn cảnh Wyckoff (docs/wyckoff-overview.md): kiểu dữ liệu của `/api/wyckoff/overview` (wyckoff/cycle_map.py)
import type { MyReadingPlan } from "./readingPlan";
import type { BreadthState } from "./types";

export interface ScopeCount { liquid: number; all: number }
export type Scope = keyof ScopeCount;

export interface CycleZone { id: string; name: string; hint: string; side: -1 | 0 | 1; count: ScopeCount }

export interface OverviewRow {
  symbol: string; name: string | null; zone: string; stage: string; as_of: string;
  /** Mã không có phiên mới ở lượt quét này */
  stale: boolean;
  close: number; day_pct: number | null; day_state?: BreadthState | null; value20: number; rs60: number | null; confirm_pct: number | null; invalidate_pct: number | null;
}

export interface StateChange { symbol: string; from: string; to: string; zone: string; day_pct: number | null; day_state?: BreadthState | null; value20: number }

export interface WyckoffOverview {
  /** null: chưa có lượt quét nào */
  as_of: string | null;
  /** Hạng có giới hạn số mã xem mỗi ngày: `rows` chỉ gồm các mã đã xem hôm nay, `changes.rows` rỗng */
  locked: boolean;
  /** Ngưỡng tỷ đồng mỗi phiên của phạm vi `liquid` */
  liquid_bn: number;
  zones: CycleZone[];
  totals: { scanned: ScopeCount; down: ScopeCount; basing: ScopeCount } | null;
  rows: OverviewRow[];
  index: { as_of: string; close: number; sma_pct: number; ret_pct: number } | null;
  changes: { since: string | null; reason: string | null; count: ScopeCount; rows: StateChange[] } | null;
  /** Kế hoạch của bạn; `locked`: hạng không có Hồ sơ đầy đủ, chỉ nhận số kế hoạch đang giữ */
  plans: { locked: boolean; count: number; rows: MyReadingPlan[] };
}
