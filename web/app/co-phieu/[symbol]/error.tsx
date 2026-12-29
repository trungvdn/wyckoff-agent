"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { WorkspaceData } from "@/components/dashboard/WorkspaceLayout";
import { reportError } from "@/lib/telemetry";

// Lỗi không lường trước khi dựng trang (lỗi API có thông báo đã được page.tsx hiển thị tại chỗ)
export default function StockError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "/co-phieu/[symbol]"), [error]);
  // Nằm trong ô riêng của lưới ở layout (WorkspaceLayout): Watchlist vẫn ở cạnh để chọn mã khác
  return (
    <div>
    <WorkspaceData data={null} />
    <ErrorPanel
      title="Đã có lỗi khi hiển thị phân tích"
      message={error.digest ? `Mã lỗi: ${error.digest}` : error.message}
      onRetry={reset}
    />
    </div>
  );
}
