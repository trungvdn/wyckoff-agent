"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { TODAY_HREF } from "@/lib/market";
import { reportError } from "@/lib/telemetry";

// Lỗi không lường trước khi dựng trang (lỗi API có thông báo đã được page.tsx hiển thị tại chỗ)
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "/quan-tri"), [error]);
  return (
    <main className="mx-auto w-full max-w-[760px] px-4 py-10">
      <ErrorPanel
        title="Đã có lỗi khi hiển thị trang quản trị"
        message={error.digest ? `Bấm Thử lại; vẫn lỗi thì tra mã ${error.digest} trong log.` : "Bấm Thử lại; vẫn lỗi thì xem log của máy chủ web."}
        onRetry={reset}
        link={{ href: TODAY_HREF, label: "Về ứng dụng" }}
      />
    </main>
  );
}
