"use client";

// Đầu trang Thị trường: tiêu đề là tên trang con đang mở (VN-Index, Vĩ mô Việt Nam, Thế giới, #83), pill trạng thái bên phải
// cùng hàng. Không còn hàng tab riêng và không lặp tên mục: chuyển trang con bằng menu xổ Thị trường trên thanh menu
// (navItems.ts), cùng kiểu Đầu tư giả lập (PaperTabs).
import { usePathname } from "next/navigation";
import { StatusPill } from "@/components/layout/Header";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";

const TABS = [
  { href: MARKET_HREF, label: "VN-Index" },
  { href: MACRO_VN_HREF, label: "Vĩ mô Việt Nam" },
  { href: MACRO_WORLD_HREF, label: "Thế giới" },
];

export function MarketTabs() {
  const pathname = usePathname();
  const current = TABS.find((t) => t.href === pathname) ?? TABS[0];
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-8 gap-y-2">
      <p className="m-0 min-w-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]">{current.label}</p>
      <StatusPill />
    </div>
  );
}
