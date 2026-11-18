import type { Metadata } from "next";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PortfolioView } from "@/components/portfolio/PortfolioView";
import { ApiError, getClosedHoldings, getPortfolio } from "@/lib/api";

export const metadata: Metadata = { title: "Danh mục" };

/** /danh-muc: các mã đang giữ và lịch sử chốt (#61). Mọi số liệu tính ở server (FastAPI). */
export default async function PortfolioPage() {
  const [result, closed] = await Promise.all([
    getPortfolio().catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err; // lỗi không lường trước -> error.tsx
    }),
    getClosedHoldings().catch(() => null), // lịch sử chốt lỗi thì thẻ Đã chốt báo lỗi, thẻ Đang giữ vẫn dùng được
  ]);
  // Cần gói dịch vụ (#36): báo gói nào mở được, không chuyển trang
  if (result instanceof ApiError && result.code === PLAN_REQUIRED) return <PlanRequired message={result.message} />;
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được danh mục";
    return <ErrorPanel title={title} message={result.message} />;
  }
  return <PortfolioView data={result} closed={closed} />;
}
