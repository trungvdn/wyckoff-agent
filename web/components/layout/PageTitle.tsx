"use client";

// Tiêu đề trang lớn ở đầu vùng nội dung, như "Order Ticket" của Client Portal IBKR (05/12/2026): tên mục menu đang mở.
// Bên dưới là hàng tab con của từng trang (`UnderlineTabs`, gạch chân xanh ngọc), rồi nội dung trang giữ nguyên.
// Không dùng <h1>: mỗi trang đã có tiêu đề chính của mình (nhiều trang để sr-only).
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { StockBar } from "@/components/layout/Header";
import { cx } from "@/components/ui/Card";
import {
  ACCOUNT_HREF, ADMIN_HREF, AVATAR_HREF, BILLING_HREF, CONTESTS_HREF, COURSE_HREF, COMPASS_GAME_HREF, COMPOSITE_GAME_HREF, CYCLE_GAME_HREF, GOVERNOR_GAME_HREF, ORDER_GAME_HREF, SIGNAL_GAME_HREF, VALUATION_GAME_HREF, GAMES_HREF, GEM_SHOP_HREF, DUEL_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, JOURNEY_HREF, MARKET_HREF,
  NOTIFICATIONS_HREF, pageFrameClass, SCREENER_HREF, STOCKS_HREF, TODAY_HREF, isBarePage, isContestPage, isFundamentalPage, isLeaguePage, isPaperPage, isPortfolioPage, isSettingsPage, isStocksPage,
} from "@/lib/market";

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Tên mục menu theo đường dẫn, cùng tên với thanh menu; trang không thuộc mục nào thì không có tiêu đề này. */
export function menuTitle(pathname: string): string | null {
  if (pathname === TODAY_HREF) return "Hôm nay";
  if (under(pathname, MARKET_HREF)) return "Thị trường";
  if (isPortfolioPage(pathname)) return "Danh mục";
  if (isPaperPage(pathname)) return "Đầu tư giả lập";
  if (isContestPage(pathname) || under(pathname, CONTESTS_HREF)) return "Đấu trí bảng điện";
  if (under(pathname, GAMES_HREF)) return "Thử thách";
  if (pathname === SCREENER_HREF) return "Lọc cổ phiếu";
  // Hai mục con của Phân tích cổ phiếu: tiêu đề là tên mục con đang mở, không còn hàng tab riêng (chuyển bằng menu xổ)
  if (isStocksPage(pathname)) return isFundamentalPage(pathname) ? "Phân tích cơ bản" : "Phương pháp Wyckoff";
  if (under(pathname, COURSE_HREF)) return "Khóa học";
  if (under(pathname, JOURNEY_HREF)) return "Hành trình";
  if (pathname === GEM_SHOP_HREF) return "Cửa hàng";
  if (under(pathname, ACCOUNT_HREF)) return "Tài khoản";
  if (under(pathname, BILLING_HREF)) return "Gói dịch vụ";
  if (pathname === ADMIN_HREF) return "Quản trị";
  if (pathname === NOTIFICATIONS_HREF) return "Thông báo";
  return null;
}

export function PageTitle() {
  const pathname = usePathname();
  // Đầu tư giả lập tự vẽ tiêu đề cùng ô tài khoản (PaperTabs), Bảng giá thì không có tiêu đề; Thị trường tự vẽ tên trang con (MarketTabs)
  // Hôm nay tự vẽ h1 là câu kết luận của phiên (TodayView)
  // Lọc cổ phiếu tự vẽ h1 trong toolbar cùng bộ lọc đã lưu và phiên quét (ScreenerView)
  // Bắt Nhịp Sóng Wyckoff, Thám Tử Báo Cáo Tài Chính có HUD riêng mang tên trò chơi: bỏ tiêu đề lớn để bàn chơi vừa một màn hình
  // Hành trình tự vẽ h1 cùng hàng số nhiệm vụ, XP, Ngọc (JourneyView)
  // Studio nhân vật có đường dẫn về Đấu trí bảng điện và h1 riêng (AvatarEditor)
  // Giải tháng, Giải nhóm tự vẽ tên mục cùng hàng Giải tháng, Giải nhóm (ContestBar)
  // Tài khoản, Gói dịch vụ: khung Cài đặt tự vẽ h1 (SettingsShell)
  const title = isSettingsPage(pathname) || pathname === TODAY_HREF || pathname === CONTESTS_HREF || pathname === AVATAR_HREF || isLeaguePage(pathname) || pathname === SCREENER_HREF || isBarePage(pathname) || isPaperPage(pathname) || under(pathname, MARKET_HREF) || pathname === REPLAY_GAME_HREF || pathname === REDFLAG_GAME_HREF || pathname === DUEL_GAME_HREF || pathname === PULSE_GAME_HREF || pathname === CYCLE_GAME_HREF || pathname === VALUATION_GAME_HREF || pathname === GOVERNOR_GAME_HREF || pathname === SIGNAL_GAME_HREF || pathname === ORDER_GAME_HREF || pathname === COMPOSITE_GAME_HREF || pathname === COMPASS_GAME_HREF || pathname === GAMES_HREF || pathname === JOURNEY_HREF ? null : menuTitle(pathname);
  if (!title) return null;
  // Trang một mã (Phân tích cơ bản, Phương pháp Wyckoff): ô mã, Theo dõi nằm bên phải cùng hàng với tiêu đề (không chiếm hàng riêng)
  if (isStocksPage(pathname) && pathname !== STOCKS_HREF) {
    return (
      // `data-stock-title`: trang Phương pháp Wyckoff ẩn hàng này (globals.css), ô mã và Theo dõi nằm trong thanh mã của trang
      <div data-stock-title className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="m-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]">{title}</p>
        <Suspense fallback={<div className="h-10" />}><StockBar /></Suspense>
      </div>
    );
  }
  return <p className={cx("m-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]", pageFrameClass(pathname))}>{title}</p>;
}
