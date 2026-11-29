import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, LINK } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getLegalDocs, getSession } from "@/lib/api";
import { LOGIN_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Đăng ký" };

/** /dang-ky: tạo tài khoản bằng email (#34). Chế độ đăng ký (mã mời, mở, đóng) do máy chủ quyết định.
 *  `?invite=`: mã mời trong email duyệt yêu cầu (#59), điền sẵn vào ô Mã mời.
 *  `?chia-se=`: token thẻ chia sẻ giải đấu dẫn tới đây (#86), gửi kèm khi đăng ký để đếm lượt. */
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string | string[]; "chia-se"?: string | string[] }> }) {
  const params = await searchParams;
  const invite = params.invite, shareParam = params["chia-se"];
  const code = (typeof invite === "string" ? invite : "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 40);
  const share = (typeof shareParam === "string" ? shareParam : "").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 64);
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
  // Đăng ký từ phiên chơi thử (#88) không cần mã mời; xác minh email xong thì nhận lệnh đã đặt
  return <SignupForm needInvite={session.signup === "invite" && !session.trial} docs={docs} initialInvite={code} trial={session.trial !== null} share={share} google={Boolean(session.google)} />;
}
