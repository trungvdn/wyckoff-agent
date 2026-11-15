import type { Metadata } from "next";
import { AccountView } from "@/components/account/AccountView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getAccount, getAskQuota, getConsent, getSubscription } from "@/lib/api";

export const metadata: Metadata = { title: "Tài khoản" };

/** /tai-khoan (#50): thông tin tài khoản, gói và quyền, bảo mật, điều khoản đã đồng ý. */
export default async function AccountPage() {
  const result = await Promise.all([getAccount(), getSubscription(), getAskQuota(), getConsent()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được thông tin tài khoản";
    return <ErrorPanel title={title} message={result.message} />;
  }
  const [account, sub, quota, consent] = result;
  return <AccountView account={account} sub={sub} quota={quota} consent={consent} />;
}
