// Trạng thái đặt lệnh DNSE (#20) dùng chung: tab Sổ lệnh ở đầu trang Danh mục, mục con ở menu trái (#71) và nút Mua, Bán
// ở trang Cổ phiếu (#72). API chỉ trả enabled cho admin khi máy chủ bật WYCKOFF_DNSE_TRADING; gói không có tính năng
// broker, hay máy chủ bắt buộc hai lớp mà tài khoản chưa bật, thì trả 403: coi như chưa bật, không chuyển trang (#78). Kết quả nhớ trong lần tải trang để các nơi không gọi API nhiều lần; lỗi thì bỏ nhớ để lần sau hỏi lại.
import { useEffect, useState } from "react";
import { probeDnseTrading } from "@/lib/api";
import type { TradingStatus } from "@/lib/types";

let cached: Promise<TradingStatus | null> | null = null;

function loadTradingStatus(): Promise<TradingStatus | null> {
  if (!cached) {
    cached = probeDnseTrading().catch(() => {
      cached = null;
      return null;
    });
  }
  return cached;
}

/** `active` false thì không gọi API và trả false (menu trái ở trang ngoài Danh mục, người dùng không phải admin). */
export function useDnseTradingEnabled(active = true): boolean {
  const status = useDnseTradingStatus(active);
  return status?.enabled ?? false;
}

/** Trạng thái đầy đủ (kết nối, Sandbox, hạn phiên đặt lệnh); null khi chưa tải xong, lỗi hoặc `active` false. */
export function useDnseTradingStatus(active = true): TradingStatus | null {
  const [status, setStatus] = useState<TradingStatus | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    loadTradingStatus().then((s) => { if (alive) setStatus(s); });
    return () => { alive = false; };
  }, [active]);
  return active ? status : null;
}
