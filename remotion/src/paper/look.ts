import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadHand } from "@remotion/google-fonts/PatrickHand";
import { loadFont as loadBody } from "@remotion/google-fonts/BeVietnamPro";

/**
 * Phong cách "Sổ tay giấy" cho video mạng xã hội của Paper2Pro: giấy kem có thớ, nét mực vẽ dần, mảnh giấy cắt dán,
 * bút dạ vàng, mộc đỏ. Tiêu đề chữ có chân Fraunces, ghi chú chữ viết tay Patrick Hand, chữ nhỏ Be Vietnam Pro.
 */
const fraunces = loadFraunces("normal", { weights: ["600", "800", "900"], subsets: ["vietnamese", "latin"] });
const hand = loadHand("normal", { weights: ["400"], subsets: ["vietnamese", "latin"] });
const body = loadBody("normal", { weights: ["500", "700"], subsets: ["vietnamese", "latin"] });

export const PAPER = {
  width: 1080,
  height: 1920,
  fps: 30,
  serif: fraunces.fontFamily,
  hand: hand.fontFamily,
  body: body.fontFamily,
  /** Giấy nền, giấy của mảnh cắt dán (sáng hơn), giấy nhớ. */
  paper: "#F2EAD8",
  sheet: "#FBF7EE",
  sticky: "#FFE98A",
  /** Mực đen, mực nhạt cho chữ phụ, mực xanh của bút bi. */
  ink: "#1F1B16",
  inkSoft: "#6B6255",
  blue: "#1F4E8C",
  /** Đỏ của mộc và nét gạch sai; xanh thương hiệu Paper2Pro cho phần giải pháp. */
  red: "#C3352B",
  green: "#178F72",
  /** Bút dạ vàng tô chữ. */
  marker: "rgba(255, 207, 51, 0.78)",
  rule: "rgba(70, 120, 160, 0.20)",
  margin: "rgba(200, 70, 60, 0.35)",
  tape: "rgba(236, 226, 196, 0.82)",
} as const;
