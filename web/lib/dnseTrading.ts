// Có hiện Sổ lệnh (/danh-muc/so-lenh, #20) hay không: tab ở đầu trang Danh mục và mục con ở menu trái (#71) dùng chung.
// API chỉ trả enabled cho admin khi máy chủ bật WYCKOFF_DNSE_TRADING; gói không có tính năng broker thì trả 403.
// Kết quả nhớ trong lần tải trang để hai nơi không gọi API hai lần; lỗi thì bỏ nhớ để lần sau hỏi lại.
import { useEffect, useState } from "react";
import { getDnseTrading } from "@/lib/api";

let cached: Promise<boolean> | null = null;

function loadTradingEnabled(): Promise<boolean> {
  if (!cached) {
    cached = getDnseTrading().then(
      (s) => s.enabled,
      () => {
        cached = null;
        return false;
      },
    );
  }
  return cached;
}

/** `active` false thì không gọi API và trả false (menu trái ở trang ngoài Danh mục, người dùng không phải admin). */
export function useDnseTradingEnabled(active = true): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    loadTradingEnabled().then((v) => { if (alive) setEnabled(v); });
    return () => { alive = false; };
  }, [active]);
  return active && enabled;
}
