// Nút Paper2Pro Lắng Nghe (components/common/SupportWidget.tsx): người dùng có thể ẩn, lựa chọn lưu ở localStorage của máy này
// (cùng cách với bố cục menu, lib/dock.ts) và bật lại ở Cài đặt. Trạng thái gắn vào <html data-support="hidden">;
// SUPPORT_SCRIPT chạy trong <head> trước khi vẽ nên tải lại trang không bị nháy nút.
export const SUPPORT_KEY = "wyckoff_support_hidden";
export const SUPPORT_SCRIPT = `(function(){try{if(localStorage.getItem("${SUPPORT_KEY}")==="1")document.documentElement.setAttribute("data-support","hidden")}catch(e){}})();`;

const SUPPORT_EVENT = "wyckoff:support";

export function getSupportHidden(): boolean {
  return document.documentElement.getAttribute("data-support") === "hidden";
}

export function setSupportHidden(hidden: boolean) {
  if (hidden) document.documentElement.setAttribute("data-support", "hidden");
  else document.documentElement.removeAttribute("data-support");
  try {
    if (hidden) localStorage.setItem(SUPPORT_KEY, "1");
    else localStorage.removeItem(SUPPORT_KEY);
  } catch {
    // Trình duyệt chặn localStorage: chỉ giữ trong phiên này
  }
  window.dispatchEvent(new Event(SUPPORT_EVENT));
}

/** Cho `useSyncExternalStore`: đọc thẳng <html data-support>, server coi như đang hiện. */
export function subscribeSupport(cb: () => void) {
  window.addEventListener(SUPPORT_EVENT, cb);
  return () => window.removeEventListener(SUPPORT_EVENT, cb);
}

// Trang phân tích mật độ cao (Vĩ mô Thế giới) gắn điểm mở góp ý vào hàng tiện ích của trang (`SupportEntry`) thay cho nút
// nổi: phần tử có `data-support-docked` trên trang thì nút nổi ẩn (globals.css), bấm điểm mở gửi sự kiện này để
// SupportWidget mở hộp. Trang khác không gắn nên giữ nút nổi như cũ.
export const SUPPORT_OPEN_EVENT = "wyckoff:support-open";

export function openSupport() {
  window.dispatchEvent(new Event(SUPPORT_OPEN_EVENT));
}
