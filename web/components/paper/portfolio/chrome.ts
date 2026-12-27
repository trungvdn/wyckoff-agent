"use client";

// Trạng thái dùng chung giữa hàng tiêu đề (PaperTabs, ngoài khung tab) và tab Danh mục: ẩn số tiền, thu gọn phần tổng quan (thuộc
// tính của <html>, lib/portfolioView.ts), mốc của số liệu đang hiện.
import { useSyncExternalStore } from "react";
import { PF_FLAGS } from "@/lib/portfolioView";

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const notify = () => listeners.forEach((f) => f());

function flag({ key, attr }: { key: string; attr: string }) {
  const read = () => document.documentElement.hasAttribute(attr);
  const toggle = () => {
    const next = document.documentElement.toggleAttribute(attr);
    try { localStorage.setItem(key, next ? "1" : "0"); } catch { /* trình duyệt chặn lưu trữ: chỉ giữ tới khi tải lại */ }
    notify();
  };
  return { read, toggle };
}

const masked = flag(PF_FLAGS.masked);
const collapsed = flag(PF_FLAGS.collapsed);
let shown: string | null = null;

export const useMasked = () => useSyncExternalStore(subscribe, masked.read, () => false);
export const useCollapsed = () => useSyncExternalStore(subscribe, collapsed.read, () => false);
/** Mốc của số liệu đang hiện: ngày giờ, hoặc chỉ ngày khi giá là của một phiên trước; null khi chưa có vị thế nào (hàng tiêu đề ẩn các nút). */
export const useShownAt = () => useSyncExternalStore(subscribe, () => shown, () => null);
export const toggleMasked = masked.toggle;
export const toggleCollapsed = collapsed.toggle;
export const setShownAt = (v: string | null) => { shown = v; notify(); };

/** Số tiền, khối lượng của tài khoản: làm mờ khi người dùng bấm ẩn. */
export const PRIVATE = "pf-private";
