import { AccountTabs } from "@/components/account/AccountTabs";

/** Trang Tài khoản (#50): tiêu đề và hàng tab chung cho Tổng quan và Thông báo. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-lg font-semibold">Tài khoản</h1>
        <p className="m-0 text-sm text-muted">Thông tin đăng nhập, gói dịch vụ, thông báo và bảo mật ở cùng một chỗ.</p>
      </div>
      <AccountTabs />
      {children}
    </>
  );
}
