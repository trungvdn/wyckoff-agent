// Nhãn tiếng Việt dùng chung cho các trang Đầu tư giả lập (#85).
import { fmtBoardPrice, fmtDate, fmtPct2 } from "@/lib/format";
import type { PaperKind, PaperPriceState, PaperOrder, PaperOrderStatus, PaperSide } from "@/lib/types";

export const SIDE: Record<string, string> = { buy: "Mua", sell: "Bán" };

/** Giá giới hạn: giá đặt của LO, giá LO của phần chưa khớp khi MTL đã gặp giá thị trường; không có thì null. */
export const orderLimit = (o: Pick<PaperOrder, "price" | "limit_price" | "remaining">) => o.price ?? (o.remaining > 0 ? o.limit_price : null) ?? null;
/** Cột Giá đặt: "25.45", hoặc tên loại lệnh khi lệnh không có giá ("MTL", "ATO", "ATC"). */
export const orderPriceText = (o: Pick<PaperOrder, "kind" | "price" | "limit_price" | "remaining">) => {
  const k = orderLimit(o);
  return k == null ? o.kind : fmtBoardPrice(k);
};
/** Lệnh không nhập giá khớp theo giá nào: "Thị trường" (MTL), "Theo giá ATO", "Theo giá ATC". */
export const noPriceText = (kind: PaperKind) => (kind === "MTL" ? "Thị trường" : `Theo giá ${kind}`);
/** Lệnh không nhập giá thì tiền tạm tính theo giá nào: mua theo giá trần (như tiền phong tỏa), bán theo tham chiếu. */
export const noPriceBasis = (side: PaperSide) => (side === "buy" ? "theo giá trần" : "theo tham chiếu");
/** Lệnh MTL còn phần chưa khớp đã chuyển thành LO. */
export const isConverted = (o: Pick<PaperOrder, "limit_price" | "remaining">) => o.limit_price != null && o.remaining > 0;
/** Chú thích giá của phần đã chuyển thành LO; lệnh khác thì rỗng. */
export const limitNote = (o: Pick<PaperOrder, "limit_price" | "remaining">) =>
  isConverted(o) ? `Phần chưa khớp chờ như lệnh LO giá ${fmtBoardPrice(o.limit_price)}` : undefined;

export const STATUS: Record<PaperOrderStatus, string> = {
  pending: "Chờ khớp",
  filled: "Khớp hết",
  partial: "Khớp một phần",
  expired: "Hết hạn",
  canceled: "Đã hủy",
};

const REASON: Record<string, string> = {
  canceled: "hủy giữa phiên",
  locked: "giá nằm ở trần hoặc sàn cả phiên",
  expired: "hết phiên",
  no_data: "thiếu dữ liệu khớp",
  modified: "đã sửa",
  filled_before_modify: "lệnh cũ đã khớp đủ trước lúc sửa",
  force_sell: "bán giải chấp Margin",
  contest_end: "giải đã kết thúc",
  contest_left: "bạn đã rời giải",
};

/** Màu pill trạng thái lệnh: khớp xanh, chờ vàng (token tham chiếu), hủy, hết hạn, đã sửa xám. */
export const STATUS_PILL = {
  pos: "bg-pos/15 text-pos",
  ref: "bg-ref/15 text-ref",
  muted: "bg-raised text-muted",
} as const;

/**
 * Trạng thái lệnh tách làm hai: `label` ngắn trong pill (Khớp hết, Chờ khớp, Đã hủy...), `note` là lý do ghi nhỏ dưới
 * pill (hủy giữa phiên, giá nằm ở trần hoặc sàn cả phiên...).
 */
export function statusParts(o: PaperOrder): { label: string; note: string | null; tone: keyof typeof STATUS_PILL } {
  if (o.status === "pending" && o.canceled_at) {
    return o.replaced_by ? { label: "Đã sửa", note: "chờ chốt phần khớp trước lúc sửa", tone: "ref" } : { label: "Chờ hủy", note: "sau phiên", tone: "ref" };
  }
  if (o.status === "canceled" && o.reason === "modified") return { label: "Đã sửa", note: null, tone: "muted" };
  const r = o.reason && REASON[o.reason];
  const tone = o.status === "filled" || o.status === "partial" ? "pos" : o.status === "pending" ? "ref" : "muted";
  return { label: STATUS[o.status], note: r && (o.status !== "filled" || o.reason === "force_sell") ? r : null, tone };
}

export const LEDGER: Record<string, string> = { capital: "Vốn ban đầu", buy: "Mua", sell: "Bán", fee: "Phí", tax: "Thuế bán", rights: "Điều chỉnh quyền",
  margin_draw: "Giải ngân Margin", margin_repay: "Trả nợ gốc Margin", margin_interest: "Lãi vay Margin" };

/** Màu lãi lỗ (.claude/rules/money.md): dương xanh, âm đỏ, bằng 0 vàng, chưa có số thì màu chữ thường. */
export const pnlTone = (x: number | null | undefined) => (x == null ? "text-fg" : x === 0 ? "text-ref" : x > 0 ? "text-pos" : "text-neg");
/** % lãi lỗ trong ngoặc cho dòng phụ của thẻ: 12.45 -> "(+12,45%)"; chưa có thì rỗng. */
export const pctOf = (pct: number | null | undefined) => (pct == null ? undefined : `(${fmtPct2(pct)})`);

/** Màu giá thị trường theo trạng thái so với tham chiếu (bảng điện, .claude/rules/money.md). */
export const PRICE_STATE_CLS: Record<PaperPriceState, string> = {
  up: "text-pos", down: "text-neg", ref: "text-ref", ceiling: "text-ceiling", floor: "text-floor",
};

/** Ghi chú phiên của lãi lỗ trong phiên khi không phải hôm nay: "phiên 26/11/2026"; hôm nay thì rỗng. */
export const sessionNote = (session: string | null | undefined, asOf: string) =>
  session && session !== asOf.slice(0, 10) ? `phiên ${fmtDate(session)}` : undefined;
