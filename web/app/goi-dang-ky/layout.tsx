import { SettingsFrame } from "@/components/settings/SettingsFrame";

/** Gói dịch vụ và phiếu thu nằm trong khung Cài đặt cùng trang Tài khoản. */
export default function BillingLayout({ children }: { children: React.ReactNode }) {
  return <SettingsFrame>{children}</SettingsFrame>;
}
