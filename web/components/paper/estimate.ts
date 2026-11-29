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

/**
 * Phần vay Margin dự kiến của lệnh mua (#85): tổng tiền cần có vượt tiền khả dụng; 0 khi đủ tiền. Ước tính như
 * `margin_vnd` của server lúc kiểm tra lệnh. Ví dụ: cần 150.225.000 đ, tiền khả dụng 100.000.000 đ → 50.225.000 đ.
 */
export const marginPart = (totalVnd: number, cashVnd: number) => Math.max(0, totalVnd - Math.max(0, cashVnd));

/** Bước +/- của ô khối lượng: luôn về bội số của lô, tối thiểu một lô. */
export function stepQty(raw: string, dir: 1 | -1): string {
  const q = Number(raw.replace(/\./g, ""));
  const n = Number.isFinite(q) && q > 0 ? Math.floor(q) : 0;
  const base = Math.floor(n / LOT) * LOT;
  const next = dir > 0 ? base + LOT : base === n ? n - LOT : base;
  return String(Math.max(LOT, next));
}

/**
 * Khối lượng theo tỷ trọng, làm tròn xuống bội số 100 (form lệnh dùng 100%: bấm Sức mua / Khả dụng điền khối lượng tối đa).
 * Mua: lô lớn nhất mà giá trị + phí (`estimateOrder`) không vượt `pct`% sức mua; `priceK` là giá tính tiền
 * (LO: giá đặt, ATO/ATC: giá trần như tiền phong tỏa). Bán: `pct`% số cổ phiếu khả dụng.
 * Ví dụ: sức mua 10.000.000 đ, giá 25.45, phí 0,15% → Max 300 (300 × 25.450 + phí = 7.646.453 đ; 400 cổ phiếu vượt).
 */
export function quickQty(side: "buy" | "sell", pct: number, budgetVnd: number, priceK: number | null,
  availableShares: number, feePct: number): number {
  if (side === "sell") return Math.floor((availableShares * pct) / 100 / LOT) * LOT;
  if (priceK == null || priceK <= 0) return 0;
  const budget = Math.floor((budgetVnd * pct) / 100);
  const unit = Math.round(priceK * 1000);
  let q = Math.floor(budget / (unit * (1 + feePct / 100)) / LOT) * LOT;
  // phí làm tròn tới đồng có thể đẩy tổng vượt ngân sách một chút: lùi từng lô cho chắc
  while (q > 0 && estimateOrder("buy", priceK, q, feePct, 0).total > budget) q -= LOT;
  while (estimateOrder("buy", priceK, q + LOT, feePct, 0).total <= budget) q += LOT;
  return Math.max(q, 0);
}

/**
 * Giá sau một bước +/- ở ô Giá: bước theo bậc giá của sàn (`tick_bands` do API trả, không chép bảng sang giao diện), kẹp
 * trong [sàn, trần]. Tính trên phần trăm nghìn đồng (số nguyên) để không lệch số thực. Giá đang lệch lưới thì về mốc gần
 * nhất theo chiều bấm; đi xuống qua mốc bậc thì dùng bước của bậc dưới.
 * Ví dụ HOSE: 25.45 → 25.50 (+), 25.45 → 25.40 (−); 50.00 → 49.95 (−); 9.99 → 10.00 (+); 11.00, sàn 10.30 → 10.30 (−, kẹp).
 */
export function stepPrice(priceK: number, dir: 1 | -1, bands: [number, number][], floorK: number, ceilingK: number): number {
  const cents = (k: number) => Math.round(k * 100);
  const p = cents(priceK);
  const stepAt = (x: number) => cents(bands.reduce((s, [from, step]) => (x >= cents(from) ? step : s), bands[0][1]));
  const next = dir > 0
    ? (Math.floor(p / stepAt(p)) + 1) * stepAt(p)
    : (Math.ceil(p / stepAt(p - 1)) - 1) * stepAt(p - 1);
  return Math.min(cents(ceilingK), Math.max(cents(floorK), next)) / 100;
}
