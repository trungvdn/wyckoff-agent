import type { Metadata } from "next";
import { DuelGame } from "@/components/games/duel/DuelGame";

export const metadata: Metadata = { title: "Đấu Trường Nến Mù" };

type Props = { searchParams: Promise<{ phong?: string; giai?: string }> };

/** /tro-choi/dau-truong-nen-mu: đấu 1v1 với bot trên biểu đồ ẩn danh (#103, docs/games.md); `?phong=DUEL-XXXXX` mở phòng
 * thách đấu của bạn bè, `?giai=<mã>` (nút Thách đấu 1v1 ở giải nhóm) gửi lời thách đấu tới thành viên giải. */
export default async function DuelGamePage({ searchParams }: Props) {
  const { phong, giai } = await searchParams;
  return <DuelGame roomCode={phong?.slice(0, 16) || null} leagueCode={giai?.slice(0, 32) || null} />;
}
