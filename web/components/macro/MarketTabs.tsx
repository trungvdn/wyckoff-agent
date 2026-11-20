"use client";

// Các trang con của Thị trường: VN-Index (/thi-truong), Vĩ mô Việt Nam và Thế giới (#83).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/Card";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";

const TABS = [
  { href: MARKET_HREF, label: "VN-Index" },
  { href: MACRO_VN_HREF, label: "Vĩ mô Việt Nam" },
  { href: MACRO_WORLD_HREF, label: "Thế giới" },
];

export function MarketTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Thị trường" className="flex gap-1 overflow-x-auto border-b border-line">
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
