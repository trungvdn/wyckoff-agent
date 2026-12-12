import { loadFont } from "@remotion/google-fonts/Baloo2";

/** Bảng màu và chữ của phong cách "Tranh kể chuyện": trời xanh xám nhạt, chữ trắng viền đen, tiêu đề đỏ. */
const { fontFamily } = loadFont("normal", { weights: ["700", "800"], subsets: ["vietnamese", "latin"] });

export const LOOK = {
  font: fontFamily,
  sky: "#A9C1D3",
  skyLow: "#BCD0DE",
  cloud: "#FFFFFF",
  ink: "#111111",
  title: "#E0262B",
  sticker: "#FFD43B",
} as const;
