// Nhãn tiếng Việt dùng chung cho các trang Đầu tư giả lập (#85).
import type { PaperOrder, PaperOrderStatus } from "@/lib/types";

export const SIDE: Record<string, string> = { buy: "Mua", sell: "Bán" };

export const STATUS: Record<PaperOrderStatus, string> = {
  pending: "Chờ khớp",
  filled: "Khớp hết",
  partial: "Khớp một phần",
  expired: "Hết hạn",
  canceled: "Đã hủy",
};

export const STATUS_CLS: Record<PaperOrderStatus, string> = {
  pending: "text-event",
  filled: "text-pos",
  partial: "text-pos",
  expired: "text-muted",
  canceled: "text-muted",
};

const REASON: Record<string, string> = {
  canceled: "hủy giữa phiên",
  locked: "giá nằm ở trần hoặc sàn cả phiên",
  expired: "hết phiên",
  no_data: "thiếu dữ liệu khớp",
  modified: "đã sửa",
  filled_before_modify: "lệnh cũ đã khớp đủ trước lúc sửa",
};

export function statusText(o: PaperOrder): string {
  if (o.status === "pending" && o.canceled_at) return o.replaced_by ? "Đã sửa, chờ chốt phần khớp trước lúc sửa" : "Chờ hủy sau phiên";
  if (o.status === "canceled" && o.reason === "modified") return "Đã sửa";
  const r = o.reason && REASON[o.reason];
  return r && o.status !== "filled" ? `${STATUS[o.status]} (${r})` : STATUS[o.status];
}

export const LEDGER: Record<string, string> = { capital: "Vốn ban đầu", buy: "Mua", sell: "Bán", fee: "Phí", tax: "Thuế bán", rights: "Điều chỉnh quyền" };
