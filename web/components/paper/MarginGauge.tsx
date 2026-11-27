"use client";

// Margin của tài khoản Tập luyện (#85, docs/paper-trading.md#margin): số tiền đang vay, Tỷ lệ ký quỹ (Rtt) và thanh sức
// khỏe ba vùng (Giải chấp, Cảnh báo, An toàn) ở hàng KPI. Margin chọn cho từng lệnh mua ở khung Đặt lệnh (PaperTicket).
// Thẻ KPI thứ 6 của tab Tổng quan (MarginKpiCard). Mọi con số do server tính (cả lãi tạm tính một ngày); giao diện chỉ
// hiển thị.
import { Card, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDec2, fmtMoney, fmtRate } from "@/lib/format";
import type { PaperMargin } from "@/lib/types";

/** Lời giải thích Margin cho người mới: vay để làm gì, tỷ lệ ký quỹ là gì, ba vùng theo ngưỡng cấu hình server. */
export function marginHelp(m: PaperMargin): string {
  return `Ký quỹ (Margin) là vay thêm tiền ảo để mua cổ phiếu rổ VN30: lệnh mua bật "Dùng Margin (1:1)" có sức mua `
    + `bằng 2 lần tiền khả dụng, phần mua vượt tiền khả dụng là tiền vay, tính lãi ${fmtRate(m.rate_pct)}/năm theo ngày. `
    + "Tỷ lệ ký quỹ cho biết tiền của chính bạn chiếm bao nhiêu phần trong giá trị cổ phiếu đang vay: giá giảm thì tỷ lệ "
    + `giảm. Từ ${fmtRate(m.call_pct)} trở lên là An toàn; từ ${fmtRate(m.force_pct)} tới dưới ${fmtRate(m.call_pct)} là `
    + `Cảnh báo (Call Margin); dưới ${fmtRate(m.force_pct)} hệ thống tự bán bớt cổ phiếu sau phiên (giải chấp) để đưa tỷ `
    + `lệ về ${fmtRate(m.call_pct)}. Bán một mã thì tiền bán trả nợ của mã đó trước. Không vay thì không có rủi ro này. `
    + "Chỉ có ở tài khoản Tập luyện, không có trong giải đấu.";
}

const TONE_TEXT = { safe: "text-pos", call: "text-ref", force_sell: "text-neg" } as const;
const TONE_BG = { safe: "bg-pos", call: "bg-ref", force_sell: "bg-neg" } as const;
const LABEL = { safe: "An toàn", call: "Cảnh báo", force_sell: "Giải chấp" } as const;

/** Thanh sức khỏe 0–100%: đỏ dưới ngưỡng giải chấp, vàng tới ngưỡng cảnh báo, xanh từ đó trở lên; vạch là tỷ lệ hiện
 *  tại (trên 100% thì nằm ở cuối thanh). Chưa vay thì thanh mờ, không có vạch. */
function MarginHealthBar({ m }: { m: PaperMargin }) {
  const pos = m.debt > 0 && m.rtt_pct != null ? Math.max(0, Math.min(100, m.rtt_pct)) : null;
  return (
    <div role="meter" aria-label="Tỷ lệ ký quỹ" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pos ?? undefined}
      aria-valuetext={pos != null ? `${fmtDec2(m.rtt_pct)}%${m.status ? `, ${LABEL[m.status]}` : ""}` : "Không dùng đòn bẩy"}
      className={cx("relative mt-1.5 h-2", pos == null && "opacity-50")}>
      <div className="flex h-full overflow-hidden rounded-full">
        <span className="h-full bg-neg/45" style={{ width: `${m.force_pct}%` }} />
        <span className="h-full bg-ref/45" style={{ width: `${m.call_pct - m.force_pct}%` }} />
        <span className="h-full flex-1 bg-pos/45" />
      </div>
      {pos != null && (
        <span aria-hidden="true" style={{ left: `${pos}%` }}
          className={cx("absolute -top-1 h-4 w-1.5 -translate-x-1/2 rounded-full ring-2 ring-surface", m.status ? TONE_BG[m.status] : "bg-fg")} />
      )}
    </div>
  );
}

/** Thẻ KPI thứ 6 của tài khoản Tập luyện, cùng kiểu với các thẻ Stat: số tiền đang vay, lãi tạm tính một ngày, tỷ lệ
 *  ký quỹ, thanh sức khỏe và chữ trạng thái; chưa vay thì "Không dùng đòn bẩy · An toàn". Thẻ nằm cuối hàng nên tooltip
 *  mở về bên trái. */
export function MarginKpiCard({ m }: { m: PaperMargin }) {
  const on = m.debt > 0;
  const tone = m.status ? TONE_TEXT[m.status] : "text-fg";
  return (
    <Card className="gap-1">
      <span className="flex items-center gap-1 text-xs text-muted">
        Ký quỹ (Margin)
        <HelpTip icon term="Ký quỹ (Margin)" align="right" className="[&_svg]:size-3.5">{marginHelp(m)}</HelpTip>
      </span>
      <span className="font-mono text-base font-semibold text-fg tabular-nums whitespace-nowrap sm:text-xl">{fmtMoney(m.debt)}</span>
      {on ? (
        <>
          <span className="text-xs text-muted">
            Lãi ~<span className="font-mono tabular-nums">{fmtMoney(m.daily_interest)}</span>/ngày
          </span>
          <span className="flex justify-between gap-2 text-xs text-muted">
            Tỷ lệ ký quỹ
            <span className={cx("font-mono tabular-nums whitespace-nowrap", tone)}>{m.rtt_pct == null ? "—" : `${fmtDec2(m.rtt_pct)}%`}</span>
          </span>
        </>
      ) : (
        <span className="text-xs text-pos">Không dùng đòn bẩy · An toàn</span>
      )}
      <MarginHealthBar m={m} />
      {on && m.status && <span className={cx("text-xs font-semibold", tone)}>{LABEL[m.status]}</span>}
    </Card>
  );
}
