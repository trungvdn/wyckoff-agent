// Font riêng của Giấy chứng nhận (#104): Be Vietnam Pro cho chữ thường, Playfair Display cho tiêu đề và tấm bằng, như bản
// mockup người dùng duyệt 06/12/2026. next/font tải lúc build và tự host; chỉ các trang chứng nhận import file này nên
// trang khác không tải thêm font.
import { Be_Vietnam_Pro, Playfair_Display } from "next/font/google";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cert-sans-src",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cert-serif-src",
  display: "swap",
});

/** Gắn ở phần tử gốc của trang chứng nhận: đặt hai biến font và lấy Be Vietnam Pro làm chữ mặc định. */
export const CERT_FONT_CLASS = `${beVietnam.variable} ${playfair.variable} font-cert-sans`;
