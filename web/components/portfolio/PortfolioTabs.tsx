"use client";

// Các trang con của Danh mục: Nắm giữ (/danh-muc), Theo dõi (/danh-muc/theo-doi, #43), Bộ quy tắc (/danh-muc/bo-quy-tac, #38), Kiểm tra quy tắc bán (/danh-muc/kiem-tra-quy-tac-ban, #60).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/Card";
import { FORWARD_TEST_HREF, PORTFOLIO_HREF, RULE_SETS_HREF, WATCHLIST_HREF } from "@/lib/market";

const TABS = [
  { href: PORTFOLIO_HREF, label: "Nắm giữ" },
  { href: WATCHLIST_HREF, label: "Theo dõi" },
  { href: RULE_SETS_HREF, label: "Bộ quy tắc" },
  { href: FORWARD_TEST_HREF, label: "Kiểm tra quy tắc bán" },
];

export function PortfolioTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Danh mục" className="flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map((t) => {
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
