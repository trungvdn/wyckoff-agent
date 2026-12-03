import { Skeleton } from "@/components/ui/Skeleton";

/** Khung giữ chỗ cùng bố cục với Dashboard (tổng quan, biểu đồ + cột Snapshot, thanh tab), hiện ngay khi điều hướng
 *  (app/co-phieu/[symbol]/loading.tsx). */
export function DashboardSkeleton() {
  return (
    <main aria-busy="true" className="wy-terminal flex flex-col gap-4 pb-16 sm:gap-5">
      <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface px-4 py-3.5 sm:px-5">
        <Skeleton className="h-[52px] w-96 max-w-full" />
        <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[72px]" />)}
          </div>
          <Skeleton className="h-40" />
        </div>
      </section>
      <div className="grid grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-[400px] sm:h-[480px] wide:h-[560px]" />
        </section>
        <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <Skeleton className="h-8 w-3/5" />
          <Skeleton />
          <Skeleton />
          <Skeleton className="h-24" />
          <Skeleton className="h-32" />
        </section>
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-64" />
    </main>
  );
}
