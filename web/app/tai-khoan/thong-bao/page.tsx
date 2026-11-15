import type { Metadata } from "next";
import { AlertSettingsPanel } from "@/components/account/AlertSettingsPanel";

export const metadata: Metadata = { title: "Thông báo" };

/** /tai-khoan/thong-bao: nơi nhận và nội dung cảnh báo (#44, chuyển từ hộp thoại ở Danh mục sang đây ở #50). */
export default function NotifyPage() {
  return <AlertSettingsPanel />;
}
