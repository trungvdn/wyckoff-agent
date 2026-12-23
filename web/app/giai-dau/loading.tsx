import { Skeleton } from "@/components/ui/Skeleton";
import { NARROW_FRAME } from "@/lib/market";

/** Khung chờ của trang Giải tháng (#86): giữ chỗ tiêu đề, Vị trí của bạn, Đường đua (cùng chiều cao biểu đồ), ba áo và bảng. */
export default function Loading() {
  return (
    <main className={`flex flex-col gap-4 sm:gap-5 ${NARROW_FRAME}`} aria-busy="true" aria-label="Đang tải giải đấu">
      <Skeleton className="h-11 w-64" />
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-6 w-28 rounded-full" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-[300px] rounded-2xl wide:h-[118px]" />
      <div className="game-card overflow-hidden rounded-2xl">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5"><Skeleton className="h-12 w-56" /></div>
        <div className="mt-1 h-[340px] p-4 sm:h-[430px] sm:p-5"><Skeleton className="h-full rounded-xl" /></div>
        <div className="border-t border-line bg-sunken px-3 py-2.5 sm:px-5"><Skeleton className="h-11 rounded-full" /></div>
      </div>
      <div className="grid grid-cols-1 gap-3 wide:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[114px] rounded-2xl" />)}
      </div>
      <Skeleton className="h-[600px] rounded-2xl" />
    </main>
  );
}
