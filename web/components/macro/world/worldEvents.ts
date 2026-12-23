// Cách viết một dòng lịch Thế giới trên dải lịch của Tổng quan và đầu trang. Số của lần công bố là `metrics` (mỗi chỉ số
// một số, đơn vị, kỳ trước riêng; wyckoff/macro_world.py `release_metrics`): không lấy số kỳ sau. Tab Lịch ở story/Agenda.tsx.
import { worldValue } from "@/lib/macroWorld";
import type { MacroCalendarEntry, MacroReleaseMetric } from "@/lib/types";

export const dayOf = (e: MacroCalendarEntry) => e.local_date ?? e.date;

/** "Hôm nay", "Ngày mai", "còn 5 ngày" theo `days` (ngày Việt Nam) của server. */
export function daysLeft(e: MacroCalendarEntry): string | null {
  if (e.days == null) return null;
  return e.days === 0 ? "Hôm nay" : e.days === 1 ? "Ngày mai" : `còn ${e.days} ngày`;
}

/** Số chính của một dòng lịch: chỉ số đầu có số của `metrics`; sự kiện không có số (FOMC) thì null. */
const headline = (e: MacroCalendarEntry): MacroReleaseMetric | null => e.metrics?.find((m) => m.value != null) ?? e.metrics?.[0] ?? null;
const text = (m: MacroReleaseMetric | null, v: number | null | undefined) => (!m || v == null ? null : worldValue(v, m.unit, m.key));

/** Số của đúng kỳ; họp FOMC, kỳ chưa có số thì null. */
export const actualValue = (e: MacroCalendarEntry): string | null => (e.item === "fomc" || !e.status ? null : text(headline(e), headline(e)?.value));
export const previousValue = (e: MacroCalendarEntry): string | null => text(headline(e), headline(e)?.prev?.value);

export function eventStatus(e: MacroCalendarEntry): "Đã họp" | "Đã công bố" | "Chưa có số" | null {
  if (e.item === "fomc") return e.status === "held" ? "Đã họp" : null;
  if (!e.status) return null;
  return headline(e)?.value != null || e.status === "released" ? "Đã công bố" : "Chưa có số";
}
