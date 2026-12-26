import type { Metadata } from "next";
import { CompassGame } from "@/components/games/compass/CompassGame";

export const metadata: Metadata = { title: "La Bàn Dòng Tiền" };

/** /tro-choi/la-ban-dong-tien: Money Flow Compass, đặt 10 đồng xu qua 4 pha của chu kỳ, server giữ lợi suất (#103, docs/games.md). */
export default function CompassGamePage() {
  return <CompassGame />;
}
