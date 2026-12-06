"use client";

// Khung gốc của trang: đặt `data-frame="wide"` ở trang cần tràn màn hình (isWideFramePage), còn lại để khung
// 1440px căn giữa. Nội dung và chân trang dùng lớp `app-frame` nên đổi cùng lúc (globals.css).
import { usePathname } from "next/navigation";
import { isWideFramePage } from "@/lib/market";

export function FrameRoot({ children }: { children: React.ReactNode }) {
  const wide = isWideFramePage(usePathname());
  return <div data-frame={wide ? "wide" : "fit"} className="flex min-h-dvh flex-col">{children}</div>;
}
