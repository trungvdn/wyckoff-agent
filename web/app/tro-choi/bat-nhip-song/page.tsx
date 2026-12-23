import type { Metadata } from "next";
import { ReplayGame } from "@/components/games/replay/ReplayGame";

export const metadata: Metadata = { title: "Bắt Nhịp Sóng Wyckoff" };

/** /tro-choi/bat-nhip-song: 5 con sóng vượt biên, đi tiếp hay quay lại (#103, docs/games.md). */
export default function ReplayGamePage() {
  return <ReplayGame />;
}
