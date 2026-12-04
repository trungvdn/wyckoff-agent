"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startTelemetry, trackPage } from "@/lib/telemetry";

/** Giám sát trình duyệt (docs/monitoring.md#trình-duyệt): nạp SDK sau khi trang đã vẽ, gửi trang xem mỗi lần đổi đường
 *  dẫn (chỉ mẫu route). Không vẽ gì. Máy chủ chưa bật thì chỉ có một lời gọi GET /api/telemetry. */
export function TelemetryRoot() {
  const pathname = usePathname();
  useEffect(() => {
    void startTelemetry();
  }, []);
  useEffect(() => {
    if (pathname) trackPage(pathname);
  }, [pathname]);
  return null;
}
