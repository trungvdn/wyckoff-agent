"use client";

import { useEffect, useState } from "react";
import { updateUserSettings } from "@/lib/api";
import { applyChoice, THEME_COOKIE, type Theme } from "@/lib/theme";

const YEAR = 60 * 60 * 24 * 365;

/** Nút chuyển nền Sáng / Tối của trang giới thiệu. Đã đăng nhập thì lưu vào cài đặt tài khoản (#73, API đặt cookie);
 *  khách chưa có cookie giao diện nên trình duyệt tự ghi `wyckoff_theme` để lần sau layout vẽ đúng màu ngay. */
export function LandingThemeToggle({ authenticated }: { authenticated: boolean }) {
  // Giá trị thực trên <html> chỉ đọc được sau khi gắn; trước đó giữ nút ở trạng thái trung tính, cùng kích thước
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const read = () => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    applyChoice(next);
    if (authenticated) {
      updateUserSettings({ theme: next }).catch(() => {}); // lưu không được thì vẫn đổi trên trang đang mở
    } else {
      document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${YEAR}; samesite=lax`;
    }
  }

  const dark = theme !== "light";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === null ? undefined : dark}
      aria-label={dark ? "Bật nền sáng" : "Bật nền tối"}
      title={dark ? "Nền sáng" : "Nền tối"}
      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-line bg-surface text-muted transition-colors duration-200 hover:border-line-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos"
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
