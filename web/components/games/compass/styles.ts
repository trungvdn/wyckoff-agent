// Lớp dùng chung của La Bàn Dòng Tiền (#103)
export const PRIMARY = "inline-flex min-h-13 cursor-pointer items-center justify-center rounded-xl border-0 bg-game-compass px-6 text-[17px] font-bold text-on-compass shadow-[inset_0_-4px_0_var(--color-game-shadow)] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg enabled:active:translate-y-0.5 disabled:cursor-default disabled:bg-line-strong/55 disabled:text-fg-2 disabled:shadow-none";
export const SECOND = "inline-flex min-h-13 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-transparent px-5 text-base font-semibold text-fg transition-colors hover:border-fg disabled:cursor-progress disabled:opacity-60";
export const LINK = "min-h-11 cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-fg-2 underline decoration-line-strong underline-offset-4 hover:text-fg disabled:cursor-default disabled:opacity-40";
/** Ô số trong thẻ: nền chìm */
export const TILE = "rounded-xl bg-sunken px-4 py-2.5";
/** Màu chữ theo dấu: dương xanh, âm đỏ, 0 vàng tham chiếu (money.md) */
export const toneOf = (x: number) => (x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
