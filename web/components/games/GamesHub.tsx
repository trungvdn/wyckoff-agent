// Trang Trò chơi (#103), Server Component: dựng danh sách giải nhóm và giải công khai (`ContestTab`, giải đấu #86, #102 ở /giai-dau) cho tab Thi đấu.
// Mọi phần còn lại của Sảnh Gieo Hạt là `arcade/ArcadeLobby.tsx` (client) (docs/games.md#sảnh-gieo-hạt).
import { ArcadeLobby } from "./arcade/ArcadeLobby";
import type { LobbyTab } from "./arcade/tabs";
import { ContestTab } from "./ContestTab";

export function GamesHub({ tab }: { tab: LobbyTab }) {
  return <ArcadeLobby initialTab={tab} contest={<ContestTab />} />;
}
