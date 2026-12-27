"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { reportError } from "@/lib/telemetry";

// Lỗi không lường trước khi dựng trang (lỗi API có thông báo đã được page.tsx hiển thị tại chỗ)
export default function DividendError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "/co-tuc-tiet-kiem"), [error]);
  return <ErrorPanel title="Đã có lỗi khi hiển thị Cổ tức hay gửi tiết kiệm" message="Trang gặp lỗi khi dựng số liệu. Bấm Thử lại, nếu vẫn lỗi hãy báo cho chúng tôi ở nút Hỗ trợ." onRetry={reset} />;
}
