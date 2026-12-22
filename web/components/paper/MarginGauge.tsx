"use client";

// Margin của tài khoản Tập luyện (#85, docs/paper-trading.md#margin): lời giải thích và trạng thái ký quỹ cho ô Vay Margin ở dải
// tài khoản (PaperAccountStrip). Margin chọn cho từng lệnh mua ở phiếu Đặt lệnh (PaperTicket). Mọi con số do server tính.
import { fmtRate } from "@/lib/format";
import type { PaperMargin } from "@/lib/types";

/** Lời giải thích Margin cho người mới: vay để làm gì, tỷ lệ ký quỹ là gì, ba vùng theo ngưỡng cấu hình server. */
export function marginHelp(m: PaperMargin): string {
  return `Ký quỹ (Margin) là vay thêm tiền ảo để mua cổ phiếu rổ VN30: lệnh mua chọn chế độ "Margin" chỉ trừ vốn tự `
    + `có (với tỷ lệ vay ${fmtRate(m.ratio_pct)} là phần còn lại của giá trị lệnh cộng phí), phần vay là dư nợ, tính lãi ${fmtRate(m.rate_pct)}/năm theo ngày. `
    + "Tỷ lệ ký quỹ cho biết tiền của chính bạn chiếm bao nhiêu phần trong giá trị cổ phiếu đang vay: giá giảm thì tỷ lệ "
    + `giảm. Từ ${fmtRate(m.call_pct)} trở lên là An toàn; từ ${fmtRate(m.force_pct)} tới dưới ${fmtRate(m.call_pct)} là `
    + `Cảnh báo (Call Margin); dưới ${fmtRate(m.force_pct)} hệ thống tự bán bớt cổ phiếu sau phiên (giải chấp) để đưa tỷ `
    + `lệ về ${fmtRate(m.call_pct)}. Bán một mã thì tiền bán trả nợ của mã đó trước. Không vay thì không có rủi ro này. `
    + "Chỉ có ở tài khoản Tập luyện, không có trong giải đấu.";
}

const TONE_TEXT = { safe: "text-pos", call: "text-ref", force_sell: "text-neg" } as const;
const LABEL = { safe: "An toàn", call: "Cảnh báo", force_sell: "Giải chấp" } as const;

/** Trạng thái ký quỹ của tài khoản (màu theo vùng An toàn, Cảnh báo, Giải chấp); chưa vay thì An toàn. */
export function marginState(m: PaperMargin): { label: string; tone: string } {
  return m.debt > 0 && m.status ? { label: LABEL[m.status], tone: TONE_TEXT[m.status] } : { label: LABEL.safe, tone: TONE_TEXT.safe };
}
