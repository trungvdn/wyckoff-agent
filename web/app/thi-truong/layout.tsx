import type { ReactNode } from "react";
import { MarketTabShell } from "@/components/market/MarketTabShell";
import { MacroPulseBanner } from "@/components/market/MacroPulseBanner";

/** Khung chung của /thi-truong: tab VN-Index, Vĩ mô Việt Nam, Thế giới (#83), mỗi tab tự vẽ đầu trang; banner nhắc Dự Đoán Phiên Mai (#103) ở
 *  hai tab Vĩ mô (tab VN-Index có nút gọn ở cuối trang). */
export default function MarketLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <MacroPulseBanner />
      <MarketTabShell>{children}</MarketTabShell>
    </div>
  );
}
