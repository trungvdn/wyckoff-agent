// Thành phần dùng chung của trang Hôm nay: kiểu dữ liệu từng khối, thẻ, tiêu đề vùng, trạng thái trống, lỗi, cần gói.
// Một kiểu thẻ cho cả trang (nền surface, viền mảnh, bo 8px, không quầng sáng, không bóng): mức nhấn chỉ khác ở `tone`.
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Lock } from "lucide-react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { PLAN_REQUIRED } from "@/components/billing/PlanRequired";
import { cx } from "@/components/ui/Card";
import { symbolHref } from "@/lib/market";
import type {
  ContestsOverview, CourseOutline, CourseProgress, CourseSummary, MarketOverview, PaperOverview, Portfolio, SavedFilter, ScanData, Watchlist,
} from "@/lib/types";

/** Dữ liệu của một khối, hoặc thông báo lỗi khi API của khối đó không trả được. */
export type Section<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export interface TodayData {
  market: Section<MarketOverview>;
  portfolio: Section<Portfolio>;
  watchlist: Section<Watchlist>;
  scan: Section<{ latest: ScanData; previous: ScanData | null; saved: SavedFilter[] }>;
  paper: Section<PaperOverview>;
  contests: Section<ContestsOverview>;
  course: Section<{ courses: CourseSummary[]; outline: CourseOutline; progress: CourseProgress } | null>;
  /** Tên đăng nhập cho lời chào; null khi chưa bật đăng nhập hoặc không đọc được phiên */
  username: string | null;
}

/** Link dạng nút: `primary` nền xanh (một nút chính mỗi vùng), `ghost` viền mảnh. Cao 44px (vùng chạm tối thiểu). */
export const BUTTON_LINK = {
  primary: "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-pos px-4 text-sm font-semibold whitespace-nowrap text-on-pos transition-colors hover:bg-pos-hover",
  ghost: "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong px-4 text-sm font-semibold whitespace-nowrap text-fg transition-colors hover:border-muted hover:bg-raised",
} as const;

/** Link "xem thêm" ở góc thẻ: chữ nhỏ, mũi tên, vùng chạm 44px. */
export function MoreLink({ href, children, label }: { href: string; children: ReactNode; label?: string }) {
  return (
    <Link href={href} aria-label={label}
      className="-mr-1 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-md px-1 text-[13px] font-medium text-pos hover:text-pos-hover">
      {children}
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

/** Một vùng của trang: tiêu đề h2 nhỏ, màu nhạt (nhóm nội dung, không phải thẻ), mô tả ngắn tùy chọn. */
export function Zone({ id, title, hint, srOnly, children }: { id: string; title: string; hint?: ReactNode; srOnly?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div className={cx("flex flex-wrap items-baseline gap-x-3 gap-y-0.5", srOnly && "sr-only")}>
        <h2 id={id} className="m-0 text-base font-semibold text-fg">{title}</h2>
        {hint && <p className="m-0 text-[13px] text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Thẻ của trang. `tone`: `primary` cho vùng tổng quan (padding rộng hơn), `default` cho phần theo dõi, nghiên cứu,
 * `quiet` cho học tập và trò chơi (nền chìm, ít nhấn hơn). Tiêu đề h3 kèm icon nhạt và phần phụ bên phải (`aside`).
 */
export function TodayCard({ id, title, icon, aside, meta, tone = "default", className, children }: {
  id: string; title: ReactNode; icon?: ReactNode; aside?: ReactNode; meta?: ReactNode;
  tone?: "primary" | "default" | "quiet"; className?: string; children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}
      className={cx(
        "flex min-w-0 flex-col gap-4 rounded-lg border",
        tone === "primary" && "border-line-strong bg-surface p-4 sm:p-6",
        tone === "default" && "border-line bg-surface p-4 sm:p-5",
        tone === "quiet" && "border-line bg-sunken p-4 sm:p-5",
        className,
      )}>
      <header className="-my-1.5 flex items-start justify-between gap-x-3">
        <div className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
          <h3 id={id} className="m-0 flex min-w-0 items-center gap-2 text-[15px] font-semibold text-fg">
            {icon && <span aria-hidden="true" className="flex text-muted">{icon}</span>}
            <span className="min-w-0">{title}</span>
          </h3>
          {meta && <p className="m-0 text-xs text-muted">{meta}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Tiêu đề nhỏ của một phần trong thẻ. */
export function SubHead({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <h4 id={id} className="m-0 text-[13px] font-semibold text-fg-2">{children}</h4>
      {aside && <span className="text-xs text-muted">{aside}</span>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 text-[13px] text-fg-2">{children}</p>;
}

/** Khối cần gói (#36): ổ khóa, một dòng giải thích và link Nâng cấp gói. `bare`: chỉ dòng chữ, cho vùng thứ hai trên
 *  cùng trang (một trang chỉ một link mời nâng cấp cho cùng một nguồn dữ liệu). */
export function PlanNotice({ message, bare }: { message: string; bare?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md bg-sunken px-3 py-2">
      <p className="m-0 flex min-w-0 flex-1 basis-52 items-start gap-2 text-[13px] text-fg-2">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-faint" />
        {message}
      </p>
      {!bare && <UpgradeLink variant="cta">Nâng cấp gói</UpgradeLink>}
    </div>
  );
}

export function Failed({ message, code, bare }: { message: string; code?: string; bare?: boolean }) {
  if (code === PLAN_REQUIRED) return <PlanNotice message={message} bare={bare} />;
  return <p role="alert" className="m-0 text-[13px] text-event">Không tải được: {message}</p>;
}

export function SymbolLink({ symbol, href, label }: { symbol: string; href?: string; label?: string }) {
  return (
    <Link href={href ?? symbolHref(symbol)} aria-label={label}
      className="inline-flex min-h-11 items-center rounded-sm font-mono text-[15px] font-semibold text-fg hover:text-pos sm:min-h-9">
      {symbol}
    </Link>
  );
}

/** Nhãn nhỏ trung tính: nguồn dữ liệu (Nắm giữ, Theo dõi), loại dòng (Giai đoạn, Bộ lọc), cấp độ khóa học. */
export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-5 shrink-0 items-center rounded bg-raised px-1.5 text-[11px] font-medium text-muted">{children}</span>;
}

/** Danh sách có vạch ngăn giữa các dòng. */
export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return <ul aria-label={label} className="m-0 flex list-none flex-col divide-y divide-line p-0">{children}</ul>;
}
