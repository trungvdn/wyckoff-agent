import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";
import { getSession } from "@/lib/api";
import { LANDING_FONT_CLASS } from "@/lib/landingFont";

export const metadata: Metadata = {
  title: "Học trước, đầu tư sau",
  description: "Paper2Pro: học từ cơ bản tới phương pháp Wyckoff, rèn tư duy qua trò chơi và thực hành với vốn ảo trước khi đầu tư thật.",
};

/** /gioi-thieu: trang giới thiệu công khai (proxy.ts cho qua, người chưa đăng nhập mở "/" được chuyển tới đây).
 *  Phiên chỉ dùng để chọn nút (đăng ký, đăng nhập, chơi thử, vào ứng dụng); API lỗi thì vẫn hiện trang với nút Đăng nhập. */
export default async function IntroPage() {
  const session = await getSession().catch(() => null);
  return <div className={LANDING_FONT_CLASS}><Landing session={session} /></div>;
}
