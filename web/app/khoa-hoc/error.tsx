"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { reportError } from "@/lib/telemetry";

// Lỗi không lường trước khi dựng trang khóa học hoặc trang bài học
export default function CourseError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "/khoa-hoc"), [error]);
  return (
    <ErrorPanel
      title="Đã có lỗi khi hiển thị khóa học"
      message={error.digest ? `Mã lỗi: ${error.digest}` : error.message}
      onRetry={reset}
    />
  );
}
