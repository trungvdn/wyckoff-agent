import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountView } from "@/components/account/AccountView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getAccount, getAskQuota, getMfa, getProfile, getSubscription } from "@/lib/api";
import { ACCOUNT_SECURITY_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Tài khoản" };

type Params = { "hai-lop"?: string | string[]; google?: string | string[]; facebook?: string | string[] };

/** /tai-khoan (#50): hồ sơ, gói đang dùng, hạn mức, trạng thái hai lớp.
 *  `?hai-lop=1` (cần bật xác thực hai lớp, #78), `?google=` và `?facebook=` (FastAPI trả kết quả liên kết) chuyển sang
 *  trang Bảo mật, nơi có các mục đó. */
export default async function AccountPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const forward = new URLSearchParams();
  if (params["hai-lop"] === "1") forward.set("hai-lop", "1");
  if (typeof params.google === "string") forward.set("google", params.google);
  if (typeof params.facebook === "string") forward.set("facebook", params.facebook);
  if (forward.size) redirect(`${ACCOUNT_SECURITY_HREF}?${forward.toString()}`);

  const result = await Promise.all([getAccount(), getSubscription(), getAskQuota()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được thông tin tài khoản";
    return <ErrorPanel title={title} message={result.message} />;
  }
  const [account, sub, quota] = result;
  // Hồ sơ hoặc trạng thái hai lớp không đọc được thì vẫn hiện phần còn lại, chỉ ẩn nút sửa và nhóm Bảo mật
  const [profile, mfa] = account.enabled
    ? await Promise.all([getProfile().catch(() => null), getMfa().catch(() => null)])
    : [null, null];
  return <AccountView account={account} sub={sub} quota={quota} profile={profile} mfa={mfa} />;
}
