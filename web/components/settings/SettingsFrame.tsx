import { SettingsShell } from "@/components/settings/SettingsShell";
import { getAccount, getProfile, getSubscription } from "@/lib/api";

/** Khung Cài đặt dùng chung cho /tai-khoan/* và /goi-dang-ky: đọc gói (mục nào được hiện) và hồ sơ (tên, ảnh ở cuối menu).
 *  Kết nối DNSE chỉ hiện khi hạng có tính năng `broker` (hiện chỉ admin, #19); không đọc được gói thì vẫn hiện. Gói dịch vụ
 *  chỉ hiện khi đã mở bán (docs/subscription.md#mở-bán). */
export async function SettingsFrame({ children }: { children: React.ReactNode }) {
  const [sub, account, profile] = await Promise.all([
    getSubscription().catch(() => null), getAccount().catch(() => null), getProfile().catch(() => null),
  ]);
  return (
    <SettingsShell
      broker={sub ? sub.access.features.broker : true}
      billing={sub?.sales_open === true}
      // null: không đọc được tài khoản thì không vẽ dòng tên, tránh báo nhầm "Chưa bật đăng nhập"
      account={account && {
        login: account.enabled ? account.email ?? account.login : null,
        isAdmin: !account.enabled || account.role === "admin",
        canLogout: account.enabled,
      }}
      sub={sub}
      profile={account?.enabled ? profile : null}
    >
      {children}
    </SettingsShell>
  );
}
