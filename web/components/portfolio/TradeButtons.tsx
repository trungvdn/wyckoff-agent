"use client";

// Nút Mua, Bán ở thanh trên trang Cổ phiếu (#72, docs/broker-dnse.md#đặt-lệnh-từ-trang-cổ-phiếu-72). Cùng điều kiện với
// Sổ lệnh (#20): chỉ hiện khi API trả enabled (admin, máy chủ bật WYCKOFF_DNSE_TRADING) và đã kết nối DNSE; còn lại
// không vẽ gì. Nút nằm cạnh Theo dõi, không đặt cạnh nhãn sự kiện; form mở ra không điền giá hay khối lượng.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { useDnseTradingStatus } from "@/lib/dnseTrading";
import type { OrderSide, TradingStatus } from "@/lib/types";
import { OrderTicketDialog, SIDE_LABEL } from "./OrderTicket";

export function TradeButtons({ symbol }: { symbol: string }) {
  const loaded = useDnseTradingStatus();
  // Trạng thái mới sau OTP (hạn phiên đặt lệnh) ghi đè bản đã tải
  const [fresh, setFresh] = useState<TradingStatus | null>(null);
  const [side, setSide] = useState<OrderSide | null>(null);
  // Đổi mã thì đóng hộp đặt lệnh của mã cũ (không dùng key={symbol}, xem Header)
  const [shown, setShown] = useState(symbol);
  if (shown !== symbol) {
    setShown(symbol);
    setSide(null);
  }
  const status = fresh ?? loaded;
  if (!status?.enabled || !status.connected) return null;
  return (
    <div className="flex gap-2">
      {(["buy", "sell"] as const).map((s) => (
        <button
          key={s}
          type="button"
          aria-haspopup="dialog"
          aria-label={`${SIDE_LABEL[s]} ${symbol}`}
          onClick={() => setSide(s)}
          className={cx(
            "h-11 min-w-16 flex-1 cursor-pointer rounded-lg px-4 text-sm font-semibold transition-colors sm:flex-none",
            s === "buy" ? "bg-pos text-on-pos hover:bg-pos-hover" : "bg-neg text-on-neg hover:opacity-90",
          )}
        >
          {SIDE_LABEL[s]}
        </button>
      ))}
      {side && (
        <OrderTicketDialog symbol={symbol} side={side} status={status} onClose={() => setSide(null)} onStatus={setFresh} />
      )}
    </div>
  );
}
