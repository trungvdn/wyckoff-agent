// Bố cục menu từ 1280px (lựa chọn của người dùng, lưu ở localStorage của máy này; chưa chọn thì mặc định hàng trên cùng):
// - "expanded": dock nổi bên trái rộng w-60;
// - "collapsed": dock bên trái chỉ còn icon (w-16);
// - "top": menu thành hàng trên cùng (logo, tìm nhanh, tài khoản; hàng dưới là các mục), nội dung rộng hết màn hình.
// Trạng thái gắn vào <html data-dock="collapsed|top">; DOCK_SCRIPT chạy trong <head> trước khi vẽ nên tải lại trang không
// bị nháy. CSS dùng biến thể `dock-collapsed:`, `menu-side:`, `menu-top:` khai báo ở globals.css. Dưới 1280px menu luôn ở
// trên cùng, lựa chọn này không đổi gì.
export const DOCK_KEY = "wyckoff_dock";
export const DOCK_SCRIPT = `(function(){var v="top";try{var s=localStorage.getItem("${DOCK_KEY}");if(s==="expanded"||s==="collapsed"||s==="top")v=s}catch(e){}document.documentElement.setAttribute("data-dock",v)})();`;

const DOCK_EVENT = "wyckoff:dock";

export type DockMode = "expanded" | "collapsed" | "top";

export function getDockMode(): DockMode {
  const v = document.documentElement.getAttribute("data-dock");
  return v === "collapsed" || v === "top" ? v : "expanded";   // chưa có thuộc tính (script bị chặn): mở rộng
}

export function setDockMode(mode: DockMode) {
  document.documentElement.setAttribute("data-dock", mode);
  try {
    localStorage.setItem(DOCK_KEY, mode);   // không có khóa nghĩa là chưa chọn: DOCK_SCRIPT dùng mặc định hàng trên cùng
  } catch {
    // Trình duyệt chặn localStorage: chỉ giữ trong phiên này
  }
  window.dispatchEvent(new Event(DOCK_EVENT));
}

export function isDockCollapsed(): boolean {
  return getDockMode() === "collapsed";
}

export function setDockCollapsed(collapsed: boolean) {
  setDockMode(collapsed ? "collapsed" : "expanded");
}

/** Cho `useSyncExternalStore`: đọc thẳng <html data-dock>, server coi như dock mở rộng. */
export function subscribeDock(cb: () => void) {
  window.addEventListener(DOCK_EVENT, cb);
  return () => window.removeEventListener(DOCK_EVENT, cb);
}
