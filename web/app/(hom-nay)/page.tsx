import type { Metadata } from "next";
import { TodayView, type Section, type TodayData } from "@/components/today/TodayView";
import { ApiError, getFilters, getMarket, getPortfolio, getScan, getWatchlist } from "@/lib/api";

export const metadata: Metadata = { title: "Hôm nay" };

/** Lỗi API thành thông báo của khối; lỗi không lường trước ném tiếp -> error.tsx. */
async function section<T>(p: Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await p };
  } catch (err) {
    if (err instanceof ApiError) return { ok: false, error: err.message, code: err.code };
    throw err;
  }
}

async function loadScan() {
  const [latest, saved] = await Promise.all([getScan(), getFilters()]);
  // sessions xếp mới nhất trước; phiên thứ hai là phiên để so "mã mới khớp"
  const prevAsOf = latest.as_of ? latest.sessions.find((s) => s < latest.as_of!) : undefined;
  const previous = prevAsOf ? await getScan(prevAsOf) : null;
  return { latest, previous, saved };
}

/** "/": trang Hôm nay, gom thị trường, quy tắc bán, thay đổi trong danh mục và danh sách theo dõi, mã mới khớp bộ lọc. */
export default async function TodayPage() {
  const [market, portfolio, watchlist, scan] = await Promise.all([
    section(getMarket()), section(getPortfolio()), section(getWatchlist()), section(loadScan()),
  ]);
  const data: TodayData = { market, portfolio, watchlist, scan };
  return <TodayView data={data} />;
}
