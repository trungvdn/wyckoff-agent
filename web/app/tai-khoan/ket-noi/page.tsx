import type { Metadata } from "next";
import { BrokerPanel } from "@/components/account/BrokerPanel";
import { Card } from "@/components/ui/Card";
import { getSubscription } from "@/lib/api";

export const metadata: Metadata = { title: "Kết nối DNSE" };

/** /tai-khoan/ket-noi: kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md). Tạm chỉ admin (tính năng `broker`):
 *  người dùng khác thấy lời giải thích thay cho thông báo mua gói, vì chưa gói nào mở tính năng này. */
export default async function BrokerPage() {
  const allowed = await getSubscription().then((s) => s.access.features.broker).catch(() => true);
  if (!allowed) {
    return (
      <Card className="gap-2">
        <h2 className="m-0 text-base font-semibold">Kết nối DNSE tạm chưa mở</h2>
        <p className="m-0 leading-relaxed text-fg-2">
          Kết nối tài khoản chứng khoán hiện chỉ dành cho quản trị viên. Chúng tôi sẽ mở cho mọi người khi công ty chứng khoán
          hỗ trợ đăng nhập liên kết an toàn, để bạn không phải nhập API key hay secret.
        </p>
        <p className="m-0 text-sm text-muted">Danh mục ở Nắm giữ vẫn nhập tay được như bình thường.</p>
      </Card>
    );
  }
  return <BrokerPanel />;
}
