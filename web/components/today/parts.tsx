// Thành phần dùng chung của trang Hôm nay. Trang không xếp thẻ: các vùng ngăn nhau bằng khoảng trắng và đường kẻ, tiêu đề là
// câu nói thẳng số liệu; chỉ khung Cần bạn xem có nền riêng.
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PLAN_REQUIRED } from "@/components/billing/PlanRequired";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { cx } from "@/components/ui/Card";

/** Link dạng nút: `primary` nền xanh (một nút chính mỗi vùng), `ghost` viền mảnh. Cao 44px (vùng chạm tối thiểu). */
export const BUTTON_LINK = {
  primary: "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold whitespace-nowrap text-on-pos transition-colors hover:bg-pos-hover",
  ghost: "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong px-5 text-sm font-semibold whitespace-nowrap text-fg transition-colors hover:border-muted hover:bg-raised",
} as const;

export function MoreLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("group inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-fg-2 transition-colors hover:text-fg", className)}>
      {children}
      <ChevronRight aria-hidden="true" className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
    </Link>
  );
}

/** Một vùng của trang: tiêu đề, câu dẫn và phần điều khiển bên phải. */
export function Zone({ id, title, lead, aside, className, children }: {
  id: string; title: ReactNode; lead?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cx("flex min-w-0 flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={id} className="m-0 text-xl leading-tight font-semibold tracking-tight text-balance text-fg sm:text-[22px]">{title}</h2>
          {lead && <p className="m-0 max-w-[68ch] text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">{lead}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Phần không tải được: thiếu gói thì mời nâng cấp, lỗi khác thì báo và cho tải lại. */
export function PartError({ detail, code, onRetry, className }: { detail: string; code: string | null; onRetry: () => void; className?: string }) {
  const plan = code === PLAN_REQUIRED;
  return (
    <div role={plan ? undefined : "alert"} className={cx("flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-2", className)}>
      <p className="m-0">{detail}</p>
      {plan ? <UpgradeLink variant="cta">Xem các gói</UpgradeLink>
        : <button type="button" onClick={onRetry} className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg">Tải lại</button>}
    </div>
  );
}
