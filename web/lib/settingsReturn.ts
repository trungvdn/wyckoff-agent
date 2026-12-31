// Nút "Quay lại ứng dụng" của khung Cài đặt, "Về ứng dụng" của khung Quản trị: nhớ trang đang xem ngay trước khi vào, trong
// sessionStorage nên mỗi tab nhớ riêng và còn sau khi tải lại trang. Chưa có trang nào thì về Hôm nay.
import { isAdminPage, isBarePage, isSettingsPage, TODAY_HREF } from "@/lib/market";

const KEY = "wyckoff_settings_return";

export function rememberAppPage(pathname: string, search: string): void {
  if (isSettingsPage(pathname) || isAdminPage(pathname) || isBarePage(pathname)) return;
  try { sessionStorage.setItem(KEY, search ? `${pathname}?${search}` : pathname); } catch { /* trình duyệt chặn lưu: nút về Hôm nay */ }
}

export function appReturnHref(): string {
  try {
    const v = sessionStorage.getItem(KEY);
    return v && /^\/(?!\/)/.test(v) ? v : TODAY_HREF;
  } catch { return TODAY_HREF; }
}
