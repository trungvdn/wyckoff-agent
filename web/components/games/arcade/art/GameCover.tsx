// Tranh minh họa của một trò (hoặc Rương Quà) ở Sảnh Gieo Hạt. Chỉ trang trí: tên trò luôn viết bằng chữ bên cạnh.
import { cx } from "@/components/ui/Card";
import type { GameId } from "@/lib/games/arcade";
import { CHEST_ART, cover } from "./covers";

export function GameCover({ id, className }: { id: GameId | "chest"; className?: string }) {
  return <div aria-hidden className={cx("game-art overflow-hidden", className)} dangerouslySetInnerHTML={{ __html: id === "chest" ? CHEST_ART : cover(id) }} />;
}
