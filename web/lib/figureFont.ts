// Font số nổi bật của màn chi tiết thông báo (/thong-bao): IBM Plex Sans Condensed, chữ số hẹp như bảng điện, đủ chỗ cho
// số tiền dài (25.430.000 đ) trong khung 340px. next/font tải lúc build và tự host; chỉ trang Thông báo import file này.
import { IBM_Plex_Sans_Condensed } from "next/font/google";

const condensed = IBM_Plex_Sans_Condensed({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600"],
  variable: "--font-figure-src",
  display: "swap",
});

/** Gắn ở phần tử gốc của trang Thông báo: đặt biến `--font-figure-src` cho lớp `font-figure`. */
export const FIGURE_FONT_CLASS = condensed.variable;
