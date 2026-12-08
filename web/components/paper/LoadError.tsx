"use client";

// Thông báo lỗi tải dữ liệu dùng chung cho các khung của Đầu tư giả lập (.claude/rules/web.md, ba trạng thái loading,
// empty, error): một câu tiếng Việt kèm nút Thử lại, không hiện mã lỗi thô, không thay bằng số 0 hay dữ liệu cũ.
import { RotateCw } from "lucide-react";
import { cx } from "@/components/ui/Card";

export function LoadError({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cx("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg", className)}>
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry}
          className="inline-flex min-h-8 flex-none cursor-pointer items-center gap-1.5 rounded-md border border-neg/60 px-2.5 text-xs font-semibold text-neg hover:bg-neg/10">
          <RotateCw aria-hidden="true" className="size-3.5" />
          Thử lại
        </button>
      )}
    </div>
  );
}
