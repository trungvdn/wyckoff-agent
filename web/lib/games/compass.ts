// La Bàn Dòng Tiền (#103, wyckoff/compass_game.py): kiểu dữ liệu của API, sáu nhóm trên mặt la bàn, bốn pha và cách đặt xu.
// Server bốc tin nóng, giữ lợi suất và chấm điểm; giao diện chỉ gửi chỗ đặt xu và hiển thị (docs/games.md#la-bàn-dòng-tiền).
import type { DewNote } from "./arcade";

export type GroupId = "fin_sec" | "real_estate" | "materials" | "retail" | "defensive" | "cash_gold";
export type Coins = Record<GroupId, number>;
export type CompassTitle = "master" | "leader" | "follower" | "missed";

/** Theo số trên mặt la bàn (phím 1 tới 6), thuận chiều kim đồng hồ từ góc trên bên phải. `color`: thanh xu ở màn tổng kết. */
export const GROUPS: { id: GroupId; name: string; full: string; color: string }[] = [
  { id: "fin_sec", name: "Chứng khoán", full: "Chứng khoán và ngân hàng", color: "var(--color-art-blue-59)" },
  { id: "real_estate", name: "Nhà đất", full: "Bất động sản và xây dựng", color: "var(--color-art-clay-63b)" },
  { id: "materials", name: "Vật liệu", full: "Thép, vật liệu và hóa chất", color: "var(--color-art-grey-58b)" },
  { id: "retail", name: "Bán lẻ", full: "Bán lẻ và tiêu dùng", color: "var(--color-art-jade-43)" },
  { id: "defensive", name: "Điện nước", full: "Điện, nước và hàng thiết yếu", color: "var(--color-art-blue-74)" },
  { id: "cash_gold", name: "Tiền và vàng", full: "Tiền mặt và vàng", color: "var(--color-art-gold-62)" },
];
export const groupName = (id: GroupId) => GROUPS.find((g) => g.id === id)?.name ?? id;
export const PHASES = ["Phục hồi", "Tăng trưởng", "Tạo đỉnh", "Suy thoái"];
export const COINS = 10;
/** Tối đa mỗi nhóm */
export const CAP = 5;
export const NO_COINS: Coins = { fin_sec: 0, real_estate: 0, materials: 0, retail: 0, defensive: 0, cash_gold: 0 };

/** Thẻ tin của một pha; trước khi chốt không có lợi suất, nhóm dẫn dắt hay bài học. */
export type CompassNews = {
  round: number; phase: string; name: string; usual: GroupId[];
  hot: { title: string; body: string }; signs: { title: string; body: string }[];
};
export type CompassRound = CompassNews & {
  coins: Coins; returns: Record<GroupId, number>; top: GroupId[]; bottom: GroupId[]; deep: GroupId[];
  fund_pct: number; index_pct: number; alpha: number; hit: number; keep: number; score: number; lesson: string;
};
export type CompassFinished = {
  score: number; title_id: CompassTitle; title: string; body: string; seeds: number; rewarded: boolean;
  fund_pct: number; index_pct: number; max_dd_pct: number; /** Pha mất điểm nhiều nhất, 1 tới 4 */ weakest: number;
};
export type CompassRun = {
  id: string; /** Số pha đã chốt */ round: number; rounds: number; coins_total: number; cap: number; coins: Coins;
  history: CompassRound[]; news: CompassNews | null; finished: CompassFinished | null;
};
export type CompassPlaced = CompassRun & { dew: number; dew_note: DewNote | null; bonus: number };
export type CompassHome = {
  rewards_left: number; daily_rewards: number; best: number | null; active: CompassRun | null;
  titles: { id: CompassTitle; label: string; score: number; dew: number }[];
};

export const freeCoins = (c: Coins) => COINS - GROUPS.reduce((n, g) => n + c[g.id], 0);
/** Đặt thêm (+1) hoặc lấy lại (−1) một xu; quá giới hạn thì trả nguyên. */
export function putCoin(c: Coins, id: GroupId, step: 1 | -1): Coins {
  if (step > 0 ? freeCoins(c) <= 0 || c[id] >= CAP : c[id] <= 0) return c;
  return { ...c, [id]: c[id] + step };
}
/** Phím số trên hàng phím hoặc bàn phím số -> nhóm; `e.code` không đổi khi giữ Shift hay bật bộ gõ tiếng Việt. */
export function groupOfKey(code: string): GroupId | null {
  const m = /^(?:Digit|Numpad)([1-6])$/.exec(code);
  return m ? GROUPS[Number(m[1]) - 1].id : null;
}
/** "Chứng khoán 5, Bán lẻ 3" */
export const placedText = (c: Coins) => GROUPS.filter((g) => c[g.id]).map((g) => `${g.name} ${c[g.id]}`).join(", ");
/** Hai nhóm: "Bán lẻ và Nhà đất"; có Tiền và vàng thì "Vật liệu cùng Tiền và vàng" cho khỏi hai chữ "và" liền nhau. */
export const joinNames = (ids: GroupId[]) => ids.map(groupName).join(ids.includes("cash_gold") ? " cùng " : " và ");

/** Triền ruộng của dải bốn pha: [x, y] theo tỷ lệ khung, cong bằng bezier có hai điểm điều khiển ở giữa đoạn. */
const HILL: [number, number][] = [[0, 0.72], [0.125, 0.68], [0.375, 0.56], [0.625, 0.46], [0.875, 0.65], [1, 0.72]];
export const FAR_HILL: [number, number][] = [[0, 0.5], [0.16, 0.6], [0.3, 0.36], [0.5, 0.42], [0.72, 0.2], [0.9, 0.5], [1, 0.46]];
/** Đường cong qua các điểm, phóng theo khung w × h */
export const hillPath = (w: number, h: number, pts = HILL) => pts.slice(1).reduce((d, [x, y], k) => {
  const [a, b] = pts[k], m = ((a + x) / 2) * w;
  return `${d}C${m} ${b * h} ${m} ${y * h} ${x * w} ${y * h}`;
}, `M${pts[0][0] * w} ${pts[0][1] * h}`);
/** Độ cao mặt ruộng (tỷ lệ khung) ở hoành độ t (0 tới 1): tìm tham số của đoạn bezier bằng chia đôi. */
export function groundAt(t: number): number {
  const x = Math.min(1, Math.max(0, t)), k = Math.max(0, HILL.findIndex((p, i) => i > 0 && p[0] >= x) - 1);
  const [a, b] = HILL[k], [c, d] = HILL[k + 1];
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const s = (lo + hi) / 2, q = 1 - s;
    if (a * q ** 3 + 1.5 * (a + c) * s * q + c * s ** 3 < x) lo = s; else hi = s;
  }
  const s = (lo + hi) / 2, q = 1 - s;
  return b * (q ** 3 + 3 * s * q ** 2) + d * (3 * s ** 2 * q + s ** 3);
}
/** Chỗ đứng của người chơi ở pha thứ i (0 tới 3) */
export const spotOf = (i: number) => 0.125 + 0.25 * i;
