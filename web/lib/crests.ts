// Tám huy hiệu hình khiên người dùng tự chọn: huy hiệu giải nhóm (LeagueForm) và ảnh đại diện (lib/profile.ts).
import type { CrestTone } from "./contestMonth";

/** Huy hiệu nhóm chủ giải chọn lúc tạo: vị trí là số `crest` server lưu (0 – 7), không đổi thứ tự.
 *  `id` là mã ảnh đại diện, cùng `AVATAR_PRESETS` ở wyckoff/user_settings.py. */
export const LEAGUE_CRESTS: { id: string; name: string; emblem: number; tone: CrestTone }[] = [
  { id: "dai-bang", name: "Đại bàng", emblem: 0, tone: "gold" }, { id: "soi", name: "Sói", emblem: 1, tone: "silver" }, { id: "bo-tot", name: "Bò tót", emblem: 2, tone: "bronze" }, { id: "chim-ung", name: "Chim ưng", emblem: 3, tone: "you" },
  { id: "cao", name: "Cáo", emblem: 4, tone: "violet" }, { id: "cu", name: "Cú", emblem: 5, tone: "blue" }, { id: "ca-heo", name: "Cá heo", emblem: 6, tone: "coral" }, { id: "cuu", name: "Cừu", emblem: 7, tone: "olive" },
];
/** Thứ tự bày ở form; huy hiệu đầu là mặc định */
export const CREST_ORDER = [3, 0, 1, 2, 4, 5, 6, 7];
