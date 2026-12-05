import type { Metadata } from "next";
import { PulseGame } from "@/components/games/pulse/PulseGame";

export const metadata: Metadata = { title: "Dự Đoán Phiên Mai" };

/** /tro-choi/du-doan-phien-mai: phiếu dự đoán 3 câu cho phiên giao dịch kế tiếp, chốt sổ 08:45 (#103, docs/games.md). */
export default function PulseGamePage() {
  return <PulseGame />;
}
