"use client";

import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { clearAskHistory } from "@/lib/askHistory";
import { logout } from "@/lib/api";
import { LOGIN_HREF } from "@/lib/market";
import { clearWatchlistCache } from "@/lib/watchlistCache";

/** Đăng xuất rồi về trang Đăng nhập: dùng chung cho nút trong menu và dòng ở Cài đặt > Bảo mật. */
export function useLogout() {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    clearAskHistory(); // lịch sử Hỏi Agent nằm trong tab: không để lại cho người đăng nhập sau
    clearWatchlistCache(); // danh sách Theo dõi trong bộ nhớ tab (lib/watchlistCache.ts)
    try {
      await logout();
    } finally {
      window.location.assign(LOGIN_HREF); // tải lại toàn trang: bỏ dữ liệu đã dựng sẵn ở trình duyệt
    }
  }
  return { logout: run, busy };
}

/** Nút Đăng xuất trong menu; chỉ hiện khi máy chủ bật đăng nhập (Sidebar quyết định). */
export function LogoutButton({ className }: { className?: string }) {
  const { logout: onClick, busy } = useLogout();

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={cx(
        "flex h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-fg-2 transition-colors hover:bg-raised hover:text-fg disabled:cursor-progress disabled:opacity-60 xl:gap-3",
        className,
      )}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
      Đăng xuất
    </button>
  );
}
