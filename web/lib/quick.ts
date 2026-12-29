// Phân tích nhanh trên biểu đồ Đặt lệnh (docs/paper-trading.md#phân-tích-nhanh). Câu chữ và mọi con số do
// wyckoff/web/quick.py tính; giao diện chỉ hiển thị.
/** -1 nghiêng về cung, 0 chưa rõ, 1 nghiêng về cầu */
export type Lean = -1 | 0 | 1;

export type QuickKind = "fundamental" | "wyckoff";
/** Popup mở được trên biểu đồ Đặt lệnh: hai bản phân tích nhanh và Thông tin mã (không gọi API phân tích) */
export type QuickPanel = "info" | QuickKind;
export interface QuickNote { title: string; text: string }

export interface WyckoffQuick {
  /** Gói giới hạn số mã xem mỗi ngày */
  metered: boolean;
  symbol: string; as_of: string; locked: boolean; headline: string;
  /** Số điều kiện đã đạt: hai phía khi có nền, một thanh Markdown hoặc Markup khi chưa có nền, trống khi khóa */
  meter: { side: "demand" | "supply"; label: string; met: number; total: number }[];
  /** [ngày, giá đóng cửa]; `band`, `marks` dùng vị trí trong dãy này */
  line: [string, number][];
  band: { support: number; resistance: number; i0: number; i1: number } | null;
  marks: { kind: string; i: number; above: boolean; price: number; date: string }[];
  phase: { title: string; steps: { id: string; name: string; status: "done" | "current" | "pending" }[] };
  rows: { key: string; label: string; lean: Lean; text: string }[];
  next: QuickNote | null;
}

export type FundamentalQuick = { symbol: string } & (
  | { status: "missing" }
  | { status: "unsupported"; template: string }
  | {
    status: "ok"; period: string; headline: string;
    quarters: { label: string; revenue: number | null; net_profit: number | null }[];
    revenue_yoy: number | null; profit_yoy: number | null;
    rows: { key: string; label: string; text: string; name: string | null; value: number | null; unit: "pct" | "times" | "ratio" }[];
    flagged: boolean; note: QuickNote | null;
  });
