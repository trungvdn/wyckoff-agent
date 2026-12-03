// Thẻ chia sẻ thành tích giải đấu (#86 bước 6, docs/contests.md#thẻ-chia-sẻ): câu chữ dùng chung cho trang công khai,
// ảnh xem trước (1200 × 630) và ảnh dọc (1080 × 1920). Không có mã, số lượng, giá vốn, tổng tài sản.
import { fmtDate, fmtInt, fmtPct } from "./format";
import type { ShareCard } from "./types";

/** "Top 5%" khi giải đủ đông để có phân vị, không thì "Hạng 3/42". */
export function shareStanding(c: ShareCard): string {
  return c.top_pct != null ? `Top ${fmtInt(c.top_pct)}%` : `Hạng ${fmtInt(c.rank)}/${fmtInt(c.entrants)}`;
}

/** "Top 5% Giải tháng 12/2026 · ROI +18,5% sau 15 phiên" */
export function shareHeadline(c: ShareCard): string {
  return `${shareStanding(c)} ${c.contest} · ROI ${fmtPct(c.roi_pct)} sau ${fmtInt(c.sessions)} phiên`;
}

export function shareAsOf(c: ShareCard): string {
  return `Tính tới phiên ${fmtDate(c.day)}`;
}

export const SHARE_DISCLAIMER = "Tiền ảo, không phải lợi nhuận thực. Không phải khuyến nghị mua bán.";

/** Màu của ảnh PNG (next/og không đọc được biến CSS): khớp token bản tối trong app/globals.css. */
export const SHARE_COLORS = {
  bg: "#0B1015",        // --color-bg
  surface: "#121A21",   // --color-surface
  line: "#22303A",      // --color-line
  fg: "#E6EDF3",        // --color-fg
  muted: "#9AA7B2",     // --color-muted
  pos: "#2DD4BF",       // --color-pos
  neg: "#F87171",       // --color-neg
  event: "#F5B841",     // --color-event
  gold: "#F5C04A",      // --color-medal-gold: huy hiệu hạng trên thẻ
} as const;
