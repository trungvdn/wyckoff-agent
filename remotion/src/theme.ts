import { loadFont } from "@remotion/google-fonts/BeVietnamPro";
import { getInputProps } from "remotion";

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

/**
 * Tham số dựng video truyền lúc render (`npx remotion render ... --props=<file.json>`, do `scripts/dung_video.py` ghi
 * từ `config/video.yaml`). Không truyền thì giữ đúng cách dựng hiện tại: nền tối lưới chấm, phụ đề chạy theo từ.
 */
export type StyleName = "toi-luoi" | "sang" | "toi-gian";
export type SubtitleMode = "chay-theo-tu" | "ca-cau" | "tat";
type VideoInput = { phongCach?: StyleName; phuDe?: SubtitleMode; logo?: boolean; minhHoa?: boolean };

const INPUT: VideoInput = (() => {
  try {
    return (getInputProps() ?? {}) as VideoInput;
  } catch {
    return {};
  }
})();

const STYLE_NAME: StyleName = INPUT.phongCach ?? "toi-luoi";

export type Palette = {
  background: string;
  dot: string;
  text: string;
  textMuted: string;
  accent: string;
  /** Chữ đặt trên nền accent (từ đang đọc của phụ đề): luôn tối để đọc được trên vàng. */
  onAccent: string;
  gain: string;
  loss: string;
  card: string;
  cardBorder: string;
  subtitleBox: string;
  /** Màu bảng giá: trần tím, sàn xanh lơ (tham chiếu dùng accent vàng). */
  ceiling: string;
  floor: string;
};

const DARK: Palette = {
  background: "#0B0C10",
  dot: "rgba(255, 255, 255, 0.06)",
  text: "#FFFFFF",
  textMuted: "#A1A1B5",
  accent: "#FACC15",
  onAccent: "#0B0C10",
  gain: "#22C55E",
  loss: "#EF4444",
  card: "#161822",
  cardBorder: "#2A2D3D",
  subtitleBox: "rgba(22, 24, 34, 0.9)",
  ceiling: "#C084FC",
  floor: "#22D3EE",
};

/** Nền sáng: vàng, xanh, đỏ đậm hơn để đủ tương phản trên nền trắng. */
const LIGHT: Palette = {
  background: "#F4F5F8",
  dot: "rgba(15, 23, 42, 0.07)",
  text: "#111827",
  textMuted: "#5B6172",
  accent: "#D49B00",
  onAccent: "#111827",
  gain: "#15803D",
  loss: "#DC2626",
  card: "#FFFFFF",
  cardBorder: "#DCDFE7",
  subtitleBox: "rgba(255, 255, 255, 0.94)",
  ceiling: "#9333EA",
  floor: "#0891B2",
};

export const COLORS: Palette = STYLE_NAME === "sang" ? LIGHT : DARK;

/** Phong cách đang dựng: `toi-gian` bỏ lưới chấm và vùng sáng, mặc định phụ đề cả câu. */
export const STYLE = {
  name: STYLE_NAME,
  light: STYLE_NAME === "sang",
  grid: STYLE_NAME !== "toi-gian",
  glow: STYLE_NAME !== "toi-gian",
  subtitles: INPUT.phuDe ?? (STYLE_NAME === "toi-gian" ? "ca-cau" : "chay-theo-tu"),
  /** undefined: theo từng bài (`lessonComponent(..., brand)`). */
  logo: INPUT.logo,
  /** false: bỏ nửa minh họa của `SplitStage`, nội dung chiếm cả vùng. */
  illustrations: INPUT.minhHoa ?? true,
} as const;

export type Tone = "accent" | "gain" | "loss" | "text";

export const toneColor = (tone: Tone): string =>
  tone === "accent" ? COLORS.accent : tone === "gain" ? COLORS.gain : tone === "loss" ? COLORS.loss : COLORS.text;

export const RADIUS = 20;

export const CARD_SHADOW = STYLE.light
  ? "0 18px 40px -18px rgba(15, 23, 42, 0.25), 0 6px 14px -6px rgba(15, 23, 42, 0.12)"
  : "0 30px 60px -20px rgba(0, 0, 0, 0.85), 0 12px 24px -8px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.04)";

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
