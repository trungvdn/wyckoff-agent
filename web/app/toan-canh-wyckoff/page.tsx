import type { Metadata } from "next";
import { DEMO_ONLY, DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { OverviewView } from "@/components/overview/OverviewView";
import { ApiError, getWyckoffBreadth, getWyckoffOverview } from "@/lib/api";
import { DEMO_SYMBOL, readingHref } from "@/lib/market";

export const metadata: Metadata = { title: "Toàn cảnh Wyckoff" };

/** /toan-canh-wyckoff: vị trí mọi mã trong chu kỳ, đọc từ lượt quét gần nhất (docs/wyckoff-overview.md). */
export default async function OverviewPage() {
  const [result, breadth] = await Promise.all([
    getWyckoffOverview().catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err; // lỗi không lường trước -> error.tsx
    }),
    getWyckoffBreadth().catch(() => null), // lỗi riêng hai phần cuối trang: báo tại chỗ kèm nút thử lại, bản đồ vẫn hiện
  ]);
  if (result instanceof ApiError) {
    if (result.code === DEMO_ONLY) return <DemoOnlyPanel symbol="Toàn cảnh Wyckoff" demoHref={readingHref(DEMO_SYMBOL)} />;
    return <ErrorPanel title={result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được Toàn cảnh Wyckoff"} message={result.message} />;
  }
  return <OverviewView data={result} breadth={breadth} />;
}
