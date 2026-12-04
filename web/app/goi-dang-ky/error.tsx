"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { reportError } from "@/lib/telemetry";

// Lỗi không lường trước khi dựng trang (lỗi API có thông báo đã được page.tsx hiển thị tại chỗ)
export default function BillingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "/goi-dang-ky"), [error]);
  return (
    <ErrorPanel
      title="Đã có lỗi khi hiển thị trang gói dịch vụ"
      message={error.digest ? `Mã lỗi: ${error.digest}` : error.message}
      onRetry={reset}
    />
  );
}
