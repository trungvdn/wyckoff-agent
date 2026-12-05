import type { Metadata } from "next";
import { ReplayGame } from "@/components/games/replay/ReplayGame";

export const metadata: Metadata = { title: "Bắt Nhịp Sóng Wyckoff" };

/** /tro-choi/bat-nhip-song: Chart Replay Challenge, chạy hết ở trình duyệt (#103, docs/games.md). */
export default function ReplayGamePage() {
  return <ReplayGame />;
}
