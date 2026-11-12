import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, LINK } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getLegalDocs, getSession } from "@/lib/api";
import { LOGIN_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Đăng ký" };

/** /dang-ky: tạo tài khoản bằng email (#34). Chế độ đăng ký (mã mời, mở, đóng) do máy chủ quyết định. */
export default async function SignupPage() {
  const data = await Promise.all([getSession(), getLegalDocs()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không mở được trang đăng ký" message={data.message} />;
  const [session, docs] = data;
  if (session.signup === "off") {
    return (
      <AuthShell titleId="signup-title" title="Đăng ký đang tạm đóng" lead="Hiện chưa nhận tài khoản mới.">
        <Link href={LOGIN_HREF} className={`text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }
  return <SignupForm needInvite={session.signup === "invite"} docs={docs} />;
}
