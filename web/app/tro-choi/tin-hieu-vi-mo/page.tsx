import type { Metadata } from "next";
import { SignalGame } from "@/components/games/signal/SignalGame";

export const metadata: Metadata = { title: "Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên?" };

/** /tro-choi/tin-hieu-vi-mo: 5 chặng đọc tin, cắm cờ đoán thuyền ngành nào nổi, thuyền nào chìm rồi thả sóng; chạy hết ở
 *  trình duyệt, Hạt Mầm cộng vào ví chung (#103, docs/games.md#tín-hiệu-vĩ-mô). */
export default function SignalGamePage() {
  return <SignalGame />;
}
