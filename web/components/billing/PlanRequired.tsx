import { cx } from "@/components/ui/Card";
import { PlanGate } from "./PlanGate";

export const PLAN_REQUIRED = "plan_required";

const LOCK = (size: number) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

/** Biểu tượng khóa nhỏ cạnh mục cần gói (#36). */
export function LockIcon({ size = 12, className }: { size?: number; className?: string }) {
  return <span className={cx("inline-flex text-faint", className)}>{LOCK(size)}</span>;
}

/** Trang hoặc khối cần gói dịch vụ (#36): API trả 403 `plan_required`, `message` ghi gói nào mở được. Không chuyển trang.
 *  Chưa mở bán thì hiện "Sắp ra mắt" (PlanGate). */
export function PlanRequired({ message, title = "Cần gói dịch vụ", compact = false }: { message: string; title?: string; compact?: boolean }) {
  return <PlanGate message={message} title={title} compact={compact} />;
}
