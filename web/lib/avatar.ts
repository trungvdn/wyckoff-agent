// Nhân vật ở lễ trao giải (#86 bước 7b, docs/contests.md#nhân-vật): lựa chọn, nhãn, bảng màu.
// Server chỉ lưu chỉ số màu và tên kiểu (`AVATAR_COLORS`, `AVATAR_KINDS` trong wyckoff/contests.py): thêm lựa chọn thì
// sửa cả hai nơi. Màu nhân vật là nội dung của cảnh 3D (không đổi theo giao diện sáng, tối) nên ghi mã hex ở đây.

export type AvatarStyle = "short" | "bun" | "long" | "pony" | "spiky";
export type AvatarOutfit = "ao" | "vest" | "aodai" | "hoodie";
export type AvatarAcc = "none" | "glasses" | "bow" | "hat" | "crown";

export interface Avatar {
  skin: number;
  hair: number;
  cloth: number;
  style: AvatarStyle;
  outfit: AvatarOutfit;
  acc: AvatarAcc;
  /** Huy chương đeo trên nhân vật: mã giải mình nhận giải (server kiểm tra); `medal_kind` server trả kèm */
  medal?: string | null;
  medal_kind?: "cup" | "silver" | "bronze" | "honor";
}

/** Huy chương mình có: mỗi giải mình nhận giải một chiếc */
export interface AvatarMedal { code: string; contest: string; kind: "cup" | "silver" | "bronze" | "honor"; name: string }

export const AVATAR_PALETTE = {
  skin: ["#ffe0c4", "#f3c49c", "#d9a074", "#a86b45"],
  hair: ["#2a1a12", "#5b3420", "#8a5a2b", "#e0b04a", "#3a2a5a", "#d35d2a"],
  cloth: ["#ffca28", "#ef5350", "#ec407a", "#ab47bc", "#42a5f5", "#26c6da", "#66bb6a", "#37474f"],
} as const;

/** Màu bục khi nhân vật mặc Áo Dài Trao Giải (gấm đỏ, components/avatar/aoDai.ts) */
export const GOWN_ACCENT = "#ef5350";

export const SKIN_LABELS = ["Sáng", "Vừa", "Ngăm", "Nâu"];
export const HAIR_LABELS = ["Đen", "Nâu đậm", "Nâu", "Vàng", "Tím than", "Cam"];
export const CLOTH_LABELS = ["Vàng", "Đỏ", "Hồng", "Tím", "Xanh dương", "Xanh ngọc", "Xanh lá", "Xám"];

export const STYLES: [AvatarStyle, string][] = [["short", "Ngắn"], ["bun", "Búi"], ["long", "Dài"], ["pony", "Đuôi ngựa"], ["spiky", "Dựng"]];
export const OUTFITS: [AvatarOutfit, string][] = [["ao", "Áo thun"], ["vest", "Vest"], ["aodai", "Áo dài"], ["hoodie", "Hoodie"]];
export const ACCS: [AvatarAcc, string][] = [["none", "Không"], ["glasses", "Kính"], ["bow", "Nơ"], ["hat", "Mũ phớt"], ["crown", "Vương miện nhỏ"]];

/** Số giả ngẫu nhiên ổn định theo chuỗi (FNV-1a), để nhân vật mặc định của một người không đổi giữa các lần xem. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Nhân vật mặc định khi người dùng chưa tạo: chọn theo `seed` (biệt danh hoặc mã người dùng), không phụ kiện. */
export function defaultAvatar(seed: string): Avatar {
  const h = hash(seed || "wyckoff");
  const pick = <T,>(arr: readonly T[], shift: number) => arr[(h >>> shift) % arr.length];
  return {
    skin: (h >>> 0) % AVATAR_PALETTE.skin.length,
    hair: (h >>> 3) % AVATAR_PALETTE.hair.length,
    cloth: (h >>> 7) % AVATAR_PALETTE.cloth.length,
    style: pick(STYLES, 11)[0],
    outfit: pick(OUTFITS, 15)[0],
    acc: "none",
  };
}

export function randomAvatar(): Avatar {
  const r = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];
  return {
    skin: Math.floor(Math.random() * AVATAR_PALETTE.skin.length),
    hair: Math.floor(Math.random() * AVATAR_PALETTE.hair.length),
    cloth: Math.floor(Math.random() * AVATAR_PALETTE.cloth.length),
    style: r(STYLES)[0],
    outfit: r(OUTFITS)[0],
    acc: r(ACCS)[0],
  };
}

export function sameAvatar(a: Avatar, b: Avatar): boolean {
  return a.skin === b.skin && a.hair === b.hair && a.cloth === b.cloth && a.style === b.style && a.outfit === b.outfit && a.acc === b.acc
    && (a.medal ?? null) === (b.medal ?? null);
}

/** Thân gửi lên server khi lưu: bỏ `medal_kind` (server tự tính), không đeo thì không gửi `medal` */
export function avatarBody(a: Avatar): Avatar {
  const { medal_kind: _kind, medal, ...rest } = a;
  void _kind;
  return medal ? { ...rest, medal } : rest;
}
