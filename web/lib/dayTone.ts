// Màu chữ của số tăng giảm, dùng chung cho mọi trang (.claude/rules/money.md).

/** Màu chữ theo dấu: tăng, giảm, đứng giá. */
export const signTone = (x: number | null | undefined) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");

/** Màu % của một phiên theo bảng điện (.claude/rules/money.md): trần tím, sàn xanh lơ, còn lại theo dấu. Mọi % thay đổi trong phiên dùng
 *  hàm này; `signTone` chỉ cho khoảng cách, lợi suất nhiều phiên. */
export const dayTone = (pct: number | null | undefined, state: string | null | undefined) =>
  (state === "ceiling" ? "text-ceiling" : state === "floor" ? "text-floor" : signTone(pct));
