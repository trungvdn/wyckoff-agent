import type { Metadata } from "next";
import { AccountView } from "@/components/account/AccountView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getAccount, getAskQuota, getConsent, getMfa, getSubscription } from "@/lib/api";

export const metadata: Metadata = { title: "Tài khoản" };

/** /tai-khoan (#50): thông tin tài khoản, gói và quyền, bảo mật (hai lớp #78), điều khoản đã đồng ý.
 * `?hai-lop=1`: được chuyển tới vì thao tác cần bật xác thực hai lớp. */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ "hai-lop"?: string | string[] }> }) {
  const prompt = (await searchParams)["hai-lop"] === "1";
  const result = await Promise.all([getAccount(), getSubscription(), getAskQuota(), getConsent(), getMfa()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được thông tin tài khoản";
    return <ErrorPanel title={title} message={result.message} />;
  }
  const [account, sub, quota, consent, mfa] = result;
  return <AccountView account={account} sub={sub} quota={quota} consent={consent} mfa={mfa} mfaPrompt={prompt} />;
}
