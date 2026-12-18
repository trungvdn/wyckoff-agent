// Font riêng của trang VN-Index (tab đầu /thi-truong, V3): Inter cho cả chữ và số, số dùng `tabular-nums` (Inter có bộ
// chữ số đều cột) thay cho font mono, đọc dễ hơn ở cỡ nhỏ. Chỉ components/market/MarketView.tsx import file này nên trang
// khác không tải thêm font; next/font tải lúc build và tự host.
import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-market-src",
  display: "swap",
});

/** Gắn ở phần tử gốc của trang VN-Index: đặt biến font, lấy Inter làm chữ mặc định và bật bảng màu `.market-v3`. */
export const MARKET_FONT_CLASS = `${inter.variable} font-market market-v3`;
