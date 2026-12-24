// Tranh của một món quà. Chỉ trang trí: tên món luôn viết bằng chữ bên cạnh. `useId` để hình cắt của tranh không trùng `id` khi cùng món
// có ở tab Đổi quà, hộp đổi và Túi đồ.
import { useId } from "react";
import { cx } from "@/components/ui/Card";
import { giftArt } from "./gifts";

export function GiftArt({ id, className }: { id: string; className?: string }) {
  return <div aria-hidden className={cx("game-art overflow-hidden", className)} dangerouslySetInnerHTML={{ __html: giftArt(id, useId()) }} />;
}
