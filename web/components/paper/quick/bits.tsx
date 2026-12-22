// Mảnh dùng chung của hai popup phân tích nhanh: dòng bằng chứng, điều cần để ý, trạng thái trống, khung chờ.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { QuickNote } from "@/lib/quick";

export const outlineBtn = "inline-flex h-9 cursor-pointer items-center rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold text-fg transition-colors hover:bg-raised max-sm:h-11";

export function Headline({ children }: { children: ReactNode }) {
  return <h3 className="m-0 text-[19px] leading-[1.3] font-semibold tracking-[-0.012em] text-balance text-fg">{children}</h3>;
}

/** `narrow`: cột nhãn hẹp cho popup có nhãn ngắn, để câu trả lời vừa một dòng trên điện thoại */
export function Row({ label, text, narrow, children }: { label: string; text: string; narrow?: boolean; children: ReactNode }) {
  return (
    <div className={cx("grid min-h-[38px] items-center gap-2.5 border-b border-line text-[13px]", narrow ? "grid-cols-[66px_minmax(0,1fr)_auto]" : "grid-cols-[96px_minmax(0,1fr)_auto]")}>
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 py-1 leading-[1.3] text-fg tabular-nums">{text}</dd>
      <dd className="m-0">{children}</dd>
    </div>
  );
}

export function Note({ note, icon }: { note: QuickNote; icon: ReactNode }) {
  return (
    <div className="flex gap-2.5 pt-3 text-[13px] leading-[1.4] text-fg-2 tabular-nums">
      <span aria-hidden="true" className="mt-0.5 flex-none text-notice-warn [&>svg]:size-[15px]">{icon}</span>
      <p className="m-0 min-w-0"><b className="font-semibold text-fg">{note.title}</b> {note.text}</p>
    </div>
  );
}

/** Nút sang trang chi tiết: đảo màu chữ và nền để không lẫn với nút Mua, Bán. */
export function Footer({ href, label, source }: { href: string; label: string; source: string }) {
  return (
    <div className="px-[18px] pt-3 pb-3.5">
      <Link href={href} className="group flex h-[42px] items-center justify-center gap-2 rounded-[10px] bg-fg text-sm font-semibold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos max-sm:h-[46px]">
        {label}
        <ArrowRight aria-hidden="true" className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5" />
      </Link>
      <p className="m-0 mt-2 text-center text-xs text-faint tabular-nums">{source} · Không phải khuyến nghị mua bán</p>
    </div>
  );
}

export function QuickEmpty({ icon, title, text, action, alert }: { icon: ReactNode; title: string; text: ReactNode; action?: ReactNode; alert?: boolean }) {
  return (
    <div role={alert ? "alert" : "status"} className="grid justify-items-center gap-1.5 px-6 pt-9 pb-9 text-center">
      <span aria-hidden="true" className="mb-1.5 text-faint [&>svg]:size-8 [&>svg]:stroke-[1.5]">{icon}</span>
      <p className="m-0 text-base font-semibold text-fg">{title}</p>
      <p className="m-0 max-w-[38ch] text-[13px] leading-relaxed text-muted">{text}</p>
      {action && <div className="mt-2.5">{action}</div>}
    </div>
  );
}

/** Cùng chiều cao với popup đủ dữ liệu nên số về không làm khung giật. */
export function QuickSkeleton() {
  return (
    <div role="status" className="h-[508px] px-[18px] pt-2">
      <span className="sr-only">Đang tải phân tích…</span>
      <Skeleton className="h-[22px] w-[88%]" />
      <Skeleton className="mt-1.5 h-[22px] w-[56%]" />
      <Skeleton className="mt-5 h-[150px]" />
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="mt-4 h-[21px]" />)}
      <Skeleton className="mt-7 h-[42px]" />
    </div>
  );
}
