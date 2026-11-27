// Avatar 2D của nhân vật (#86): mặt, tóc, áo theo màu nhân vật đã lưu; chưa tạo thì nhân vật mặc định theo biệt danh.
// Màu là nội dung của nhân vật (lib/avatar.ts, không đổi theo giao diện sáng, tối), viền dùng token.
import { cx } from "@/components/ui/Card";
import { AVATAR_PALETTE, defaultAvatar } from "@/lib/avatar";
import type { Avatar } from "@/lib/avatar";

type Colors = Pick<Avatar, "skin" | "hair" | "cloth">;

export function AvatarBadge({ avatar, seed, size = 32, className }: { avatar: Colors | null | undefined; seed: string; size?: number; className?: string }) {
  const a = avatar ?? defaultAvatar(seed);
  const skin = AVATAR_PALETTE.skin[a.skin] ?? AVATAR_PALETTE.skin[0];
  const hair = AVATAR_PALETTE.hair[a.hair] ?? AVATAR_PALETTE.hair[0];
  const cloth = AVATAR_PALETTE.cloth[a.cloth] ?? AVATAR_PALETTE.cloth[0];
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true"
      className={cx("shrink-0 rounded-full border border-line-strong bg-sunken", className)}>
      <path d="M4 32c0-7 5.4-11 12-11s12 4 12 11z" fill={cloth} />
      <circle cx="16" cy="14" r="7" fill={skin} />
      <path d="M8.6 13.5C8.6 8.6 12 6 16 6s7.4 2.6 7.4 7.5c-1.6-2.2-4.2-3.4-7.4-3.4s-5.8 1.2-7.4 3.4z" fill={hair} />
    </svg>
  );
}
