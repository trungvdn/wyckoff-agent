import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { DEMO_SYMBOL } from "@/lib/market";

/** Mã lỗi API khi Phân tích cổ phiếu chỉ mở mã DEMO (WYCKOFF_ANALYSIS_DEMO_ONLY) mà người dùng mở mã khác. */
export const DEMO_ONLY = "demo_only";
/** Câu báo cố định, trùng `DEMO_ONLY_MESSAGE` của API (wyckoff/web/app.py). */
export const DEMO_ONLY_MESSAGE = "Đang đàm phán nguồn dữ liệu, vui lòng thử lại sau!";

/** Trang cổ phiếu của mã khác DEMO khi chỉ mở mã DEMO: câu báo và nút mở mã DEMO cùng mục (`demoHref`). */
export function DemoOnlyPanel({ symbol, demoHref }: { symbol: string; demoHref: string }) {
  return (
    <Card className="items-center py-14 text-center">
      <div role="status" className="flex max-w-xl flex-col items-center gap-3">
        <p className="m-0 text-lg font-semibold">Chưa xem được {symbol}</p>
        <p className="m-0 leading-relaxed text-fg-2">{DEMO_ONLY_MESSAGE}</p>
        <p className="m-0 text-sm text-muted">Trong lúc chờ, bạn xem thử đầy đủ tính năng trên mã {DEMO_SYMBOL} (dữ liệu tổng hợp).</p>
        <Link
          href={demoHref}
          className="mt-1 inline-flex h-11 items-center rounded-lg border border-line bg-sunken px-[18px] font-semibold hover:border-pos hover:text-pos"
        >
          Xem mã {DEMO_SYMBOL}
        </Link>
      </div>
    </Card>
  );
}
