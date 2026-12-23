import type { Metadata } from "next";
import { ValuationGame } from "@/components/games/valuation/ValuationGame";

export const metadata: Metadata = { title: "Cân Định Giá: Đắt Hay Rẻ?" };

/** /tro-choi/can-dinh-gia: Valuation Scale, 21 doanh nghiệp hư cấu, chạy hết ở trình duyệt (#103, docs/games.md). */
export default function ValuationGamePage() {
  return <ValuationGame />;
}
