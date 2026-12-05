import type { Metadata } from "next";
import { GamesHub } from "@/components/games/GamesHub";

export const metadata: Metadata = { title: "Trò chơi" };

/** /tro-choi: 5 trò chơi chứng khoán của Mamola (#103, docs/games.md). */
export default function GamesPage() {
  return <GamesHub />;
}
