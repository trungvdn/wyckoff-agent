// Ảnh đại diện tròn: ảnh tải lên, ảnh trong bộ có sẵn hoặc chữ viết tắt (lib/profile.ts). Dùng ở thanh trên cùng và trang Tài khoản.
import { cx } from "@/components/ui/Card";
import { initialsOf, presetOf } from "@/lib/profile";
import type { UserProfile } from "@/lib/types";

export function ProfileAvatar({ profile, login, className, presetId }: {
  profile: UserProfile | null | undefined;
  login: string | null;
  /** Kích thước, cỡ chữ, viền: `size-8 text-xs`... */
  className?: string;
  /** Xem trước một ảnh trong bộ có sẵn thay cho ảnh đang lưu */
  presetId?: string;
}) {
  const avatar = profile?.avatar;
  const preset = presetOf(presetId ?? (avatar?.kind === "preset" ? avatar.preset : null));
  const base = "grid flex-none place-items-center overflow-hidden rounded-full font-bold";
  if (!presetId && avatar?.kind === "image" && avatar.url) {
    return (
      // Ảnh của chính tài khoản qua /api (đã thu nhỏ 160px), không qua next/image
      // eslint-disable-next-line @next/next/no-img-element
      <img src={avatar.url} alt="" aria-hidden="true" className={cx(base, "object-cover", className)} />
    );
  }
  if (preset) {
    return (
      <span
        aria-hidden="true"
        className={cx(base, className)}
        style={{ color: preset.color, background: `color-mix(in srgb, ${preset.color} 20%, transparent)` }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-[58%]">
          {preset.paths.map((d) => <path key={d} d={d} />)}
        </svg>
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={cx(base, "bg-avatar-bg text-avatar-fg", className)}>
      {initialsOf(profile?.display_name, login)}
    </span>
  );
}
