import { Skeleton } from "@/components/ui/Skeleton";
import { NARROW_FRAME } from "@/lib/market";

/** Khung chờ của trang Giải tháng (#86): giữ đúng chỗ banner giải, bục vinh quang và bảng các mùa đã qua. */
export default function Loading() {
  return (
    <main className={`flex flex-col gap-4 sm:gap-5 ${NARROW_FRAME}`} aria-busy="true" aria-label="Đang tải giải đấu">
      <Skeleton className="h-11 w-64" />
      <div className="game-card flex flex-col gap-5 rounded-2xl p-4 sm:p-6">
        <Skeleton className="h-6 w-28 rounded-full" />
        <Skeleton className="h-9 w-72" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px] rounded-xl" />)}
        </div>
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <div className="game-card grid grid-cols-3 items-end gap-4 rounded-2xl p-4 sm:p-5">
        <Skeleton className="h-44 rounded-t-xl" />
        <Skeleton className="h-60 rounded-t-xl" />
        <Skeleton className="h-36 rounded-t-xl" />
      </div>
    </main>
  );
}
