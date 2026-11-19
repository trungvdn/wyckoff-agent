"use client";

// Các trang con của Danh mục: Nắm giữ (/danh-muc), Theo dõi (/danh-muc/theo-doi, #43), Bộ quy tắc (/danh-muc/bo-quy-tac, #38), Giả lập mua bán (/danh-muc/kiem-tra-quy-tac-ban, #60).
// Sổ lệnh (/danh-muc/so-lenh, #20) chỉ hiện khi API báo được đặt lệnh (admin, máy chủ bật WYCKOFF_DNSE_TRADING).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { getDnseTrading } from "@/lib/api";
import { FORWARD_TEST_HREF, ORDER_BOOK_HREF, PORTFOLIO_HREF, RULE_SETS_HREF, WATCHLIST_HREF } from "@/lib/market";

const TABS = [
  { href: PORTFOLIO_HREF, label: "Nắm giữ" },
  { href: WATCHLIST_HREF, label: "Theo dõi" },
  { href: RULE_SETS_HREF, label: "Bộ quy tắc" },
  { href: FORWARD_TEST_HREF, label: "Giả lập mua bán" },
];

export function PortfolioTabs() {
  const pathname = usePathname();
  const [trading, setTrading] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    // Gói không có tính năng broker thì API trả 403: chỉ ẩn tab, không báo lỗi
    getDnseTrading(ctrl.signal).then((s) => setTrading(s.enabled), () => setTrading(false));
    return () => ctrl.abort();
  }, []);
  const tabs = trading || pathname === ORDER_BOOK_HREF ? [...TABS, { href: ORDER_BOOK_HREF, label: "Sổ lệnh" }] : TABS;
  return (
    <nav aria-label="Danh mục" className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "-mb-px inline-flex h-11 items-center border-b-2 px-4 text-sm whitespace-nowrap transition-colors",
              active ? "border-pos font-semibold text-fg" : "border-transparent font-medium text-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
