import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ScreenerView } from "@/components/screener/ScreenerView";
import { ApiError, getFilters, getScan } from "@/lib/api";

export const metadata: Metadata = { title: "Lọc cổ phiếu" };

/** /loc-co-phieu: lọc theo kết quả quét đã lưu. Quét ở server (FastAPI), lọc ở trình duyệt. */
export default async function ScreenerPage({ searchParams }: { searchParams: Promise<{ "bo-loc"?: string | string[] }> }) {
  const raw = (await searchParams)["bo-loc"];
  const filterId = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : null; // ?bo-loc=<id>: mở sẵn bộ lọc đã lưu
  const result = await Promise.all([getScan(), getFilters()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được kết quả quét";
    return <ErrorPanel title={title} message={result.message} />;
  }
  const [scan, saved] = result;
  return <ScreenerView key={filterId ?? "default"} data={scan} saved={saved} initialId={filterId} />;
}
