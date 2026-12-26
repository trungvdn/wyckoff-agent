import type { Metadata } from "next";
import { CompositeGame } from "@/components/games/composite/CompositeGame";

export const metadata: Metadata = { title: "Thám tử Composite Man" };

/** /tro-choi/tham-tu-composite-man: 5 vụ, mỗi vụ tìm SC, AR, ST, Spring trên biểu đồ mô phỏng trong 45 giây; chạy hết ở
 *  trình duyệt, Hạt Mầm cộng vào ví chung (#103, docs/games.md#thám-tử-composite-man). */
export default function CompositeGamePage() {
  return <CompositeGame />;
}
