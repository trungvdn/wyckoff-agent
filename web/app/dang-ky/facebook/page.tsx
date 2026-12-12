import type { Metadata } from "next";
import { FacebookSignup } from "@/components/auth/FacebookSignup";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getLegalDocs } from "@/lib/api";

export const metadata: Metadata = { title: "Đăng ký bằng Facebook" };

/** /dang-ky/facebook: sau khi chọn tài khoản Facebook chưa liên kết với tài khoản Paper2Pro nào. Email Facebook chưa được
 *  xác minh nên người dùng nhập email và xác nhận qua link gửi tới đó. Cookie chờ chỉ gửi kèm /api/auth/facebook/* nên
 *  email gợi ý đọc ở trình duyệt; trang server chỉ lấy phiên bản điều khoản. */
export default async function FacebookSignupPage() {
  const docs = await getLegalDocs().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (docs instanceof ApiError) return <ErrorPanel title="Không mở được trang đăng ký" message={docs.message} />;
  return <FacebookSignup docs={docs} />;
}
