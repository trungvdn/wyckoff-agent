"use client";

// Trang Tài khoản (#50): Tổng quan, Thông báo, Kết nối DNSE (#19), Cài đặt (#73); Gói dịch vụ giữ trang riêng (/goi-dang-ky).
import { usePathname } from "next/navigation";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { ACCOUNT_BROKER_HREF, ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SETTINGS_HREF, BILLING_HREF } from "@/lib/market";

const TABS = [
  { href: ACCOUNT_HREF, label: "Tổng quan" },
  { href: ACCOUNT_NOTIFY_HREF, label: "Thông báo" },
  { href: ACCOUNT_BROKER_HREF, label: "Kết nối DNSE" },
  { href: ACCOUNT_SETTINGS_HREF, label: "Cài đặt" },
  { href: BILLING_HREF, label: "Gói dịch vụ" },
];

/** `broker`: hiện tab Kết nối DNSE (tính năng `broker` của hạng, hiện chỉ admin, #19). `billing`: hiện tab Gói dịch vụ khi đã mở bán. */
export function AccountTabs({ broker, billing }: { broker: boolean; billing: boolean }) {
  const pathname = usePathname();
  return (
    <UnderlineTabs
      label="Tài khoản"
      tabs={TABS.filter((t) => (broker || t.href !== ACCOUNT_BROKER_HREF) && (billing || t.href !== BILLING_HREF)).map((t) => ({ key: t.href, label: t.label, href: t.href, active: pathname === t.href }))}
    />
  );
}
