"use client";

// Ba tab của Đầu tư giả lập (#85): Tổng quan, Sổ lệnh, Lịch sử. Từ 1280px cột trái cũng có mục con tương ứng.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/Card";
import { PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, paperHref } from "@/lib/market";
import { usePaperAccount } from "./PaperAccount";

export const PAPER_TABS = [
  { href: PAPER_HREF, label: "Tổng quan" },
  { href: PAPER_ORDERS_HREF, label: "Sổ lệnh" },
  { href: PAPER_HISTORY_HREF, label: "Lịch sử" },
];

export function PaperTabs() {
  const pathname = usePathname();
  const account = usePaperAccount();
  return (
    <nav aria-label="Đầu tư giả lập" className="flex gap-1 overflow-x-auto border-b border-line">
      {PAPER_TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={paperHref(t.href, account)}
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
