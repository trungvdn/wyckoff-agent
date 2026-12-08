import type { Metadata } from "next";
import { GamesHub } from "@/components/games/GamesHub";
import { lobbyTabOf } from "@/components/games/arcade/tabs";

export const metadata: Metadata = { title: "Trò chơi" };

/** /tro-choi: Sảnh Gieo Hạt, 5 trò chơi chứng khoán của Paper2Pro (#103, docs/games.md); `?muc=` chọn tab. */
export default async function GamesPage({ searchParams }: { searchParams: Promise<{ muc?: string | string[] }> }) {
  const { muc } = await searchParams;
  return <GamesHub tab={lobbyTabOf(muc)} />;
}
