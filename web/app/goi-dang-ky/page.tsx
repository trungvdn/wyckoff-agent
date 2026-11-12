import type { Metadata } from "next";
import { BillingView } from "@/components/billing/BillingView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getBilling } from "@/lib/api";

export const metadata: Metadata = { title: "Gói dịch vụ" };

/** /goi-dang-ky: gói đăng ký, hạn dùng, thanh toán và phiếu thu (roadmap #35). */
export default async function BillingPage() {
  const result = await getBilling().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được thông tin gói";
    return <ErrorPanel title={title} message={result.message} />;
  }
  return <BillingView data={result} />;
}
