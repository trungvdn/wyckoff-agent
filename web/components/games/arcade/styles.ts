// Lớp dùng chung của các khối ở tab Sảnh chơi (#103)
import type { GameId } from "@/lib/games/arcade";

export const HEAD = "flex min-h-10 items-center justify-between gap-4";
export const HEADING = "m-0 text-2xl leading-[1.2] font-bold tracking-[-0.015em] text-fg";
/** Nút viền; thêm `ACTION_MAIN` cho nút chính */
export const ACTION = "inline-flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line-strong px-4 text-sm font-semibold whitespace-nowrap text-fg transition-colors hover:border-pos hover:text-pos disabled:cursor-progress disabled:opacity-60";
export const ACTION_MAIN = "border-pos! bg-pos text-on-pos! hover:bg-pos-hover";
/** Nút nhỏ trong thẻ món và ô nhiệm vụ. Vùng chạm nới ra ngoài nút cho đủ 44px; nút nhích lên bằng transform nên không đẩy layout */
const COMPACT = "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs whitespace-nowrap transition-all duration-200 before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] hover:-translate-y-px motion-reduce:transform-none motion-reduce:transition-none disabled:cursor-progress disabled:opacity-60";
/** Nút Xem thử, Xem gần của món trang trí; bề rộng cố định để đổi sang Đang thử không xê dịch */
export const TRY = `${COMPACT} group/try w-[94px] border py-1.5 hover:shadow-try`;
export const TRY_OFF = "border-brand/35 bg-brand/10 font-medium text-try hover:border-brand-light/60 hover:bg-brand/20";
export const TRY_ON = "border-brand-light bg-brand font-semibold text-brand-on hover:bg-brand-light";
/** Nút chính của một việc: Làm ngay, Nhận thưởng, Mở rương */
export const CTA = `${COMPACT} group/cta bg-linear-to-r from-cta-1 to-cta-2 px-3.5 py-1.5 font-semibold text-brand-on shadow-cta hover:from-cta-1-hover hover:to-cta-2-hover hover:shadow-cta-hover`;
/** Nhãn nút ở chân thẻ trò chơi (cả thẻ là link): phím đặc có gờ đáy như nút chính trong trò, rộng bằng nhau; màu theo từng trò ở `CARD_KEY`.
 *  `pointer-events-none`: hiệu ứng rê (filter, transform) đưa nhãn lên trên link phủ thẻ, để nhận chuột thì bấm vào nút không mở trò */
export const CARD_CTA = "pointer-events-none inline-flex h-8 min-w-[116px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 pb-0.5 text-xs font-semibold whitespace-nowrap shadow-[inset_0_-3px_0_var(--color-game-shadow)] transition duration-200 group-hover:brightness-110 group-active:translate-y-px motion-reduce:transform-none motion-reduce:transition-none";
/** Màu nút của bốn Thử thách Thực chiến: màu nút chính hoặc màu chủ đề của chính trò đó */
export const CARD_KEY: Partial<Record<GameId, string>> = {
  order: "bg-ride-me text-on-ride-me", duel: "bg-game-duel text-on-duel", cycle: "bg-game-cycle text-on-cycle", compass: "bg-game-compass text-on-compass",
};
