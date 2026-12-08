// Font riêng của trang giới thiệu /gioi-thieu: Be Vietnam Pro cho cả tiêu đề và chữ thường, như mockup người dùng duyệt
// 08/12/2026 (chỉ trang này, app vẫn dùng IBM Plex Sans). next/font tải lúc build và tự host; chỉ trang giới thiệu import file
// này nên trang khác không tải thêm font. Số tiền, giá vẫn dùng `font-mono` (IBM Plex Mono) và `tabular-nums`.
import { Be_Vietnam_Pro } from "next/font/google";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-landing-src",
  display: "swap",
});

/** Gắn ở phần tử gốc của trang giới thiệu: đặt biến font và lấy Be Vietnam Pro làm chữ mặc định. */
export const LANDING_FONT_CLASS = `${beVietnam.variable} font-landing`;
