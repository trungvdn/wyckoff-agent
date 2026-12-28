import { SettingsFrame } from "@/components/settings/SettingsFrame";

/** Trang Tài khoản (#50): khung Cài đặt có menu trái, tiêu đề và cột nội dung 754px. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <SettingsFrame>{children}</SettingsFrame>;
}
