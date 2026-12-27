import { Skeleton } from "@/components/ui/Skeleton";
import { MONTH_FRAME } from "@/lib/market";

/** Khung chờ của trang một giải nhóm (#102): hàng mục, đầu trang, Đường đua và bảng cạnh Bản tin, Luật giải. */
export default function Loading() {
  return (
    <main className={`flex flex-col gap-3 sm:gap-[17px] ${MONTH_FRAME}`} aria-busy="true" aria-label="Đang tải giải nhóm">
      <Skeleton className="my-2 h-6 w-64" />
      <Skeleton className="h-[137px] rounded-xl lg:h-[107px]" />
      <div className="grid items-start gap-3 sm:gap-[17px] lg:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)] xl:grid-cols-[minmax(0,2fr)_minmax(330px,0.95fr)]">
        <div className="flex flex-col gap-3 sm:gap-[17px]"><Skeleton className="h-[640px] rounded-xl" /><Skeleton className="h-[440px] rounded-xl" /></div>
        <div className="flex flex-col gap-3 sm:gap-[17px]"><Skeleton className="h-[400px] rounded-xl" /><Skeleton className="h-[230px] rounded-xl" /></div>
      </div>
    </main>
  );
}
