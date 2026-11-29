import type { Metadata } from "next";
import { TodayView, type Section, type TodayData } from "@/components/today/TodayView";
import { ApiError, getContests, getCourse, getCourseProgress, getCourses, getFilters, getMarket, getPaper, getPortfolio, getScan, getSession, getWatchlist } from "@/lib/api";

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

/** Danh sách khóa học, khóa đầu lộ trình và tiến độ của người dùng ở khóa đó; chưa có khóa nào thì null. */
async function loadCourse() {
  const courses = await getCourses();
  const first = courses[0];
  if (!first) return null;
  const [outline, progress] = await Promise.all([getCourse(first.id), getCourseProgress(first.id)]);
  return { courses, outline, progress };
}

/** "/": trang Hôm nay. Mỗi khối tải độc lập, khối lỗi không chặn khối khác. */
export default async function TodayPage() {
  const [market, portfolio, watchlist, scan, paper, contests, course, session] = await Promise.all([
    section(getMarket()), section(getPortfolio()), section(getWatchlist()), section(loadScan()),
    section(getPaper()), section(getContests()), section(loadCourse()),
    getSession().catch(() => null), // chỉ để lấy tên cho lời chào; lỗi thì chào không tên
  ]);
  const data: TodayData = { market, portfolio, watchlist, scan, paper, contests, course, username: session?.username ?? null };
  return <TodayView data={data} />;
}
