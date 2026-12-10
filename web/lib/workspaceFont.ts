// Font của trang Phương pháp Wyckoff (Wyckoff Workspace, 10/12/2026): Inter như mockup, chữ số đều cột bằng tabular-nums.
// next/font tải lúc build và tự host; chỉ Dashboard và khung chờ của trang cổ phiếu import file này.
import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-workspace-src",
  display: "swap",
});

/** Gắn cùng `.wy-terminal`: đặt biến `--font-workspace-src`, globals.css đổi `--font-sans` / `--font-mono` trong khung. */
export const WORKSPACE_FONT_CLASS = inter.variable;
