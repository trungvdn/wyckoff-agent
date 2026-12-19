// Chỗ đặt chip trạng thái dữ liệu của trang Vĩ mô Thế giới (V1.1) trên hàng tiêu đề trang (components/macro/MarketTabs.tsx).
// Hàng tiêu đề và nội dung trang là hai nhánh khác nhau của layout: MarketTabs đăng ký phần tử bằng callback ref, trang
// Thế giới đưa chip vào đó bằng portal. Chỉ trang Thế giới dùng; trang Việt Nam vẫn hiện StatusPill như cũ.
import { useSyncExternalStore } from "react";

let slot: HTMLElement | null = null;
const subs = new Set<() => void>();

export function setWorldStatusSlot(el: HTMLElement | null) {
  if (slot === el) return;
  slot = el;
  subs.forEach((f) => f());
}

export function useWorldStatusSlot(): HTMLElement | null {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => slot,
    () => null,
  );
}
