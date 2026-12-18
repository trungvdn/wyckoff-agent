// Chọn sự kiện Wyckoff để hiển thị ở bản xem trước trang Thị trường (thẻ Phân tích nâng cao, tab Wyckoff).
// Module thuần (không import runtime) để test bằng `node --test lib/*.test.mjs`.
//
// Phân biệt (theo cờ engine trả trong `chart_events`, wyckoff/web/viewmodel.py::_chart_event):
//   - `status`: trạng thái đánh giá lại của chính sự kiện (confirmed: đã xác nhận, potential: chưa, rejected: bác bỏ);
//   - `current`: sự kiện thuộc cấu trúc (trading range) hiện tại của engine.
// Một sự kiện từng được xác nhận ở chu kỳ cũ KHÔNG đại diện cho cấu trúc hiện tại: sự kiện "gần nhất" của bảng phân
// tích chỉ lấy trong cấu trúc hiện tại; sự kiện chu kỳ trước tách riêng (lịch sử), không xóa.
import type { ChartEvent } from "./types";

export type EventPick = {
  /** Sự kiện chưa bị bác bỏ mới nhất thuộc cấu trúc hiện tại; null khi cấu trúc hiện tại chưa có */
  latest: ChartEvent | null;
  /** Mọi sự kiện thuộc cấu trúc hiện tại (cả đã bác bỏ), theo thứ tự thời gian */
  current: ChartEvent[];
  /** Sự kiện chưa bị bác bỏ của các chu kỳ trước, mới nhất trước, tối đa `historyMax` */
  history: ChartEvent[];
  /** Sự kiện trong khung biểu đồ [`from`, hết] (cả đã bác bỏ), theo thứ tự thời gian */
  inChart: ChartEvent[];
};

const byTime = (a: ChartEvent, b: ChartEvent) => (a.i - b.i) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0);

/** `from`: chỉ số nến đầu tiên của khung biểu đồ (cùng hệ chỉ số `i` của sự kiện). */
export function pickEvents(events: readonly ChartEvent[], from: number, historyMax = 5): EventPick {
  const all = [...events].sort(byTime);
  const current = all.filter((e) => e.current);
  const valid = current.filter((e) => e.status !== "rejected");
  const history = all.filter((e) => !e.current && e.status !== "rejected").reverse().slice(0, historyMax);
  return { latest: valid.at(-1) ?? null, current, history, inChart: all.filter((e) => e.i >= from) };
}
