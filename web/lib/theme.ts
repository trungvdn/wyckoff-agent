// Giao diện Tối, Sáng, Theo hệ thống (#73). Lựa chọn lưu theo tài khoản (/api/account/settings) và trong cookie
// `wyckoff_theme`; layout gốc đọc cookie ở server, đặt <html data-theme-choice> và chạy THEME_SCRIPT trước khi vẽ
// để `data-theme` (dark | light, giá trị CSS thực dùng) đúng ngay từ đầu, không nháy màu. Hook `useTheme` cho biểu đồ ở lib/useTheme.ts (chỉ chạy ở client).
export type ThemeChoice = "dark" | "light" | "system";
export type Theme = "dark" | "light";

export const THEME_COOKIE = "wyckoff_theme";
export const THEME_CHOICES: { id: ThemeChoice; label: string; note: string }[] = [
  { id: "dark", label: "Tối", note: "Mặc định" },
  { id: "light", label: "Sáng", note: "Nền trắng, hợp nơi nhiều ánh sáng" },
  { id: "system", label: "Theo hệ thống", note: "Tự đổi theo cài đặt Sáng / Tối của máy" },
];

/** Màu thanh trình duyệt trên điện thoại, theo `--color-bg` của từng bộ màu (globals.css). */
export const THEME_COLOR: Record<Theme, string> = { dark: "#0B1015", light: "#F4F6F8" };

export function parseChoice(v: string | undefined | null): ThemeChoice {
  return v === "light" || v === "system" ? v : "dark";
}

/**
 * Chạy đồng bộ trong <head>: tính `data-theme` từ `data-theme-choice` và `prefers-color-scheme`, theo dõi máy đổi
 * Sáng / Tối, khi in thì dùng bộ Sáng (đỡ mực). `window.__applyTheme()` để trang Cài đặt áp lại sau khi đổi lựa chọn.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: light)");
function a(){var c=d.getAttribute("data-theme-choice");d.setAttribute("data-theme",c==="light"||(c==="system"&&m.matches)?"light":"dark")}
a();window.__applyTheme=a;m.addEventListener("change",a);
addEventListener("beforeprint",function(){d.setAttribute("data-theme","light")});addEventListener("afterprint",a)})();`;

declare global {
  interface Window {
    __applyTheme?: () => void;
  }
}

/** Đổi lựa chọn trên trang đang mở (chưa lưu lên server). */
export function applyChoice(choice: ThemeChoice): void {
  const root = document.documentElement;
  // Tắt mọi hiệu ứng chuyển màu trong lúc đổi bộ màu (globals.css: [data-theme-switching]): không thì hàng trăm phần tử
  // `transition-colors` cùng chạy 150ms, trang chớp và giật. Bật lại sau khi trình duyệt đã vẽ bộ màu mới.
  root.setAttribute("data-theme-switching", "");
  root.setAttribute("data-theme-choice", choice);
  window.__applyTheme?.();
  void root.offsetHeight;   // ép tính lại style ngay với transition đã tắt
  // Màu mới đã tính xong ở dòng trên nên bỏ cờ ở tác vụ sau không còn gì để chuyển; dùng setTimeout (không rAF) để vẫn
  // bỏ được khi tab đang ẩn
  setTimeout(() => root.removeAttribute("data-theme-switching"), 0);
}
