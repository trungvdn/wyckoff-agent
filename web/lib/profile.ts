// Hồ sơ hiển thị (trang /tai-khoan): tên hiển thị và ảnh đại diện. Lưu ở server cùng cài đặt cá nhân
// (wyckoff/user_settings.py), thanh trên cùng đọc qua /api/auth/session và nghe PROFILE_CHANGED_EVENT để đổi ngay khi lưu.
import { CREST_ORDER, LEAGUE_CRESTS } from "./crests";
import type { UserProfile } from "./types";

/** Phát trên `window` sau khi lưu tên hoặc ảnh; `detail` là `UserProfile` mới. */
export const PROFILE_CHANGED_EVENT = "wyckoff:profile-changed";

export function announceProfile(profile: UserProfile): void {
  window.dispatchEvent(new CustomEvent<UserProfile>(PROFILE_CHANGED_EVENT, { detail: profile }));
}

/** Tên hiện ở khung Cài đặt: tên hiển thị, chưa đặt thì phần trước @ của email; máy chủ chưa bật đăng nhập là "Máy này". */
export function profileName(profile: UserProfile | null | undefined, login: string | null): string {
  return profile?.display_name || login?.split("@")[0] || "Máy này";
}

/** Chữ viết tắt trên ảnh đại diện. Tên hiển thị: chữ đầu của từ đầu và từ cuối ("Võ Trung" -> "VT");
 *  không có thì hai ký tự đầu của phần trước @ ("trung.vd@..." -> "TR"). */
export function initialsOf(displayName: string | null | undefined, login: string | null): string {
  const words = (displayName ?? "").split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  if (words.length) {
    const first = words[0][0];
    const last = words.length > 1 ? words[words.length - 1][0] : words[0][1] ?? "";
    return (first + last).toUpperCase();
  }
  const letters = (login ?? "").split("@")[0].replace(/[^\p{L}\p{N}]/gu, "");
  return letters.slice(0, 2).toUpperCase() || "?";
}

/** Bộ ảnh đại diện có sẵn: tám huy hiệu khiên của giải nhóm, cùng thứ tự bày ở form tạo giải. */
export const AVATAR_PRESETS = CREST_ORDER.map((i) => LEAGUE_CRESTS[i]);

export function crestPresetOf(id: string | null | undefined) {
  return LEAGUE_CRESTS.find((c) => c.id === id) ?? null;
}

/** Bộ cũ (trước 28/12/2026): không còn cho chọn, chỉ để vẽ ảnh của người đã chọn từ trước. Cùng mã với `AVATAR_PRESETS_OLD`
 *  ở wyckoff/user_settings.py. Màu lấy từ token chủ đề trò chơi, nền là màu đó pha loãng; `paths` vẽ trong khung 24×24. */
const OLD_PRESETS: { id: string; color: string; paths: string[] }[] = [
  { id: "hat-mam", color: "var(--color-game-replay)", paths: ["M12 21v-8", "M12 13c0-4 3-6 7-6 0 4-3 6-7 6Z", "M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5Z"] },
  { id: "bieu-do", color: "var(--color-game-duel)", paths: ["M4 20h16", "M4 16l5-5 4 3 7-8", "M16 6h4v4"] },
  { id: "ngoi-sao", color: "var(--color-game-pulse)", paths: ["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"] },
  { id: "dong-xu", color: "var(--color-game-chest)", paths: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M14.5 9.5c-.5-1-1.4-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.2 0-2.1-.6-2.6-1.6", "M12 6.5v1.5M12 16v1.5"] },
  { id: "ten-lua", color: "var(--color-game-signal)", paths: ["M5 19c1-3 2.5-4.5 4-5", "M14.5 4.5c3-1 5-.5 5-.5s.5 2-.5 5c-1 3-4 6-7 7.5l-3-3C10.5 10.5 11.5 5.5 14.5 4.5Z", "M15 9h.01"] },
  { id: "la-chan", color: "var(--color-game-order)", paths: ["M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6Z", "m9 12 2 2 4-4"] },
  { id: "la-ban", color: "var(--color-game-governor)", paths: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "m15.5 8.5-2 5-5 2 2-5Z"] },
  { id: "vuong-mien", color: "var(--color-game-cycle)", paths: ["M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5Z", "M5 19h14"] },
];

export function oldPresetOf(id: string | null | undefined) {
  return OLD_PRESETS.find((p) => p.id === id) ?? null;
}

/** Thu nhỏ ảnh người dùng chọn về 160×160 (cắt giữa) và mã hóa JPEG, trả base64 không có tiền tố data:.
 *  Ảnh gốc không rời máy; server chỉ nhận bản đã thu nhỏ (tối đa 96 KB). */
export async function shrinkImage(file: File, size = 160): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Chọn ảnh PNG, JPEG hoặc WebP.");
  if (file.size > 15 * 1024 * 1024) throw new Error("Ảnh quá lớn, chọn ảnh dưới 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("Không đọc được ảnh này."); });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không xử lý được ảnh.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) throw new Error("Không nén được ảnh.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
