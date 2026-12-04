"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { reportError } from "@/lib/telemetry";

// Lỗi không lường trước khi dựng trang Hôm nay (lỗi API của từng khối đã hiện ngay trong khối đó)
export default function TodayError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "/"), [error]);
  return (
    <ErrorPanel
      title="Đã có lỗi khi hiển thị trang Hôm nay"
      message={error.digest ? `Mã lỗi: ${error.digest}` : error.message}
      onRetry={reset}
    />
  );
}
