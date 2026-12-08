import type { Metadata } from "next";
import { GovernorGame } from "@/components/games/governor/GovernorGame";

export const metadata: Metadata = { title: "Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất" };

/** /tro-choi/thong-doc: điều hành lãi suất qua 6 quý, biến cố ngẫu nhiên hoặc khủng hoảng 2008, 2022; chạy hết ở trình
 *  duyệt, Hạt Mầm cộng vào ví chung (#103, docs/games.md#thống-đốc-ngân-hàng). */
export default function GovernorGamePage() {
  return <GovernorGame />;
}
