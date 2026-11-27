"use client";

// Margin của tài khoản Tập luyện (#85, docs/paper-trading.md#margin): dòng Dư nợ và thanh Tỷ lệ ký quỹ (Rtt) trong thẻ
// KPI. Margin chọn cho từng lệnh mua ở khung Đặt lệnh (PaperTicket). Mọi con số do server tính; giao diện chỉ hiển thị.
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDec2, fmtMoney, fmtRate } from "@/lib/format";
import type { PaperMargin } from "@/lib/types";

/** Lời giải thích Margin: tỷ lệ cho vay, lãi suất, ngưỡng Call và bán giải chấp theo cấu hình server. */
export function marginHelp(m: PaperMargin): string {
  return `Lệnh mua mã rổ VN30 bật "Dùng Margin (1:1)" được vay thêm tiền ảo, tỷ lệ ký quỹ ${fmtRate(m.ratio_pct)}: sức `
    + "mua bằng 2 lần tiền khả dụng hiện tại, phần mua vượt tiền khả dụng ghi vào dư nợ của chính mã đó. Mã ngoài rổ chỉ "
    + `dùng tiền khả dụng. Lãi vay ${fmtRate(m.rate_pct)}/năm tính theo ngày trên dư nợ. `
    + `Tỷ lệ ký quỹ Rtt = tài sản ròng / giá trị cổ phiếu ký quỹ: dưới ${fmtRate(m.call_pct)} là Call Margin, `
    + `dưới ${fmtRate(m.force_pct)} hệ thống tự bán giải chấp sau phiên để đưa Rtt về ${fmtRate(m.call_pct)}. `
    + "Bán một mã thì tiền bán trả nợ gốc của mã đó trước. Chỉ có ở tài khoản Tập luyện, không có trong giải đấu.";
}

const RTT_TONE = { safe: "bg-pos", call: "bg-ref", force_sell: "bg-neg" } as const;
const RTT_TEXT = { safe: "text-pos", call: "text-ref", force_sell: "text-neg" } as const;
const RTT_LABEL = { safe: "An toàn", call: "Call Margin", force_sell: "Bán giải chấp" } as const;

/** Dòng Dư nợ và thanh Rtt trong thẻ KPI. Thanh đầy ở 100%; vạch đánh dấu ngưỡng Call và giải chấp. */
export function MarginGauge({ margin: m }: { margin: PaperMargin }) {
  const pct = m.rtt_pct;
  const width = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return (
    <div className="flex flex-col gap-1 text-xs">
      <span className="flex justify-between gap-2 text-muted">
        <span className="inline-flex items-center gap-1">Dư nợ Margin <HelpTip term="Margin (1:1)">{marginHelp(m)}</HelpTip></span>
        <span className="font-mono text-fg tabular-nums">{fmtMoney(m.debt)}</span>
      </span>
      <span className="flex justify-between gap-2 text-muted">
        Tỷ lệ ký quỹ
        <span className={cx("font-mono tabular-nums", m.status ? RTT_TEXT[m.status] : "text-fg")}>
          {pct == null ? "—" : `${fmtDec2(pct)}%`}{m.status && ` · ${RTT_LABEL[m.status]}`}
        </span>
      </span>
      <span role="meter" aria-label="Tỷ lệ ký quỹ" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}
        className="relative h-1.5 overflow-hidden rounded-full bg-raised">
        {m.status && <span className={cx("absolute inset-y-0 left-0 rounded-full", RTT_TONE[m.status])} style={{ width: `${width}%` }} />}
        <span aria-hidden="true" className="absolute inset-y-0 w-px bg-ref" style={{ left: `${m.call_pct}%` }} />
        <span aria-hidden="true" className="absolute inset-y-0 w-px bg-neg" style={{ left: `${m.force_pct}%` }} />
      </span>
    </div>
  );
}
