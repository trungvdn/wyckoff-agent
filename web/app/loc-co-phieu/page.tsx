import type { Metadata } from "next";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ScreenerView } from "@/components/screener/ScreenerView";
import { ApiError, getFilters, getScan } from "@/lib/api";

export const metadata: Metadata = { title: "Lọc cổ phiếu" };

/** /loc-co-phieu: lọc theo kết quả quét đã lưu. Quét ở server (FastAPI), lọc ở trình duyệt. */
export default async function ScreenerPage({ searchParams }: { searchParams: Promise<{ "bo-loc"?: string | string[]; dk?: string | string[] }> }) {
  const { "bo-loc": raw, dk } = await searchParams;
  const filterId = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : null; // ?bo-loc=<id>: mở sẵn bộ lọc đã lưu
  const link = typeof dk === "string" ? dk : null; // ?dk=<điều kiện>: link chia sẻ (lib/screener.ts::decodeFilters)
  const result = await Promise.all([getScan(), getFilters()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  // Cần gói dịch vụ (#36): báo gói nào mở được, không chuyển trang
  if (result instanceof ApiError && result.code === PLAN_REQUIRED) return <PlanRequired message={result.message} />;
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được kết quả quét";
    return <ErrorPanel title={title} message={result.message} />;
  }
  const [scan, saved] = result;
  return <ScreenerView key={link ?? filterId ?? "default"} data={scan} saved={saved} initialId={filterId} initialLink={link} />;
}
