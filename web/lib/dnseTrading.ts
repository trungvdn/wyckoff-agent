// Trạng thái đặt lệnh DNSE (#20) dùng chung: tab Sổ lệnh ở đầu trang Danh mục, mục con ở menu trái (#71) và nút Mua, Bán
// ở trang Cổ phiếu (#72). API chỉ trả enabled cho admin khi máy chủ bật WYCKOFF_DNSE_TRADING; gói không có tính năng
// broker, hay máy chủ bắt buộc hai lớp mà tài khoản chưa bật, thì trả 403: coi như chưa bật, không chuyển trang (#78). Tài
// khoản không phải admin không hỏi (`mayTrade`). Kết quả nhớ trong lần tải trang để các nơi không gọi API nhiều lần.
import { useEffect, useState } from "react";
import { ApiError, getSession, probeDnseTrading } from "@/lib/api";
import type { TradingStatus } from "@/lib/types";

let cached: Promise<TradingStatus | null> | null = null;

/** Đặt lệnh DNSE chỉ mở cho admin (`trading_status`, wyckoff/web/app.py): tài khoản `user` và phiên chơi thử không hỏi
 *  API, vì middleware phân quyền trả 403 `plan_required` cho `/api/broker/*` (gói chưa có `broker`), mỗi lần tải trang
 *  thành một dòng lỗi đỏ ở console và log máy chủ (21/12/2026). Đăng nhập tắt (`role` null, không chơi thử) hay không đọc
 *  được phiên thì vẫn hỏi như cũ. */
async function mayTrade(): Promise<boolean> {
  try {
    const s = await getSession();
    return !(s.trial || s.role === "user");
  } catch {
    return true;
  }
}

function loadTradingStatus(): Promise<TradingStatus | null> {
  if (!cached) {
    cached = mayTrade()
      .then((ok) => (ok ? probeDnseTrading() : null))
      .catch((err: unknown) => {
        // 401, 403 (không có quyền, chưa bật hai lớp) là câu trả lời chắc chắn: nhớ trong lần tải trang để các nơi gọi
        // không hỏi lại. Lỗi mạng, 5xx thì bỏ nhớ để lần sau hỏi lại.
        if (!(err instanceof ApiError && (err.status === 401 || err.status === 403))) cached = null;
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
