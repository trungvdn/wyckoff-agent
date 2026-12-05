import type { Metadata } from "next";
import { CycleGame } from "@/components/games/cycle/CycleGame";

export const metadata: Metadata = { title: "Vòng Quay Khủng Hoảng" };

/** /tro-choi/vong-quay-khung-hoang: Market Cycle Survivor, 8 quý phân bổ tài sản, server giữ lợi suất (#103, docs/games.md). */
export default function CycleGamePage() {
  return <CycleGame />;
}
