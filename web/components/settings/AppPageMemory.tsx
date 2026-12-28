"use client";

// Ghi trang ứng dụng đang xem cho nút "Quay lại ứng dụng" của khung Cài đặt (lib/settingsReturn.ts). Không vẽ gì.
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { rememberAppPage } from "@/lib/settingsReturn";

export function AppPageMemory() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => rememberAppPage(pathname, search), [pathname, search]);
  return null;
}
