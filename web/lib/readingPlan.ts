// Kiểu dữ liệu của Kế hoạch của bạn ở trang Phương pháp Wyckoff (`/api/analysis/{mã}/plan`, wyckoff/reading_plans.py,
// docs/wyckoff-reading.md#kế-hoạch-của-bạn).

export interface PlanNotify { confirm: boolean; stop: boolean; change: boolean }

/** Kế hoạch đã lưu; các mức đã theo giá điều chỉnh, `note` là câu máy chủ soạn */
export interface MyReadingPlan {
  symbol: string; entry: number; stop: number; risk_pct: number; confirm: number | null; notify: PlanNotify;
  saved: string; as_of: string; close: number; status: "open" | "confirm" | "stop"; note: string;
}

/** `index`: chỉ số, không lập kế hoạch; `locked`: hạng chưa mở. `confirm`: mốc xác nhận của cấu trúc ở khung ngày */
export type PlanView = { symbol: string } & (
  | { status: "index" | "locked" }
  | { status: "open"; as_of: string; close: number; confirm: number | null; my_plan: MyReadingPlan | null }
);

export interface PositionSize {
  quantity: number; value_vnd: number; value_pct: number | null; loss_vnd: number; budget_vnd: number;
  floor_price: number; floor_loss_vnd: number; floor_loss_pct: number | null; fee_pct: number; sell_tax_pct: number;
}
