import type { Metadata } from "next";
import { OrderGame } from "@/components/games/order/OrderGame";

export const metadata: Metadata = { title: "Thử Thách Bản Lĩnh Vào Lệnh" };

/** /tro-choi/ban-linh-vao-lenh: cầu thang giá, ba phiên mua bán đủ 8 thùng hàng; server giữ diễn biến và khớp lệnh
 *  (wyckoff/order_drill.py, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh). */
export default function OrderGamePage() {
  return <OrderGame />;
}
