// Ba phần của Paper2Pro Score, nhãn huy hiệu và hình khiên của thành viên, dùng chung cho các khối Đường đua giải nhóm (#102).
import { crestOf } from "@/lib/contestMonth";
import { leagueRowsAt, type CrestFor } from "@/lib/leagueRace";
import type { LeaguePart, LeagueRace } from "@/lib/types";

/** Tối đa mỗi phần: docs/private-league.md#mamola-score */
export const PARTS: { key: LeaguePart; name: string; max: number; bg: string; fg: string; hint: string }[] = [
  { key: "return", name: "Hiệu suất", max: 50, bg: "bg-score-return", fg: "text-score-return", hint: "ROI so với VN-Index" },
  { key: "risk", name: "Rủi ro", max: 30, bg: "bg-score-risk", fg: "text-score-risk", hint: "Mức sụt giảm tối đa" },
  { key: "discipline", name: "Kỷ luật", max: 20, bg: "bg-score-discipline", fg: "text-score-discipline", hint: "Tuân thủ quy tắc bán" },
];

const BADGE_LABEL: Record<string, string> = {
  composite_man: "Composite Man", steel_shield: "Lá chắn thép", analyst: "Nhà phân tích", on_plan: "Đúng kế hoạch", patient: "Kiên nhẫn",
};
export const badgeText = (badges: string[]) => badges.map((b) => BADGE_LABEL[b] ?? b).join(", ");

/** Huy hiệu theo biệt danh; ba hạng đầu của bảng mới nhất mang màu huy chương nên không đổi khi xem lại */
export function crestsOf(race: LeagueRace | null): CrestFor {
  const ranks = new Map(race ? leagueRowsAt(race, race.last).map((x) => [x.r.nickname, x.p.rank]) : []);
  return (nickname, you) => crestOf(nickname, you, ranks.get(nickname));
}
