import type { ReactNode } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { cx } from "@/components/ui/Card";

/** Trạng thái rỗng: linh vật (tùy chọn), tiêu đề, một dòng hướng dẫn, nút hành động. `compact` cho kết quả lọc rỗng. */
export function EmptyState({ title, text, action, mascot = true, compact, className }: {
  title: string; text?: ReactNode; action?: ReactNode; mascot?: boolean; compact?: boolean; className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center gap-2 text-center", compact ? "py-6" : "py-10", className)}>
      {mascot && !compact && <MamMascot size="lg" />}
      <p className={cx("m-0 font-semibold text-fg", compact ? "text-sm" : "text-base")}>{title}</p>
      {text && <p className="m-0 max-w-[440px] text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}
