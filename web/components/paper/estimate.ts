// Tổng tiền dự kiến ở form Đặt lệnh (Đầu tư giả lập #85, .claude/rules/money.md): cùng công thức `pct_of` của
// wyckoff/paper/rules.py (số nguyên đồng, nửa đồng làm tròn lên) với tỷ lệ phí, thuế của API. Chỉ là ước tính trước khi
// kiểm tra; tiền phong tỏa và số khớp thật do server tính.
/** Lô chẵn (`LOT` của wyckoff/dnse_trading.py). */
export const LOT = 100;

/** `pct`% của `vnd` (số nguyên đồng), làm tròn nửa đồng lên: tính bằng phần vạn để không lệch số thực. */
export function pctOfVnd(vnd: number, pct: number): number {
  const bp = Math.round(pct * 100);          // 0,15% -> 15 phần vạn
  return Math.floor((vnd * bp + 5000) / 10000);
}

export interface OrderEstimate {
  /** Giá dùng để tính, nghìn đồng (LO: giá đặt; mua ATO, ATC: giá trần như tiền phong tỏa; bán ATO, ATC: tham chiếu) */
  priceK: number;
  value: number;
  fee: number;
  tax: number;
  /** Mua: tổng tiền cần có (giá trị + phí); bán: tiền nhận về (giá trị − phí − thuế) */
  total: number;
}

export function estimateOrder(side: "buy" | "sell", priceK: number, qty: number, feePct: number, taxPct: number): OrderEstimate {
  const value = Math.round(priceK * 1000) * qty;
  const fee = pctOfVnd(value, feePct);
  const tax = side === "sell" ? pctOfVnd(value, taxPct) : 0;
  return { priceK, value, fee, tax, total: side === "buy" ? value + fee : value - fee - tax };
}

/** Bước +/- của ô khối lượng: luôn về bội số của lô, tối thiểu một lô. */
export function stepQty(raw: string, dir: 1 | -1): string {
  const q = Number(raw.replace(/\./g, ""));
  const n = Number.isFinite(q) && q > 0 ? Math.floor(q) : 0;
  const base = Math.floor(n / LOT) * LOT;
  const next = dir > 0 ? base + LOT : base === n ? n - LOT : base;
  return String(Math.max(LOT, next));
}
