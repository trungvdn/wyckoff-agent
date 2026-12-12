import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";
import { getSession } from "@/lib/api";
import { LANDING_FONT_CLASS } from "@/lib/landingFont";

export const metadata: Metadata = {
  title: "Học thật, luyện vốn ảo, làm chủ danh mục",
  description: "Paper2Pro: học nền tảng chứng khoán Việt Nam, luyện giao dịch bằng vốn ảo trên bảng giá HOSE, HNX, UPCOM và tự quản trị danh mục trước khi đầu tư thật.",
};

/** /gioi-thieu: trang giới thiệu công khai (proxy.ts cho qua, người chưa đăng nhập mở "/" được chuyển tới đây).
 *  Phiên chỉ dùng để chọn nút (đăng ký, đăng nhập, chơi thử, vào ứng dụng); API lỗi thì vẫn hiện trang với nút Đăng nhập. */
export default async function IntroPage() {
  const session = await getSession().catch(() => null);
  return <div className={LANDING_FONT_CLASS}><Landing session={session} /></div>;
}
