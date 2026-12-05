"use client";

// Giờ hiện tại theo đồng hồ server, cập nhật mỗi giây: đổi giờ máy không làm đồng hồ đếm ngược chạy sai. `offset` là độ
// lệch server − máy đo lúc nhận dữ liệu (`clockOffset`). Mốc chốt sổ vẫn do server kiểm tra khi gieo phiếu.
import { useEffect, useState } from "react";

/** Độ lệch giữa giờ server (`now` trong phản hồi API) và giờ máy, đo ngay khi nhận phản hồi. */
export const clockOffset = (serverIso: string) => Date.parse(serverIso) - Date.now();

export function useServerNow(offset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now + offset;
}
