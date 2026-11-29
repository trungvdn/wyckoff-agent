"use client";

// Các trang con của Danh mục: Nắm giữ (/danh-muc), Theo dõi (/danh-muc/theo-doi, #43), Bộ quy tắc (/danh-muc/bo-quy-tac, #38). Giả lập mua bán (#60) đã bỏ, thay bằng menu Đầu tư giả lập (#85).
// Sổ lệnh (/danh-muc/so-lenh, #20) chỉ hiện khi API báo được đặt lệnh (admin, máy chủ bật WYCKOFF_DNSE_TRADING).
import { usePathname } from "next/navigation";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { useDnseTradingEnabled } from "@/lib/dnseTrading";
import { ORDER_BOOK_HREF, PORTFOLIO_HREF, RULE_SETS_HREF, WATCHLIST_HREF } from "@/lib/market";

const TABS = [
  { href: PORTFOLIO_HREF, label: "Nắm giữ" },
  { href: WATCHLIST_HREF, label: "Theo dõi" },
  { href: RULE_SETS_HREF, label: "Bộ quy tắc" },
];

export function PortfolioTabs() {
  const pathname = usePathname();
  // Gói không có tính năng broker thì API trả 403: chỉ ẩn tab, không báo lỗi
  const trading = useDnseTradingEnabled();
  const tabs = trading || pathname === ORDER_BOOK_HREF ? [...TABS, { href: ORDER_BOOK_HREF, label: "Sổ lệnh" }] : TABS;
  return <UnderlineTabs label="Danh mục" tabs={tabs.map((t) => ({ key: t.href, label: t.label, href: t.href, active: pathname === t.href }))} />;
}
