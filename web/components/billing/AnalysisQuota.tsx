import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { BILLING_HREF, symbolHref } from "@/lib/market";
import { LockIcon } from "./PlanRequired";

export const VIEW_LIMIT = "view_limit";

/** Dòng nhỏ trên trang cổ phiếu khi hạng có `analysis_max` (bản miễn phí): đã xem mấy mã hôm nay. */
export function AnalysisQuota({ used, limit }: { used: number; limit: number }) {
  const left = Math.max(0, limit - used);
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
      <span className="inline-flex h-6 items-center rounded-full border border-line bg-raised px-2.5 font-medium text-fg-2">
        Đã xem <span className="mx-1 font-mono tabular-nums">{fmtInt(used)}/{fmtInt(limit)}</span> mã hôm nay
      </span>
      <span>{left ? `Còn ${fmtInt(left)} mã mới, mã đã xem mở lại không tính.` : "Đã đủ số mã hôm nay, mã đã xem vẫn mở lại được."}</span>
      <Link href={BILLING_HREF} className="font-semibold text-pos hover:text-pos-hover">Xem các gói</Link>
    </p>
  );
}

/** Trang cổ phiếu khi API trả 403 `view_limit`: lý do, các mã đã xem hôm nay (mở lại không tính) và nút Xem các gói. */
export function ViewLimitPanel({ symbol, message, viewed }: { symbol: string; message: string; viewed: string[] }) {
  return (
    <Card className="items-center py-14 text-center">
      <div role="status" className="flex max-w-xl flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-muted"><LockIcon size={22} className="text-muted" /></span>
        <p className="m-0 text-lg font-semibold">Chưa xem được phân tích {symbol} hôm nay</p>
        <p className="m-0 leading-relaxed text-fg-2">{message}</p>
        {viewed.length > 0 && (
          <div className="flex flex-col items-center gap-2">
            <span className="text-sm text-muted">Mở lại mã đã xem (không tính thêm):</span>
            <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
              {viewed.map((s) => (
                <li key={s}>
                  <Link href={symbolHref(s)} className="inline-flex h-9 items-center rounded-lg border border-line bg-sunken px-3 font-mono text-sm font-semibold hover:border-pos hover:text-pos">{s}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="m-0 text-sm text-muted">Số mã đặt lại lúc 00:00 mỗi ngày.</p>
        <Link href={BILLING_HREF} className="mt-1 inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos hover:bg-pos-hover">
          Xem các gói
        </Link>
      </div>
    </Card>
  );
}
