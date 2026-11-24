// Lễ trao giải (#86 bước 7c, docs/contests.md#lịch-lễ): màu màn LED theo bảng màu admin chọn. Đây là màu của cảnh lễ
// (giống bảng màu nhân vật ở lib/avatar.ts), không đổi theo giao diện sáng, tối, nên ghi mã hex ở đây; hội trường 3D
// (bước 7d) dùng chung bảng này. Thêm bảng màu thì sửa cả `PALETTES` trong wyckoff/ceremonies.py.
import type { CeremonyPalette } from "./types";

export const CEREMONY_COLORS: Record<CeremonyPalette, { from: string; to: string; glow: string; text: string }> = {
  "tim-hong": { from: "#2a1248", to: "#8e2a7a", glow: "#ff8ac6", text: "#fff3fb" },
  "do-vang": { from: "#3a0d0d", to: "#a3261c", glow: "#ffc43d", text: "#fff6df" },
  xanh: { from: "#06203a", to: "#0f5f8a", glow: "#4ee6ff", text: "#eafcff" },
};
