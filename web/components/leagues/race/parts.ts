// Ba phần của Paper2Pro Score và nhãn huy hiệu, dùng chung cho các khối Đường đua giải nhóm (#102).
import type { LeaguePart } from "@/lib/types";

/** Tối đa mỗi phần: docs/private-league.md#mamola-score */
export const PARTS: { key: LeaguePart; name: string; max: number; bg: string }[] = [
  { key: "return", name: "Hiệu suất", max: 50, bg: "bg-score-return" },
  { key: "risk", name: "Rủi ro", max: 30, bg: "bg-score-risk" },
  { key: "discipline", name: "Kỷ luật", max: 20, bg: "bg-score-discipline" },
];

export const partName = (key: LeaguePart) => PARTS.find((p) => p.key === key)?.name ?? "";

const BADGE_LABEL: Record<string, string> = {
  composite_man: "Composite Man", steel_shield: "Lá chắn thép", analyst: "Nhà phân tích", on_plan: "Đúng kế hoạch", patient: "Kiên nhẫn",
};
export const badgeText = (badges: string[]) => badges.map((b) => BADGE_LABEL[b] ?? b).join(", ");
