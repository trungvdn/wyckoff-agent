"use client";

// Hàng tab con của mục Giải đấu (#102): Giải tháng (/giai-dau) và Giải nhóm (/giai-dau/nhom...).
import { usePathname } from "next/navigation";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { CONTESTS_HREF, LEAGUES_HREF, isLeaguePage } from "@/lib/market";

export function ContestTabs() {
  const pathname = usePathname();
  const league = isLeaguePage(pathname);
  return (
    <UnderlineTabs label="Loại giải" tabs={[
      { key: "month", label: "Giải tháng", href: CONTESTS_HREF, active: !league },
      { key: "league", label: "Giải nhóm", href: LEAGUES_HREF, active: league },
    ]} />
  );
}
