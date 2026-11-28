import { loadFont } from "@remotion/google-fonts/BeVietnamPro";

// Be Vietnam Pro có đủ dấu tiếng Việt; chỉ tải 3 độ đậm dùng trong video.
const { fontFamily } = loadFont("normal", {
  weights: ["500", "700", "900"],
  subsets: ["latin", "latin-ext", "vietnamese"],
});

export const FONT_FAMILY = fontFamily;

export const VIDEO = {
  width: 1080,
  height: 1920,
  fps: 30,
} as const;

export const COLORS = {
  background: "#0B0C10",
  dot: "rgba(255, 255, 255, 0.06)",
  text: "#FFFFFF",
  textMuted: "#A1A1B5",
  accent: "#FACC15",
  gain: "#22C55E",
  loss: "#EF4444",
  card: "#161822",
  cardBorder: "#2A2D3D",
  subtitleBox: "rgba(22, 24, 34, 0.9)",
  /** Màu bảng giá: trần tím, sàn xanh lơ (tham chiếu dùng accent vàng). */
  ceiling: "#C084FC",
  floor: "#22D3EE",
} as const;

export type Tone = "accent" | "gain" | "loss" | "text";

export const toneColor = (tone: Tone): string =>
  tone === "accent" ? COLORS.accent : tone === "gain" ? COLORS.gain : tone === "loss" ? COLORS.loss : COLORS.text;

export const RADIUS = 20;

export const CARD_SHADOW =
  "0 30px 60px -20px rgba(0, 0, 0, 0.85), 0 12px 24px -8px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.04)";

// Ba vùng màn hình dọc: tiêu đề 1/3 trên, thẻ ở giữa, phụ đề 1/3 dưới.
export const LAYOUT = {
  sideGutter: 72,
  headerTop: 170,
  stageTop: 600,
  stageHeight: 760,
  subtitleTop: 1420,
} as const;

/** Số kiểu Việt Nam: 15000000 -> "15.000.000". */
export const formatNumber = (value: number): string => {
  const sign = value < 0 ? "-" : "";
  const digits = Math.round(Math.abs(value)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

export const formatVnd = (value: number): string => `${formatNumber(value)} đ`;
