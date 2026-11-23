import { redirect } from "next/navigation";
import { PAPER_HREF } from "@/lib/market";

/** Trang Giả lập mua bán cũ (#60) bỏ khỏi giao diện ở #85: chuyển sang Đầu tư giả lập. Dữ liệu cũ vẫn trong database. */
export default function ForwardTestRedirect() {
  redirect(PAPER_HREF);
}
