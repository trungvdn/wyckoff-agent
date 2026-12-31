"use client";

// Khung gốc của trang: đặt `data-frame="wide"` ở trang cần tràn màn hình (isWideFramePage), còn lại để khung
// 1440px căn giữa. `settings` là khung Cài đặt (SettingsShell): bỏ lề, ẩn chân trang, bộ màu xám trung tính riêng.
// `admin` là khung Quản trị (AdminShell): bỏ lề, ẩn chân trang, giữ bộ màu chung.
// Nội dung và chân trang dùng lớp `app-frame` nên đổi cùng lúc (globals.css).
import { usePathname } from "next/navigation";
import { isAdminPage, isSettingsPage, isWideFramePage } from "@/lib/market";

export function FrameRoot({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const frame = isSettingsPage(pathname) ? "settings" : isAdminPage(pathname) ? "admin" : isWideFramePage(pathname) ? "wide" : "fit";
  return <div data-frame={frame} className="flex min-h-dvh flex-col">{children}</div>;
}
