import type { Metadata } from "next";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { RuleSetsView } from "@/components/portfolio/RuleSetsView";
import { ApiError, getRuleSets } from "@/lib/api";

export const metadata: Metadata = { title: "Bộ quy tắc" };

/** /danh-muc/bo-quy-tac: bộ quy tắc bán dùng chung cho nhiều mã (#38). */
export default async function RuleSetsPage() {
  const result = await getRuleSets().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  // Cần gói dịch vụ (#36): cùng quyền với Danh mục
  if (result instanceof ApiError && result.code === PLAN_REQUIRED) return <PlanRequired message={result.message} />;
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được bộ quy tắc";
    return <ErrorPanel title={title} message={result.message} />;
  }
  return <RuleSetsView data={result} />;
}
