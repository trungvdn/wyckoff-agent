// Trang một giải nhóm (#102, docs/private-league.md#đường-đua): đọc `LeagueRace` tại một phiên đang xem. Điểm, hạng, ROI do
// server tính; ở đây chỉ lọc theo phiên và lấy hiệu hai số đã có.
import type { CrestTone } from "./contestMonth";
import type { LeagueRace } from "./types";

type Runner = LeagueRace["runners"][number];
export interface LeagueRow { /** Vị trí trong `race.runners` */ i: number; r: Runner; p: Runner["points"][number] }
export interface CrestLook { emblem: number; tone: CrestTone }
export type CrestFor = (nickname: string, you: boolean) => CrestLook;

/** Bảng ở phiên đã xếp hạng gần nhất, không sau `s`, theo thứ tự hạng */
export function leagueRowsAt(race: LeagueRace, s: number): LeagueRow[] {
  const at = race.frames.reduce((best, f) => (f.s <= s && f.s > best ? f.s : best), 0);
  return race.runners.flatMap((r, i) => {
    const p = r.points.find((q) => q.s === at);
    return p ? [{ i, r, p }] : [];
  }).sort((a, b) => a.p.rank - b.p.rank);
}

const round = (x: number, k: number) => Math.round(x * k) / k;

/** Chênh lệch trái trừ phải theo thể thức: điểm một số lẻ, ROI hai số lẻ (hiệu của hai số đã làm tròn như đang hiển thị) */
export function duelGap(format: LeagueRace["format"], a: LeagueRow, b: LeagueRow): number {
  const k = format === "score" ? 10 : 100;
  const v = (x: LeagueRow) => round((format === "score" ? x.p.score : x.p.roi_pct) ?? 0, k);
  return round(v(a) - v(b), k);
}
