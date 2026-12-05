"use client";

// Margin của tài khoản Tập luyện (#85, docs/paper-trading.md#margin): số tiền đang vay, Tỷ lệ ký quỹ (Rtt) và thanh sức
// khỏe ba vùng (Giải chấp, Cảnh báo, An toàn) ở hàng KPI. Margin chọn cho từng lệnh mua ở khung Đặt lệnh (PaperTicket).
// Dòng phụ của thẻ Giá trị cổ phiếu ở tab Đặt lệnh (MarginStatus). Mọi con số do server tính (cả lãi tạm tính một ngày); giao diện chỉ
// hiển thị.
import { cx } from "@/components/ui/Card";
import { fmtDec2, fmtMoney, fmtRate } from "@/lib/format";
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

/** Dòng phụ của thẻ Giá trị cổ phiếu (tab Đặt lệnh): dư nợ Margin và trạng thái tỷ lệ ký quỹ (màu theo vùng An toàn,
 *  Cảnh báo, Giải chấp); chưa vay thì "An toàn". Lời giải thích ở (?) cạnh nhãn thẻ (`marginHelp`). */
export function MarginStatus({ m }: { m: PaperMargin }) {
  const on = m.debt > 0;
  const tone = on && m.status ? TONE_TEXT[m.status] : "text-pos";
  return (
    // Màu, cỡ chữ theo dòng phụ chứa nó (hàng số liệu của tab Đặt lệnh); một dòng, không xuống hàng
    <span className="inline-flex items-baseline gap-x-1.5 whitespace-nowrap">
      <span>Vay Margin <span className="font-mono text-fg tabular-nums">{fmtMoney(m.debt)}</span></span>
      <span aria-hidden="true">·</span>
      <span className={cx("font-medium", tone)}>
        {on ? <>Rtt <span className="font-mono tabular-nums">{m.rtt_pct == null ? "—" : `${fmtDec2(m.rtt_pct)}%`}</span>{m.status && ` ${LABEL[m.status]}`}</> : "An toàn"}
      </span>
    </span>
  );
}
