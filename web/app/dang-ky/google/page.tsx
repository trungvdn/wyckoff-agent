import type { Metadata } from "next";
import { GoogleSignup } from "@/components/auth/GoogleSignup";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getLegalDocs } from "@/lib/api";

export const metadata: Metadata = { title: "Đăng ký bằng Google" };

/** /dang-ky/google (#34): sau khi chọn tài khoản Google mà email chưa có tài khoản Paper2Pro. Email đọc ở trình duyệt
 *  (cookie chờ chỉ gửi kèm /api/auth/google/*), trang server chỉ lấy phiên bản điều khoản. */
export default async function GoogleSignupPage() {
  const docs = await getLegalDocs().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (docs instanceof ApiError) return <ErrorPanel title="Không mở được trang đăng ký" message={docs.message} />;
  return <GoogleSignup docs={docs} />;
}
