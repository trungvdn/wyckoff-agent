import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { TodayView } from "@/components/today/TodayView";
import { ApiError, getToday } from "@/lib/api";
import { MARKET_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Hôm nay" };

/** "/": trang Hôm nay. Một lần gọi `/api/today`, phần lỗi báo riêng trong phần đó; cả API không trả được thì hiện khung lỗi. */
export default async function TodayPage() {
  const res = await getToday().catch((err: unknown) => {
    if (err instanceof ApiError) return err.message;
    throw err;               // chuyển hướng đăng nhập, lỗi không lường trước -> error.tsx
  });
  return typeof res === "string" ? <ErrorPanel title="Chưa tải được trang Hôm nay" message={res} link={{ href: MARKET_HREF, label: "Xem thị trường" }} /> : <TodayView initial={res} />;
}
