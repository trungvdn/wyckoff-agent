"use client";

// Banner Dự Đoán Phiên Mai (#103) chỉ ở hai tab Vĩ mô của /thi-truong; tab VN-Index có nút gọn "Dự đoán phiên tới" ở đầu
// trang để trò chơi không chiếm chỗ của số liệu thị trường.
import { usePathname } from "next/navigation";
import { PulseBanner } from "@/components/games/pulse/PulseBanner";
import { marketTabOf } from "@/lib/marketTabNav";

export function MacroPulseBanner() {
  // Vĩ mô Việt Nam cũng bỏ banner: màn đầu dành cho số liệu (bản nâng cấp 12/2026); trò chơi vẫn ở menu Thử thách
  const tab = marketTabOf(usePathname());
  // Thế giới V1.0 (18/12/2026): banner thu thành nút gọn ở hàng tab của trang (MacroWorldView), không chiếm một hàng
  return tab === "index" || tab === "vn" || tab === "world" ? null : <PulseBanner />;
}
