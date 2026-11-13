import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { WatchlistView } from "@/components/watchlist/WatchlistView";
import { ApiError, getWatchlist } from "@/lib/api";

export const metadata: Metadata = { title: "Theo dõi" };

/** /danh-muc/theo-doi: danh sách theo dõi (#43). Mọi số liệu tính ở server (FastAPI). */
export default async function WatchlistPage() {
  const result = await getWatchlist().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được danh sách theo dõi";
    return <ErrorPanel title={title} message={result.message} />;
  }
  return <WatchlistView data={result} />;
}
