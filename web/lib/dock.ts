// Thanh menu trái dạng dock nổi (từ 1280px): mở rộng (w-60) hoặc thu gọn chỉ còn icon (w-16).
// Trạng thái lưu ở localStorage và gắn vào <html data-dock="collapsed">; DOCK_SCRIPT chạy trong <head> trước khi vẽ
// nên tải lại trang không bị nháy từ mở rộng sang thu gọn. CSS dùng biến thể `dock-collapsed:` khai báo ở globals.css.
export const DOCK_KEY = "wyckoff_dock";
export const DOCK_SCRIPT = `(function(){try{if(localStorage.getItem("${DOCK_KEY}")==="collapsed")document.documentElement.setAttribute("data-dock","collapsed")}catch(e){}})();`;

const DOCK_EVENT = "wyckoff:dock";

export function isDockCollapsed(): boolean {
  return document.documentElement.getAttribute("data-dock") === "collapsed";
}

export function setDockCollapsed(collapsed: boolean) {
  const d = document.documentElement;
  if (collapsed) d.setAttribute("data-dock", "collapsed");
  else d.removeAttribute("data-dock");
  try {
    if (collapsed) localStorage.setItem(DOCK_KEY, "collapsed");
    else localStorage.removeItem(DOCK_KEY);
  } catch {
    // Trình duyệt chặn localStorage: chỉ giữ trong phiên này
  }
  window.dispatchEvent(new Event(DOCK_EVENT));
}

/** Cho `useSyncExternalStore`: nút thu gọn đọc thẳng <html data-dock>, server coi như mở rộng. */
export function subscribeDock(cb: () => void) {
  window.addEventListener(DOCK_EVENT, cb);
  return () => window.removeEventListener(DOCK_EVENT, cb);
}
