// Điều hướng giữa ba tab Thị trường (VN-Index, Vĩ mô Việt Nam, Thế giới) mà không tải lại trang. Tách khỏi shell để menu
// trái và hàng tab dùng được mà không kéo theo biểu đồ vào mọi trang.
import type { MouseEvent } from "react";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";
import type { MarketTab } from "@/lib/marketTabCache";

export const MARKET_TABS: MarketTab[] = ["index", "vn", "world"];
export const MARKET_TAB_HREF: Record<MarketTab, string> = { index: MARKET_HREF, vn: MACRO_VN_HREF, world: MACRO_WORLD_HREF };

export function marketTabOf(pathname: string): MarketTab {
  if (pathname === MACRO_VN_HREF) return "vn";
  if (pathname === MACRO_WORLD_HREF) return "world";
  return "index";
}

const isMarketPath = (p: string) => p === MARKET_HREF || p.startsWith(`${MARKET_HREF}/`);

/** Bấm link sang tab khác của Thị trường khi đang ở trang này: đổi URL tại chỗ, không điều hướng Next (không unmount).
 *  Bấm kèm phím (mở tab mới...) thì để trình duyệt tự xử lý. */
export function onMarketTabClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (!MARKET_TABS.some((t) => MARKET_TAB_HREF[t] === href)) return;
  if (!isMarketPath(window.location.pathname)) return;   // từ trang khác thì điều hướng Next bình thường
  e.preventDefault();
  if (href !== window.location.pathname) window.history.pushState(null, "", href);
}

