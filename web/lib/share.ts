// Thẻ chia sẻ thành tích giải đấu (#86 bước 6, docs/contests.md#thẻ-chia-sẻ): câu chữ dùng chung cho trang công khai,
// ảnh xem trước (1200 × 630) và ảnh dọc (1080 × 1920). Không có mã, số lượng, giá vốn, tổng tài sản.
import { fmtDate, fmtInt, fmtPct } from "./format";
import type { ShareCard } from "./types";

/** "Top 5%" khi giải đủ đông để có phân vị, không thì "Hạng 3/42". */
export function shareStanding(c: ShareCard): string {
  return c.top_pct != null ? `Top ${fmtInt(c.top_pct)}%` : `Hạng ${fmtInt(c.rank)}/${fmtInt(c.entrants)}`;
}

/** Tên giải trên thẻ: giải nhóm (#102) có tiền tố "Giải nhóm". */
export function shareContest(c: ShareCard): string {
  return c.kind === "league" ? `Giải nhóm ${c.contest}` : c.contest;
}

/** "Top 5% Giải tháng 12/2026 · ROI +18,5% sau 15 phiên" */
export function shareHeadline(c: ShareCard): string {
  return `${shareStanding(c)} ${shareContest(c)} · ROI ${fmtPct(c.roi_pct)} sau ${fmtInt(c.sessions)} phiên`;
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
  posBorder: "rgba(45, 212, 191, 0.35)",   // viền thẻ: pos 35%
  posGlow: "rgba(45, 212, 191, 0.22)",     // quầng sáng góc trên: pos 22%
} as const;

export type ShareLook = {
  bg: string; surface: string; line: string; fg: string; muted: string; pos: string; neg: string; event: string; gold: string;
  /** Viền và quầng sáng góc trên */
  border: string; glow: string;
  /** Hình trang trí góc trên phải (data URI, 360 × 300); null thì thẻ dùng hình nến chìm */
  art: string | null;
};

const PLAIN: ShareLook = { ...SHARE_COLORS, border: SHARE_COLORS.posBorder, glow: SHARE_COLORS.posGlow, art: null };
const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="300" viewBox="0 0 360 300">${body}</svg>`)}`;
const blossom = (x: number, y: number, r: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${r / 10})">${
  [0, 72, 144, 216, 288].map((a) => `<ellipse cy="-7" rx="5.5" ry="7" fill="${a % 144 ? "#F9A8C0" : "#FFC4D4"}" transform="rotate(${a})"/>`).join("")}<circle r="3" fill="#F2B632"/></g>`;
const star = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFE9BD"/>`;

/** Nền thẻ đổi bằng Giọt Sương (#103): `card.background` là món chủ thẻ đang trang bị. Chữ và số ROI có màu riêng để đọc rõ trên nền đó. */
const LOOKS: Record<string, ShareLook> = {
  night_card: {
    ...PLAIN, bg: "#1A2348", surface: "#2C3A70", line: "#43518A", muted: "#BAC4E3", neg: "#FF9E9E", event: "#FFD98A",
    border: "rgba(255, 233, 189, 0.35)", glow: "rgba(255, 233, 189, 0.16)",
    art: svg(`<path d="M40 208l62-46 58 22 74-78" stroke="#FFE9BD" stroke-opacity=".35" stroke-width="3" fill="none"/>${
      star(40, 208, 6)}${star(102, 162, 5)}${star(160, 184, 7)}${star(234, 106, 5)}${star(96, 54, 4)}${star(170, 30, 5)}${star(318, 190, 5)}${star(262, 250, 4)
    }<path d="M318 28a50 50 0 1 0 12 78 42 42 0 0 1-12-78z" fill="#FFE9BD"/>`),
  },
  lixi_card: {
    ...PLAIN, bg: "#861B28", surface: "#B02A35", line: "#C4535C", fg: "#FFF3DC", muted: "#F6CFC4", pos: "#6FF0C0", neg: "#FFD0D4", event: "#FFDC7C", gold: "#FFDC7C",
    border: "rgba(255, 220, 124, 0.5)", glow: "rgba(255, 220, 124, 0.18)",
    art: svg(`<circle cx="250" cy="112" r="70" fill="#F2B632"/><circle cx="250" cy="112" r="54" fill="#FFD98A"/><path d="M227 89h46v46h-46z" fill="none" stroke="#B02A35" stroke-width="10"/>${
      blossom(140, 58, 26, 0)}${blossom(312, 218, 28, 24)}${blossom(186, 200, 18, 40)}${blossom(334, 30, 15, 12)}${blossom(88, 128, 13, 60)}`),
  },
};
export const shareLook = (c: ShareCard): ShareLook => (c.background && LOOKS[c.background]) || PLAIN;
