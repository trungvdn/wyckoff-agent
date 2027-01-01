// Khung Trading Range người dùng tự vẽ trên biểu đồ trang Phương pháp Wyckoff: hai góc, bám đỉnh và đáy nến, kéo cạnh, kéo góc.
// Chỉ tính hình học nên kiểm được bằng test (drawRange.test.mjs); vẽ ở chartLayers.ts, thao tác ở useRangeTool.ts.

/** Vị trí theo nến và giá. */
export interface RangePoint { i: number; price: number }
export interface RangeBox { from: number; to: number; low: number; high: number }
/** Khung trên màn hình, px. */
export interface Rect { l: number; r: number; t: number; b: number }
/** Cạnh đang cầm; cầm góc thì hai cạnh cùng bật, cả bốn tắt là đang ở trong khung. */
export interface Grip { left: boolean; right: boolean; top: boolean; bottom: boolean }

/** Khung từ hai góc bất kỳ; cùng nến hoặc cùng giá thì chưa thành khung. */
export function rangeBox(a: RangePoint, b: RangePoint): RangeBox | null {
  if (a.i === b.i || a.price === b.price) return null;
  return { from: Math.min(a.i, b.i), to: Math.max(a.i, b.i), low: Math.min(a.price, b.price), high: Math.max(a.price, b.price) };
}

/** Giá tại con trỏ: gần đỉnh hoặc đáy nến dưới `reach` px thì lấy đúng mức đó, không thì làm tròn theo bước giá. */
export function snapPrice(raw: number, y: number, bar: { h: number; l: number }, yOf: (price: number) => number | null, reach: number): number {
  const step = raw < 10 ? 0.01 : raw < 50 ? 0.05 : 0.1;
  let best = Math.round(Math.round(raw / step) * step * 100) / 100, far = reach;
  for (const price of [bar.h, bar.l]) {
    const at = yOf(price), gap = at === null ? Infinity : Math.abs(at - y);
    if (gap < far) { far = gap; best = price; }
  }
  return best;
}

/** Con trỏ ở cạnh, góc hay trong khung; ngoài khung quá `reach` px thì null. Khung hẹp thì lấy cạnh gần hơn. */
export function gripAt(rect: Rect, x: number, y: number, reach: number): Grip | null {
  if (x < rect.l - reach || x > rect.r + reach || y < rect.t - reach || y > rect.b + reach) return null;
  const l = Math.abs(x - rect.l), r = Math.abs(x - rect.r), t = Math.abs(y - rect.t), b = Math.abs(y - rect.b);
  return { left: l <= reach && l <= r, right: r <= reach && r < l, top: t <= reach && t <= b, bottom: b <= reach && b < t };
}

export const onEdge = (g: Grip) => g.left || g.right || g.top || g.bottom;

/** Khung sau khi kéo cạnh tới nến `i`, giá `price`; cạnh không vượt qua cạnh đối diện. */
export function dragRange(box: RangeBox, grip: Grip, to: RangePoint): RangeBox {
  return {
    from: grip.left ? Math.min(to.i, box.to - 1) : box.from, to: grip.right ? Math.max(to.i, box.from + 1) : box.to,
    high: grip.top && to.price > box.low ? to.price : box.high, low: grip.bottom && to.price < box.high ? to.price : box.low,
  };
}

/** Hình con trỏ chuột theo cạnh đang trỏ. */
export function gripCursor(g: Grip): "ew" | "ns" | "nwse" | "nesw" | null {
  if (g.left || g.right) return g.top || g.bottom ? (g.left === g.top ? "nwse" : "nesw") : "ew";
  return g.top || g.bottom ? "ns" : null;
}

/** Chỗ của hàng nút `w` × `h` cạnh khung đang chọn: bên phải, hết chỗ thì bên trái, khung phủ kín bề ngang thì nằm trong góc phải. */
export function removeSpot(rect: Rect, size: { width: number; height: number }, w: number, h: number, top: number): { x: number; y: number } {
  const x = rect.r + 10 + w <= size.width ? rect.r + 10 : rect.l - 10 - w >= 0 ? rect.l - 10 - w : Math.max(Math.min(rect.r, size.width) - w - 10, 2);
  return { x, y: Math.min(Math.max(rect.t + 4, top), size.height - h - 2) };
}
