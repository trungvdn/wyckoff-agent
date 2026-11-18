import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ForwardTestView } from "@/components/forward/ForwardTestView";
import { ApiError, getForwardTest } from "@/lib/api";

export const metadata: Metadata = { title: "Kiểm tra quy tắc bán" };

/** /danh-muc/kiem-tra-quy-tac-ban: vị thế giả định, bán theo quy tắc so với giữ tiếp (#60). Mọi số liệu tính ở server (FastAPI). */
export default async function ForwardTestPage() {
  const result = await getForwardTest().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được trang Kiểm tra quy tắc bán";
    return <ErrorPanel title={title} message={result.message} />;
  }
  return <ForwardTestView data={result} />;
}
