// Trang Trò chơi (#103), Server Component: tiêu đề và mô tả tĩnh của Sảnh Gieo Hạt vẽ ở server, phần có state và
// animation là `arcade/ArcadeLobby.tsx` (client). Trang này còn dựng danh sách giải nhóm và giải công khai (`ContestTab`,
// giải đấu #86, #102 ở /giai-dau) cho tab Thi đấu (docs/games.md).
import { ArcadeLobby } from "./arcade/ArcadeLobby";
import type { LobbyTab } from "./arcade/tabs";
import { ContestTab } from "./ContestTab";

export function GamesHub({ tab }: { tab: LobbyTab }) {
  return (
    <div className="flex flex-col gap-5">
      <header className="relative flex flex-col gap-1">
        <p className="m-0 inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-pos uppercase">
          <span className="size-1.5 rounded-full bg-pos shadow-[0_0_8px_var(--color-pos)]" aria-hidden />Paper2Pro Arcade
        </p>
        <h1 className="m-0 text-[26px] leading-tight font-black text-fg sm:text-[30px]">Sảnh Gieo Hạt</h1>
        <p className="m-0 max-w-[720px] text-sm text-fg-2">
          Luyện đọc thị trường bằng trò chơi ngắn, gom Hạt Mầm để thăng hạng; vượt Thử thách Thực chiến để nhận Giọt Sương đổi vật phẩm trong trò chơi.
          Không dùng tiền thật, không khuyến nghị mua bán.
        </p>
      </header>
      <ArcadeLobby initialTab={tab} contest={<ContestTab />} />
    </div>
  );
}
