"use client";

// Điều hướng trang Tài khoản (#50): từ 768px là menu dọc cột trái (ghim khi cuộn), màn hẹp là hàng tab ngang cuộn được.
// Một `nav` cho cả hai kiểu. Gói dịch vụ giữ trang riêng (/goi-dang-ky), Kết nối DNSE chỉ khi hạng có tính năng `broker`.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { ACCOUNT_BROKER_HREF, ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SECURITY_HREF, ACCOUNT_SETTINGS_HREF, BILLING_HREF } from "@/lib/market";

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const ITEMS: { href: string; label: string; icon: ReactNode }[] = [
  { href: ACCOUNT_HREF, label: "Hồ sơ & Tổng quan", icon: <svg {...ICON}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg> },
  { href: ACCOUNT_NOTIFY_HREF, label: "Thông báo", icon: <svg {...ICON}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg> },
  { href: ACCOUNT_SETTINGS_HREF, label: "Giao diện & Hiển thị", icon: <svg {...ICON}><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></svg> },
  { href: ACCOUNT_SECURITY_HREF, label: "Bảo mật & Phiên đăng nhập", icon: <svg {...ICON}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg> },
  { href: ACCOUNT_BROKER_HREF, label: "Kết nối DNSE", icon: <svg {...ICON}><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg> },
  { href: BILLING_HREF, label: "Gói dịch vụ", icon: <svg {...ICON}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg> },
];

/** `broker`: hiện mục Kết nối DNSE (tính năng `broker` của hạng, hiện chỉ admin, #19). `billing`: hiện Gói dịch vụ khi đã mở bán. */
export function AccountTabs({ broker, billing }: { broker: boolean; billing: boolean }) {
  const pathname = usePathname();
  const items = ITEMS.filter((t) => (broker || t.href !== ACCOUNT_BROKER_HREF) && (billing || t.href !== BILLING_HREF));
  return (
    <nav
      aria-label="Tài khoản"
      className="-mx-4 overflow-x-auto border-b border-line px-4 md:sticky md:top-4 md:mx-0 md:overflow-visible md:border-0 md:px-0 xl:top-30"
    >
      <ul className="m-0 flex list-none gap-5 p-0 md:flex-col md:gap-1">
        {items.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href} className="flex-none">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex h-11 items-center gap-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-pos",
                  // Cột trái hẹp (768–1024px): nhãn dài xuống dòng thay vì bị cắt
                  "md:h-auto md:min-h-11 md:rounded-lg md:px-3 md:py-2 md:leading-snug md:whitespace-normal",
                  active
                    ? "font-semibold text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:rounded-full after:bg-pos md:bg-pos-soft md:text-pos-hover md:after:hidden"
                    : "font-medium text-muted hover:text-fg md:hover:bg-raised",
                )}
              >
                <span className="flex-none max-md:hidden">{t.icon}</span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
