import type { Metadata } from "next";
import { OrderGame } from "@/components/games/order/OrderGame";

export const metadata: Metadata = { title: "Thử Thách Bản Lĩnh Vào Lệnh" };

/** /tro-choi/ban-linh-vao-lenh: Tactical Order Simulator, 3 vòng ATO, liên tục, ATC; server giữ kịch bản và chấm điểm
 *  (wyckoff/order_drill.py, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh). */
export default function OrderGamePage() {
  return <OrderGame />;
}
