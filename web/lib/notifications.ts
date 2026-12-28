// Chuông thông báo (docs/notifications.md): nhãn nhóm, và một bộ đếm chưa đọc dùng chung cho mọi nút chuông trên trang
// (menu hàng trên và dock trái cùng mở một lúc, chỉ một lượt hỏi máy chủ mỗi 30 giây, chỉ khi tab đang hiện).
import { useSyncExternalStore } from "react";
import { getNotificationSummary, NOTIFICATIONS_CHANGED_EVENT } from "./api";
import type { NotificationCategory, NotificationSummary } from "./types";

/** Nhóm theo thứ tự hiện, khớp `CATEGORIES` ở wyckoff/notifications.py. */
export const NOTIFICATION_CATEGORIES: { key: NotificationCategory; label: string }[] = [
  { key: "trade", label: "Giao dịch giả lập" },
  { key: "risk", label: "Quy tắc và rủi ro" },
  { key: "contest", label: "Giải đấu" },
  { key: "journey", label: "Hành trình" },
  { key: "account", label: "Tài khoản" },
];

export const categoryLabel = (key: string) => NOTIFICATION_CATEGORIES.find((c) => c.key === key)?.label ?? key;

const POLL_MS = 30_000;

let summary: NotificationSummary | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inflight: Promise<void> | null = null;

const emit = () => listeners.forEach((fn) => fn());

/** Tải lại số chưa đọc ngay (sau khi đặt lệnh, đọc tin...). Lỗi mạng thì giữ số cũ. */
export function refreshNotifications(): Promise<void> {
  inflight ??= getNotificationSummary()
    .then((s) => {
      summary = s;
      emit();
    })
    .catch(() => {})
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Như `refreshNotifications` nhưng chờ lượt đang hỏi dở xong rồi hỏi lại: dùng ngay sau khi đọc, đọc hết, hoàn tác để số
 *  chưa đọc không lấy từ lượt hỏi bắt đầu trước thay đổi. */
export const syncNotifications = () => (inflight ?? Promise.resolve()).then(refreshNotifications);

const onVisible = () => {
  if (document.visibilityState === "visible") void refreshNotifications();
};

const onChanged = () => void refreshNotifications();

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) {
    void refreshNotifications();
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void refreshNotifications();
    }, POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    }
  };
}

const noop = () => () => {};

/** Tóm tắt chuông: null khi chưa tải hoặc `enabled` là false (trang không có menu, chưa biết phiên). */
export function useNotificationSummary(enabled: boolean): NotificationSummary | null {
  const s = useSyncExternalStore(enabled ? subscribe : noop, () => summary, () => null);
  return enabled ? s : null;
}

/** Số trên huy hiệu: quá 99 ghi "99+". */
export const badgeText = (n: number) => (n > 99 ? "99+" : String(n));
