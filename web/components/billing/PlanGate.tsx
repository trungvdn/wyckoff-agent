"use client";

// Khối Cần gói dịch vụ (#36). Chưa mở bán cho người dùng thường (docs/subscription.md#mở-bán) thì đổi thành "Sắp ra mắt",
// bỏ lời nhắc mua gói; admin (đã mở bán) thấy khối cũ có nút Xem các gói. Đang tải cờ thì coi như chưa mở: admin hiếm khi
// gặp khối này (có mọi tính năng) nên không đáng giữ chỗ trống.
import { Lock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SoonLabel, UpgradeLink, useSalesOpen } from "./UpgradeLink";

export function PlanGate({ message, title, compact }: { message: string; title: string; compact: boolean }) {
  const open = useSalesOpen() === true;
  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-fg-2">
        <Lock aria-hidden="true" className="size-4 shrink-0 text-faint" />
        <span className="min-w-0 flex-1">{open ? message : "Tính năng này sắp ra mắt."}</span>
        <UpgradeLink />
      </div>
    );
  }
  return (
    <Card className="items-center py-16 text-center">
      <div role="status" className="flex max-w-xl flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-muted"><Lock aria-hidden="true" className="size-[22px]" /></span>
        {open ? (
          <>
            <p className="m-0 text-lg font-semibold">{title}</p>
            <p className="m-0 leading-relaxed text-fg-2">{message}</p>
            <p className="m-0 text-sm text-muted">Dữ liệu đã lưu (nếu có) vẫn được giữ nguyên, có gói là dùng lại được.</p>
            <div className="mt-2"><UpgradeLink variant="button" /></div>
          </>
        ) : (
          <SoonLabel className="text-lg" />
        )}
      </div>
    </Card>
  );
}
