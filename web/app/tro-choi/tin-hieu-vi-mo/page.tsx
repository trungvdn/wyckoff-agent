import type { Metadata } from "next";
import { SignalGame } from "@/components/games/signal/SignalGame";

export const metadata: Metadata = { title: "Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên?" };

/** /tro-choi/tin-hieu-vi-mo: 5 bản tin vĩ mô khẩn, chọn nhóm ngành hưởng lợi mạnh nhất, xem chuỗi truyền dẫn; chạy hết ở
 *  trình duyệt, Hạt Mầm cộng vào ví chung (#103, docs/games.md#tín-hiệu-vĩ-mô). */
export default function SignalGamePage() {
  return <SignalGame />;
}
