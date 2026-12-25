// Lệnh đang soạn, dùng chung giữa phiếu Đặt lệnh và biểu đồ (docs/paper-trading.md#đường-lệnh-trên-biểu-đồ). Phiếu là nơi
// giữ giá trị, ghi vào kho này mỗi khi đổi; biểu đồ đọc để vẽ đường giá đặt, mức Chốt lỗ / Chốt lãi và gọi `pick` khi người
// dùng kéo đường. Kho nằm ngoài state của trang nên kéo đường hay gõ giá không vẽ lại danh mục, bước giá.
import type { PaperImpactExit, PaperSide } from "@/lib/types";

export interface OrderDraft {
  symbol: string;
  side: PaperSide;
  /** Giá đặt của lệnh LO, nghìn đồng; null khi chưa nhập hoặc lệnh MTL, ATO, ATC (không có đường để kéo) */
  price: number | null;
  quantity: number;
  floor: number;
  ceiling: number;
  /** Bậc bước giá của sàn (`PaperQuote.tick_bands`) */
  bands: [number, number][];
  /** Mức kích hoạt do server tính (`PaperImpact`) */
  loss: PaperImpactExit | null;
  profit: PaperImpactExit | null;
}

export interface DraftStore {
  get: () => OrderDraft | null;
  set: (d: OrderDraft | null) => void;
  subscribe: (cb: () => void) => () => void;
  /** Biểu đồ báo giá mới (đã làm tròn bước giá, trong trần sàn) */
  pick: (price: number) => void;
  /** Phiếu đăng ký nhận giá kéo trên biểu đồ */
  onPick: (cb: (price: number) => void) => () => void;
}

export function createDraftStore(): DraftStore {
  let cur: OrderDraft | null = null;
  const subs = new Set<() => void>();
  const picks = new Set<(price: number) => void>();
  return {
    get: () => cur,
    set: (d) => {
      if (JSON.stringify(d) === JSON.stringify(cur)) return;
      cur = d;
      subs.forEach((f) => f());
    },
    subscribe: (cb) => { subs.add(cb); return () => { subs.delete(cb); }; },
    pick: (price) => picks.forEach((f) => f(price)),
    onPick: (cb) => { picks.add(cb); return () => { picks.delete(cb); }; },
  };
}
