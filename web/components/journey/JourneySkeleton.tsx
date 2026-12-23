// Khung giữ chỗ trang Hành trình: cùng lưới, cùng chiều cao bậc thang với trang thật để không giật khi có dữ liệu.
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { SPLIT, STAIR_H, STAIR_TOP } from "./layout";

const STEPS = [14, 29, 50, 71, 100];

export function JourneySkeleton() {
  return (
    <main aria-busy="true" aria-label="Đang tải hành trình" className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <p className="m-0 text-2xl font-bold tracking-tight text-fg sm:text-[28px]">Hành trình</p>
        <Skeleton className="h-[45px] w-72 max-w-full" />
      </div>
      <div className={cx(SPLIT, "items-center pb-2")}>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-[68px] xl:h-[98px]" />
          <Skeleton className="h-12" />
          <Skeleton className="h-[98px] sm:h-11 sm:w-60" />
          <Skeleton className="h-24" />
        </div>
        <div>
          <div className={cx("grid grid-cols-[3fr_3fr_3fr_3fr_4fr] items-end gap-0.5", STAIR_H)}>
            {STEPS.map((h) => <div key={h} style={{ height: `${h * STAIR_TOP}%` }}><Skeleton className="h-full rounded-none" /></div>)}
          </div>
          <Skeleton className="mt-3.5 h-5 w-80 max-w-full" />
        </div>
      </div>
      <div className="h-80 bg-surface py-10 shadow-[0_0_0_100vmax_var(--color-surface)] [clip-path:inset(0_-100vmax)]"><Skeleton className="h-full" /></div>
    </main>
  );
}
