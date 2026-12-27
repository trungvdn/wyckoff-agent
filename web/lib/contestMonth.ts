// Trang Giải tháng (#86, docs/contests.md#đường-đua): đọc `ContestRace` tại một phiên đang xem. Hạng, ROI, số bậc của mình
// do server tính; ở đây chỉ lọc theo phiên và lấy hiệu hai ROI đã có. Không có số nào của người khác sau phiên công khai.
import type { ContestRace, RaceMine } from "./types";

type Runner = ContestRace["runners"][number];
/** Phần của một dòng bảng mà các hàm chọn người, màu dùng: giải tháng và giải nhóm (lib/leagueRace.ts) */
export interface RowRef { i: number; r: { you: boolean } }
export interface MonthRow {
  /** Vị trí trong `race.runners` */
  i: number;
  r: Runner;
  p: Runner["points"][number];
  /** Số bậc tăng (dương), giảm so với phiên xếp trước; null là chưa có hạng phiên trước */
  moved: number | null;
  /** ROI các phiên tới phiên đang xem, để vẽ Xu hướng */
  trend: number[];
}

/** Phiên công khai đã xếp hạng gần nhất, không sau `s`; 0 khi chưa có */
export function publicSession(race: ContestRace, s: number): number {
  return race.frames.reduce((best, f) => (f.s <= s && f.s > best ? f.s : best), 0);
}

/** Bảng ở phiên công khai `s`, xếp theo hạng */
export function rowsAt(race: ContestRace, s: number): MonthRow[] {
  const prev = publicSession(race, s - 1);
  return race.runners.flatMap((r, i) => {
    const past = r.points.filter((q) => q.s <= s);
    const p = past[past.length - 1];
    if (!p || p.s !== s) return [];
    const before = past[past.length - 2];
    return [{ i, r, p, moved: before && before.s === prev ? before.rank - p.rank : null, trend: past.map((q) => q.roi_pct) }];
  }).sort((a, b) => a.p.rank - b.p.rank);
}

/** Số của mình ở phiên `s` hoặc phiên xếp gần nhất trước đó; null khi lúc ấy chưa có hạng */
export function mineAt(race: ContestRace, s: number): RaceMine | null {
  return race.mine.reduce<RaceMine | null>((out, m) => (m.s <= s ? m : out), null);
}

/** Đối thủ mặc định: người ngay trên mình; mình dẫn đầu, hoặc chưa tham gia, thì hạng 2 */
export function defaultRival(rows: RowRef[]): number | null {
  const me = rows.findIndex((x) => x.r.you);
  return (me > 0 ? rows[me - 1] : rows[1])?.i ?? null;
}

/** Số đường có màu và tên ở chế độ Cả nhóm; người còn lại vẽ mờ */
export const LANES = 8;
/** Số màu đường, không kể màu của mình (`--color-lane-1`… trong app/contest.css) */
const HUES = 7;

/** Những người có tên trên biểu đồ Cả nhóm: các hạng đầu của bảng `rows`, luôn có mình */
export function lanesOf(rows: RowRef[], max = LANES): number[] {
  const top = rows.slice(0, max);
  const me = rows.find((x) => x.r.you);
  return (me && !top.includes(me) ? [...top.slice(0, max - 1), me] : top).map((x) => x.i);
}

/** Màu đường (1–7) của từng người theo thứ tự trong bảng `rows`; mình không có số vì luôn màu `pos` */
export function huesOf(rows: RowRef[]): Map<number, number> {
  return new Map(rows.filter((x) => !x.r.you).map((x, k) => [x.i, (k % HUES) + 1]));
}

/** Đối đầu: đổi người ở một bên; chọn đúng người đang ở bên kia thì hai người đổi chỗ */
export function pairWith([left, right]: [number, number], side: 0 | 1, i: number): [number, number] {
  if (side === 0) return i === right ? [right, left] : [i, right];
  return i === left ? [right, left] : [left, i];
}

/** Khoảng cách tới Top 3; đang trong Top 3 thì khoảng cách hơn hạng 4. `gap` null khi không có người ở hạng đó */
export function topGap(rows: MonthRow[]): { inside: boolean; gap: number | null } | null {
  const me = rows.find((x) => x.r.you);
  if (!me) return null;
  const inside = me.p.rank <= 3;
  const other = rows.find((x) => x.p.rank === (inside ? 4 : 3));
  return { inside, gap: other ? Math.abs(other.p.roi_pct - me.p.roi_pct) : null };
}

export type CrestTone = "gold" | "silver" | "bronze" | "you" | "violet" | "blue" | "coral" | "olive";
const PODIUM: CrestTone[] = ["gold", "silver", "bronze"];
const FIELD: CrestTone[] = ["violet", "blue", "coral", "olive"];

/** Huy hiệu của một người: hình và màu suy từ biệt danh nên không đổi giữa các phiên; ba hạng đầu của bảng mới nhất mang
 *  màu huy chương, của mình luôn là chim xanh (`emblem` 3) */
export function crestOf(nickname: string, you: boolean, rank?: number | null): { emblem: number; tone: CrestTone } {
  if (you) return { emblem: 3, tone: "you" };
  let h = 2166136261;
  for (const ch of nickname) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
  const emblem = [0, 1, 2, 4, 5, 6, 7][h % 7];
  return { emblem, tone: (rank != null && PODIUM[rank - 1]) || FIELD[(h >>> 8) % 4] };
}
