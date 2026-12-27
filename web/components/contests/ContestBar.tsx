// Hàng mục của Đấu trí bảng điện, dùng ở Giải tháng (/giai-dau) và các trang Giải nhóm (/giai-dau/nhom..., /giai-dau/vao/<mã>).
import { Trophy, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { CONTESTS_HREF, LEAGUES_HREF } from "@/lib/market";

const tab = "inline-flex h-10 flex-none cursor-pointer items-center gap-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-pos sm:text-[13px]";
export const barLink = cx(tab, "text-muted hover:text-fg");

const TABS = [["month", "Giải tháng", CONTESTS_HREF, Trophy], ["league", "Giải nhóm", LEAGUES_HREF, Users]] as const;

/** `children`: link phụ ở bên phải. Trang Giải tháng không có tiêu đề nào khác nên tên mục là h1 */
export function ContestBar({ active, children }: { active: "month" | "league"; children?: ReactNode }) {
  const Name = active === "month" ? "h1" : "p";
  return (
    <div className="flex h-10 items-center gap-3 sm:gap-6">
      <Name className="m-0 text-base font-semibold whitespace-nowrap max-md:sr-only">Đấu trí bảng điện</Name>
      <span className="h-4 w-px bg-line-strong max-md:hidden" aria-hidden="true" />
      <nav aria-label="Loại giải" className="flex items-center gap-3.5 sm:gap-6">
        {TABS.map(([key, label, href, Icon]) => (
          <Link key={key} href={href} aria-current={key === active ? "page" : undefined} className={key === active ? cx(tab, "text-pos sm:text-sm") : barLink}>
            <Icon className={cx("size-[17px]", key === active ? "max-[365px]:hidden" : "max-md:hidden")} strokeWidth={1.8} aria-hidden="true" />{label}
          </Link>
        ))}
      </nav>
      {children && <div className="ml-auto flex items-center gap-3.5 sm:gap-6">{children}</div>}
    </div>
  );
}
