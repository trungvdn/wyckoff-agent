// Lễ trao giải (#86 bước 7c, docs/contests.md#lịch-lễ): màu màn LED theo bảng màu admin chọn. Đây là màu của cảnh lễ
// (giống bảng màu nhân vật ở lib/avatar.ts), không đổi theo giao diện sáng, tối, nên ghi mã hex ở đây; hội trường 3D
// (bước 7d) dùng chung bảng này. Thêm bảng màu thì sửa cả `PALETTES` trong wyckoff/ceremonies.py.
import type { CeremonyPalette, CeremonyReaction, MedalKind } from "./types";

export const CEREMONY_COLORS: Record<CeremonyPalette, { from: string; to: string; glow: string; text: string }> = {
  "tim-hong": { from: "#2a1248", to: "#8e2a7a", glow: "#ff8ac6", text: "#fff3fb" },
  "do-vang": { from: "#3a0d0d", to: "#a3261c", glow: "#ffc43d", text: "#fff6df" },
  xanh: { from: "#06203a", to: "#0f5f8a", glow: "#4ee6ff", text: "#eafcff" },
};

// Huy chương (#86, docs/contests.md#huy-chương): cúp cho Hạng 1, bạc, đồng, Vinh danh cho các giải còn lại; màu kim loại
// và dải đeo trong cảnh 3D. Tên hiển thị trùng `MEDAL_NAMES` trong wyckoff/ceremony_show.py.
export const MEDAL_STYLE: Record<MedalKind, { metal: string; ribbon: string; label: string }> = {
  cup: { metal: "#ffc43d", ribbon: "#d32f2f", label: "Cúp vô địch" },
  silver: { metal: "#cfd8dc", ribbon: "#1e63c4", label: "Huy chương bạc" },
  bronze: { metal: "#cd7f45", ribbon: "#2e7d32", label: "Huy chương đồng" },
  honor: { metal: "#b39ddb", ribbon: "#6a1b9a", label: "Huy chương vinh danh" },
};

// Icon cảm xúc ở hội trường: thứ tự trùng `REACTIONS` trong wyckoff/ceremonies.py
export const REACTION_ICONS: { id: CeremonyReaction; icon: string; label: string }[] = [
  { id: "clap", icon: "👏", label: "Vỗ tay" },
  { id: "heart", icon: "❤️", label: "Yêu thích" },
  { id: "party", icon: "🎉", label: "Chúc mừng" },
  { id: "wow", icon: "😮", label: "Bất ngờ" },
  { id: "laugh", icon: "😂", label: "Vui" },
  { id: "fire", icon: "🔥", label: "Bùng nổ" },
];
