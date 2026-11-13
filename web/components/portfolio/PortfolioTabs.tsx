"use client";

// Hai trang con của Danh mục (#43): Nắm giữ (/danh-muc) và Theo dõi (/danh-muc/theo-doi).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/Card";
import { PORTFOLIO_HREF, WATCHLIST_HREF } from "@/lib/market";

const TABS = [
  { href: PORTFOLIO_HREF, label: "Nắm giữ" },
  { href: WATCHLIST_HREF, label: "Theo dõi" },
];

export function PortfolioTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Danh mục" className="flex gap-1 border-b border-line">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "-mb-px inline-flex h-11 items-center border-b-2 px-4 text-sm transition-colors",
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
