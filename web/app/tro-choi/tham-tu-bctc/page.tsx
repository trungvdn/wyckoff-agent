import type { Metadata } from "next";
import { RedFlagGame } from "@/components/games/redflag/RedFlagGame";

export const metadata: Metadata = { title: "Thám Tử Báo Cáo Tài Chính" };

/** /tro-choi/tham-tu-bctc: ghim hai dòng không khớp nhau rồi kết luận, 20 hồ sơ hư cấu, chạy hết ở trình duyệt (#103, docs/games.md). */
export default function RedFlagGamePage() {
  return <RedFlagGame />;
}
