import type { Metadata } from "next";
import { SecurityView } from "@/components/account/SecurityView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getAccount, getConsent, getMfa } from "@/lib/api";

export const metadata: Metadata = { title: "Bảo mật" };

/** /tai-khoan/bao-mat: xác thực hai lớp (#78), mật khẩu, liên kết Google (#34), phiên đăng nhập, điều khoản đã đồng ý.
 *  `?hai-lop=1`: được chuyển tới vì thao tác cần bật hai lớp. `?google=`: kết quả liên kết Google. */
export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ "hai-lop"?: string | string[]; google?: string | string[]; facebook?: string | string[] }> }) {
  const params = await searchParams;
  const prompt = params["hai-lop"] === "1";
  const google = typeof params.google === "string" ? params.google : null;
  const facebook = typeof params.facebook === "string" ? params.facebook : null;
  const result = await Promise.all([getAccount(), getConsent(), getMfa()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được thông tin bảo mật";
    return <ErrorPanel title={title} message={result.message} />;
  }
  const [account, consent, mfa] = result;
  return <SecurityView account={account} consent={consent} mfa={mfa} mfaPrompt={prompt} googleResult={google} facebookResult={facebook} />;
}
