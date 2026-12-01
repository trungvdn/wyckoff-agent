import { AccountTabs } from "@/components/account/AccountTabs";
import { getSubscription } from "@/lib/api";

/** Trang Tài khoản (#50): tiêu đề và hàng tab chung cho Tổng quan và Thông báo.
 *  Tab Kết nối DNSE chỉ hiện khi hạng có tính năng `broker` (hiện chỉ admin, #19); không đọc được gói thì vẫn hiện. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const sub = await getSubscription().catch(() => null);
  const broker = sub ? sub.access.features.broker : true;
  // Chưa mở bán (docs/subscription.md#mở-bán): ẩn tab Gói dịch vụ với người dùng thường
  const billing = sub?.sales_open === true;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-lg font-semibold">Tài khoản</h1>
        <p className="m-0 text-sm text-muted">Thông tin đăng nhập, gói dịch vụ, thông báo và bảo mật ở cùng một chỗ.</p>
      </div>
      <AccountTabs broker={broker} billing={billing} />
      {children}
    </>
  );
}
