"use client";

// Hàng tab con của mục Giải đấu (#102): Giải tháng (/giai-dau) và Giải nhóm (/giai-dau/nhom...).
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { CONTESTS_HREF, LEAGUES_HREF, isLeaguePage } from "@/lib/market";

/** `trailing`: phần tử ở góc phải cùng hàng tab (nút Nhân vật của trang Giải tháng) */
export function ContestTabs({ trailing }: { trailing?: ReactNode } = {}) {
  const pathname = usePathname();
  const league = isLeaguePage(pathname);
  return (
    <UnderlineTabs label="Loại giải" tabs={[
      { key: "month", label: "Giải tháng", href: CONTESTS_HREF, active: !league },
      { key: "league", label: "Giải nhóm", href: LEAGUES_HREF, active: league },
    ]} trailing={trailing} />
  );
}
