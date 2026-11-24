import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, LINK } from "@/components/auth/AuthShell";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { TrialStart } from "@/components/trial/TrialStart";
import { ApiError, getSession } from "@/lib/api";
import { LOGIN_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Bắt đầu chơi thử" };

/** /bat-dau: chơi thử Đầu tư giả lập không cần đăng ký (#88). Đã đăng nhập hoặc đang chơi thử thì proxy.ts chuyển
 *  thẳng tới /dau-tu-gia-lap. Máy chủ chưa bật chơi thử (`WYCKOFF_TRIAL`) thì chỉ có link đăng nhập. */
export default async function TrialStartPage() {
  const session = await getSession().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (session instanceof ApiError) return <ErrorPanel title="Không mở được trang Bắt đầu" message={session.message} />;
  if (!session.trial_enabled) {
    return (
      <AuthShell titleId="trial-title" title="Chơi thử đang tạm đóng" lead="Hiện chưa mở chơi thử không cần đăng ký.">
        <Link href={LOGIN_HREF} className={`text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }
  return <TrialStart capital={session.trial_capital} signupOpen={session.signup !== "off"} />;
}
