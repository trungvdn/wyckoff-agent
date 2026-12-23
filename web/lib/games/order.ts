// Thử Thách Bản Lĩnh Vào Lệnh (#103, wyckoff/order_drill.py, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh), luật cầu thang giá:
// kiểu dữ liệu server trả về và phần xem trước lệnh. Server giữ diễn biến, khớp từng nhịp, chấm và ghi thưởng.
// `u` là số bậc giá tính theo phía người chơi (nhỏ thì có lợi), `a` là bậc đầu tiên có hàng đối ứng.

import type { DewNote } from "./arcade";

export type OrderSide = "buy" | "sell";
export type Mission = { id: "dong" | "vang" | "gap"; name: string; side: OrderSide; base_vnd: number; tick_vnd: number; beats: number; forced: boolean };
/** Nhịp đang chơi: hàng từng bậc kể từ `a`, số người hai phía (`mine` là phía người chơi). */
export type OrderBeat = { mission: Mission; beat: number; rem: number; a: number; levels: number[]; mine: number; them: number };
export type Bell = { qty: number; price_vnd: number };
export type BeatReview = { you: string; system: string; same: boolean; system_note: string; you_note: string };
export type SessionReview = {
  mission: Mission; ok: boolean; good: boolean; points: number; avg_vnd: number; system_avg_vnd: number; par: number;
  fills: [number, number][]; system_fills: [number, number][]; beats: BeatReview[]; bell: Bell | null;
};
export type OrderRun = {
  id: string; session: number; sessions: number; crates: number; beat: OrderBeat | null; reviews: SessionReview[];
  finished: null | { passed: number; score: number; seeds: number; habit: string };
};
/** Kết quả một nhịp: khớp ngay `now` thùng qua `climbed` bậc, `wait` thùng khớp khi đứng chờ, giá đi `move` bậc (+ là lên). */
export type PlaceResult = { now: number; climbed: number; wait: number; rem: number; move: number; a: number; bell: Bell | null };
export type OrderPlaced = OrderRun & {
  result: PlaceResult; dew: number; dew_note: DewNote | null; bonus?: number; capped?: boolean; daily_plays?: number;
};
export type OrderHome = { active: OrderRun | null; missions: Mission[]; crates: number; seeds_pass: number; seeds_fail: number };

/** Bậc được đặt so với bậc đầu tiên có hàng, khớp `STEP_MIN`, `STEP_MAX` ở server. */
export const STEP_MIN = -4;
export const STEP_MAX = 3;

export const signOf = (m: Mission) => (m.side === "buy" ? 1 : -1);
/** Giá nghìn đồng của bậc `u`. */
export const priceK = (m: Mission, u: number) => (m.base_vnd + signOf(m) * u * m.tick_vnd) / 1000;

/** Số thùng khớp ngay ở từng bậc nếu đặt tới bậc `u`, và phần còn lại đứng chờ. */
export function previewOf(b: OrderBeat, u: number): { take: number[]; now: number; rest: number } {
  const take: number[] = [];
  let rest = b.rem;
  for (let k = b.a; k <= u && rest > 0; k++) {
    const n = Math.min(rest, b.levels[k - b.a] ?? 0);
    take.push(n);
    rest -= n;
  }
  return { take, now: b.rem - rest, rest };
}

/** Bậc nào khớp với phím mũi tên: phải là giá cao hơn, trái là giá thấp hơn, trong phạm vi được đặt. */
export function moveStep(m: Mission, step: number, dir: 1 | -1): number {
  return Math.max(STEP_MIN, Math.min(STEP_MAX, step + dir * signOf(m)));
}

export const goalOf = (m: Mission) => (m.side === "buy" ? "mua đủ 8 thùng" : m.forced ? "bán hết 8 thùng trả nợ" : "bán hết 8 thùng");
export const GOAL_TEXT: Record<Mission["id"], string> = {
  dong: "Mua đủ 8 thùng. Người đông, bậc nào cũng có hàng.",
  vang: "Bán hết 8 thùng. Vắng khách, mỗi bậc chỉ 1 tới 2 người.",
  gap: "Bán hết 8 thùng trả nợ. Chuông reo mà còn hàng thì bị bán giải chấp giá rất xấu.",
};

/** Tin hiện giữa sân sau khi giá di chuyển: [ai tới, giá đi thế nào]. */
export function moveText(m: Mission, r: PlaceResult): [string | null, string] {
  const come = r.wait ? `${r.wait} thùng ${m.side === "buy" ? "tới tận nơi" : "có khách tới mua"}` : r.rem ? "Không ai tới" : null;
  return [come, r.move > 0 ? `Giá lên ${r.move} bậc` : r.move < 0 ? `Giá xuống ${-r.move} bậc` : "Giá đứng yên"];
}

export const titleOfSession = (r: SessionReview) =>
  r.points >= 80 ? "Vào lệnh rất khéo!" : r.good ? "Đạt, khéo tay đấy" : r.ok ? "Ngày khó, bạn vẫn không thua hệ thống" : r.points >= 40 ? "Gần được rồi" : "Trả giá hơi nhiều";
export const titleOfRun = (passed: number) => ["Chợ hôm nay khó quá", "Được một phiên khéo", "Hai phiên khéo tay", "Bản lĩnh vào lệnh!"][passed] ?? "Hết phiên";
/** Nhịp đáng xem nhất: nhịp đầu tiên chọn khác hệ thống. */
export const worstBeat = (r: SessionReview) => Math.max(0, r.beats.findIndex((b) => !b.same));
