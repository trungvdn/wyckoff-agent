import { ArrowLeftRight, BookOpen, ChartCandlestick, Landmark, type LucideIcon } from "lucide-react";

/** Icon đại diện từng chương theo khóa (thẻ chương ở trang khóa học, slide bìa); chương chưa khai báo dùng BookOpen. */
const CHAPTER_ICONS: Record<string, Record<number, LucideIcon>> = {
  "nhap-mon": { 1: Landmark, 2: ArrowLeftRight, 3: ChartCandlestick },
};

export function chapterIcon(courseId: string, chapter: number): LucideIcon {
  return CHAPTER_ICONS[courseId]?.[chapter] ?? BookOpen;
}
