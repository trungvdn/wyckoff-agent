import type { Metadata } from "next";
import { BrokerPanel } from "@/components/account/BrokerPanel";
import { SettingRow, SettingsSection } from "@/components/settings/SettingsUi";
import { getSubscription } from "@/lib/api";

export const metadata: Metadata = { title: "Kết nối DNSE" };

/** /tai-khoan/ket-noi: kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md). Tạm chỉ admin (tính năng `broker`):
 *  người dùng khác thấy lời giải thích thay cho thông báo mua gói, vì chưa gói nào mở tính năng này. */
export default async function BrokerPage() {
  const allowed = await getSubscription().then((s) => s.access.features.broker).catch(() => true);
  if (!allowed) {
    return (
      <SettingsSection title="Kết nối DNSE tạm chưa mở" hint="Danh mục ở Nắm giữ vẫn nhập tay được như bình thường.">
        <SettingRow
          title="Hiện chỉ dành cho quản trị viên"
          note="Chúng tôi sẽ mở cho mọi người khi công ty chứng khoán hỗ trợ đăng nhập liên kết an toàn, để bạn không phải nhập API key hay secret."
        />
      </SettingsSection>
    );
  }
  return <BrokerPanel />;
}
