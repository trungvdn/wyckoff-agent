import { Skeleton } from "@/components/ui/Skeleton";
import { WS_CHART, WS_FOOT, WS_HEAD } from "@/lib/workspaceGrid";
import { WorkspaceSide } from "./ChartFocus";

/** Khung giữ chỗ của trang mã (app/co-phieu/[symbol]/loading.tsx), hiện ngay khi đổi mã / khung trong lúc server phân
 *  tích. Chỉ gồm các ô của Dashboard trong lưới ở layout (thanh mã, biểu đồ, Chẩn đoán, các tab): Watchlist, độ rộng và
 *  trạng thái thu gọn hai cột vẫn là của layout nên không nhảy. Thẻ biểu đồ ở màn rộng cao đúng chiều cao đã đo
 *  (`--chart-h` + `--chart-chrome` của TripleWorkspace), cùng chiều cao Watchlist, nên hàng tab không xê dịch. */
export function DashboardSkeleton() {
  return (
    <>
      <section aria-busy="true" aria-label="Đang tải thanh mã" className={WS_HEAD}>
        <div className="flex flex-col gap-2 rounded-[10px] border border-line bg-surface px-3 py-2 wide:flex-row wide:items-center wide:justify-between wide:py-1.5">
          <Skeleton className="h-10 w-72 max-w-full wide:h-9" />
          <Skeleton className="h-10 w-full wide:h-8 wide:w-[26rem]" />
        </div>
      </section>
      <section aria-busy="true" aria-label="Đang tải biểu đồ" className={WS_CHART}>
        <div className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-surface p-3 wide:h-[calc(var(--chart-h)_+_var(--chart-chrome))]">
          <Skeleton className="h-10 w-2/3 flex-none wide:h-8" />
          <Skeleton className="h-[clamp(320px,calc(100svh-290px),480px)] sm:max-wide:h-[clamp(420px,calc(100svh-300px),560px)] wide:h-auto wide:min-h-0 wide:flex-1" />
          <Skeleton className="h-7 flex-none" />
        </div>
      </section>
      <WorkspaceSide>
        <div aria-busy="true" aria-label="Đang tải Chẩn đoán Wyckoff" className="flex flex-col gap-3 rounded-[10px] border border-line bg-surface p-3">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-20" />
          <Skeleton className="h-36" />
          <Skeleton className="h-10" />
        </div>
      </WorkspaceSide>
      <div aria-busy="true" aria-label="Đang tải các tab phân tích" className={`${WS_FOOT} flex flex-col gap-4`}>
        <Skeleton className="h-11" />
        <Skeleton className="h-64" />
      </div>
    </>
  );
}
