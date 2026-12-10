import { AccountTabs } from "@/components/account/AccountTabs";
import { getSubscription } from "@/lib/api";
import { ACCOUNT_FRAME } from "@/lib/market";

/** Trang Tài khoản (#50): tiêu đề, rồi hai cột từ 768px (menu dọc 3/12 bên trái, nội dung 9/12 bên phải, khung
 *  `max-w-5xl` giữa trang); màn hẹp menu thành hàng tab ngang trên nội dung.
 *  Mục Kết nối DNSE chỉ hiện khi hạng có tính năng `broker` (hiện chỉ admin, #19); không đọc được gói thì vẫn hiện. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const sub = await getSubscription().catch(() => null);
  const broker = sub ? sub.access.features.broker : true;
  // Chưa mở bán (docs/subscription.md#mở-bán): ẩn mục Gói dịch vụ với người dùng thường
  const billing = sub?.sales_open === true;
  return (
    // Tiêu đề "Tài khoản" do PageTitle của layout gốc vẽ, cùng khung ACCOUNT_FRAME nên thẳng mép với menu dọc
    <div className={ACCOUNT_FRAME}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-8">
        <div className="md:col-span-3">
          <AccountTabs broker={broker} billing={billing} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 md:col-span-9">{children}</div>
      </div>
    </div>
  );
}
