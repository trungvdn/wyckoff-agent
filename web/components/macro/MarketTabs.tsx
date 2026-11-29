"use client";

// Các trang con của Thị trường: VN-Index (/thi-truong), Vĩ mô Việt Nam và Thế giới (#83).
// Kiểu gạch chân chung của mọi trang (components/ui/UnderlineTabs.tsx), pill trạng thái bên phải cùng hàng.
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { StatusPill } from "@/components/layout/Header";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";

const TABS = [
  { href: MARKET_HREF, label: "VN-Index" },
  { href: MACRO_VN_HREF, label: "Vĩ mô Việt Nam" },
  { href: MACRO_WORLD_HREF, label: "Thế giới" },
];

export function MarketTabs() {
  const pathname = usePathname();
  return (
    <UnderlineTabs
      label="Thị trường"
      trailing={<StatusPill />}
      tabs={TABS.map((t) => ({ key: t.href, label: t.label, href: t.href, active: pathname === t.href, onClick: (e) => onMarketTabClick(e as MouseEvent<HTMLAnchorElement>, t.href) }))}
    />
  );
}
