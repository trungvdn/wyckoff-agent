import { Skeleton } from "@/components/ui/Skeleton";
import { MONTH_FRAME } from "@/lib/market";

const COLS = "grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,1fr)]";

/** Khung chờ của trang Giải tháng (#86): hàng mục, banner cùng dải bốn số, Đường đua cạnh bảng xếp hạng, thưởng và lịch. */
export default function Loading() {
  return (
    <main className={`flex flex-col gap-3 sm:gap-4 ${MONTH_FRAME}`} aria-busy="true" aria-label="Đang tải giải đấu">
      <Skeleton className="my-2 h-6 w-64" />
      <Skeleton className="h-[495px] rounded-[13px] md:h-[343px]" />
      <div className={COLS}>
        <Skeleton className="h-[470px] rounded-xl sm:h-[620px]" />
        <Skeleton className="h-[620px] rounded-xl" />
      </div>
      <div className={COLS}>
        <Skeleton className="h-[170px] rounded-xl sm:h-[140px]" />
        <Skeleton className="h-[125px] rounded-xl sm:h-[140px]" />
      </div>
    </main>
  );
}
