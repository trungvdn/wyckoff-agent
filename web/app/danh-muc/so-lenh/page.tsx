import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { OrderBookView } from "@/components/portfolio/OrderBookView";
import { Card } from "@/components/ui/Card";
import { ApiError, getDnseTrading } from "@/lib/api";

export const metadata: Metadata = { title: "Sổ lệnh" };

/** /danh-muc/so-lenh: đặt, sửa, hủy lệnh LO qua DNSE (#20). Chỉ admin; máy chủ phải bật WYCKOFF_DNSE_TRADING. */
export default async function OrderBookPage() {
  const status = await getDnseTrading().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (status instanceof ApiError) return <ErrorPanel title="Không tải được trạng thái đặt lệnh" message={status.message} />;
  if (!status.enabled) {
    return (
      <Card className="gap-2">
        <h1 className="m-0 text-lg font-semibold">Sổ lệnh</h1>
        <p className="m-0 text-muted">
          Đặt lệnh qua DNSE chỉ dành cho tài khoản chủ hệ thống và chỉ bật khi máy chủ đặt <code>WYCKOFF_DNSE_TRADING=1</code>.
        </p>
      </Card>
    );
  }
  return <OrderBookView initial={status} />;
}
