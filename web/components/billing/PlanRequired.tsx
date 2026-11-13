import Link from "next/link";
import { Card, cx } from "@/components/ui/Card";
import { BILLING_HREF } from "@/lib/market";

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

/** Trang hoặc khối cần gói dịch vụ (#36): API trả 403 `plan_required`, `message` ghi gói nào mở được. Không chuyển trang. */
export function PlanRequired({ message, title = "Cần gói dịch vụ", compact = false }: { message: string; title?: string; compact?: boolean }) {
  const link = (
    <Link href={BILLING_HREF} className="inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos hover:bg-pos-hover">
      Xem các gói
    </Link>
  );
  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-fg-2">
        <LockIcon size={16} />
        <span className="min-w-0 flex-1">{message}</span>
        <Link href={BILLING_HREF} className="font-semibold text-pos hover:text-pos-hover">Xem các gói</Link>
      </div>
    );
  }
  return (
    <Card className="items-center py-16 text-center">
      <div role="status" className="flex max-w-xl flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-muted">{LOCK(22)}</span>
        <p className="m-0 text-lg font-semibold">{title}</p>
        <p className="m-0 leading-relaxed text-fg-2">{message}</p>
        <p className="m-0 text-sm text-muted">Dữ liệu đã lưu (nếu có) vẫn được giữ nguyên, có gói là dùng lại được.</p>
        <div className="mt-2">{link}</div>
      </div>
    </Card>
  );
}
