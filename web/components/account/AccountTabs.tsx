"use client";

// Trang Tài khoản (#50): Tổng quan, Thông báo, Kết nối DNSE (#19), Cài đặt (#73); Gói dịch vụ giữ trang riêng (/goi-dang-ky).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/Card";
import { ACCOUNT_BROKER_HREF, ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SETTINGS_HREF, BILLING_HREF } from "@/lib/market";

const TABS = [
  { href: ACCOUNT_HREF, label: "Tổng quan" },
  { href: ACCOUNT_NOTIFY_HREF, label: "Thông báo" },
  { href: ACCOUNT_BROKER_HREF, label: "Kết nối DNSE" },
  { href: ACCOUNT_SETTINGS_HREF, label: "Cài đặt" },
  { href: BILLING_HREF, label: "Gói dịch vụ" },
];

/** `broker`: hiện tab Kết nối DNSE (tính năng `broker` của hạng, hiện chỉ admin, #19). */
export function AccountTabs({ broker }: { broker: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Tài khoản" className="flex gap-1 overflow-x-auto border-b border-line">
      {TABS.filter((t) => broker || t.href !== ACCOUNT_BROKER_HREF).map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "-mb-px inline-flex h-11 flex-none items-center border-b-2 px-4 text-sm transition-colors",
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
