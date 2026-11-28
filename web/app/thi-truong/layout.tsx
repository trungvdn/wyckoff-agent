import type { ReactNode } from "react";
import { MarketTabShell } from "@/components/market/MarketTabShell";
import { MarketTabs } from "@/components/macro/MarketTabs";

/** Khung chung của /thi-truong: tab VN-Index, Vĩ mô Việt Nam, Thế giới (#83). */
export default function MarketLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <MarketTabs />
      <MarketTabShell>{children}</MarketTabShell>
    </div>
  );
}
