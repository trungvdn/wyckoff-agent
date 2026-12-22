// Hook cho ô tài khoản ở thanh trên cùng: số liệu của lib/paperSummary.ts và lựa chọn ẩn số tiền.
import { useSyncExternalStore } from "react";
import { paperSummary, subscribePaper } from "./paperSummary";
import type { PaperOverview } from "./types";

export function usePaperSummary(account: string | null): PaperOverview | null {
  return useSyncExternalStore(subscribePaper, () => paperSummary(account), () => null);
}

// Ẩn số tiền trên thanh (nút con mắt): nhớ theo trình duyệt
const HIDE_KEY = "wyckoff_hide_balance";
const hideListeners = new Set<() => void>();
let hidden: boolean | null = null;
const readHidden = () => {
  if (hidden == null) {
    try { hidden = window.localStorage.getItem(HIDE_KEY) === "1"; } catch { hidden = false; }
  }
  return hidden;
};
const subscribeHidden = (f: () => void) => { hideListeners.add(f); return () => { hideListeners.delete(f); }; };

export const useHideBalance = () => useSyncExternalStore(subscribeHidden, readHidden, () => false);

export function setHideBalance(v: boolean) {
  hidden = v;
  try { window.localStorage.setItem(HIDE_KEY, v ? "1" : "0"); } catch { /* trình duyệt chặn lưu: chỉ nhớ tới khi tải lại */ }
  hideListeners.forEach((f) => f());
}
