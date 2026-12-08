import { Skeleton } from "@/components/ui/Skeleton";

/** Khung chờ của Studio nhân vật (#86): sân khấu bên trái, bảng tùy chỉnh bên phải, đúng kích thước khung thật. */
export default function Loading() {
  return (
    <main className="flex flex-col gap-4 sm:gap-5" aria-busy="true" aria-label="Đang tải nhân vật">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="game-card flex flex-col gap-3 rounded-2xl p-3 sm:p-4">
          <Skeleton className="h-[400px] rounded-xl" />
          <div className="grid grid-cols-3 gap-2 sm:gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        </div>
        <div className="game-card flex flex-col gap-5 rounded-2xl p-4 sm:p-5">
          <Skeleton className="h-11 rounded-xl" />
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      </div>
    </main>
  );
}
