import { Skeleton } from "@/components/ui/Skeleton";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";

/** Khung giữ chỗ cùng bố cục với Dashboard (Wyckoff Workspace: thanh điều khiển; Watchlist | biểu đồ | Chẩn đoán; thanh
 *  tab), hiện ngay khi điều hướng (app/co-phieu/[symbol]/loading.tsx). Thứ tự cột theo màn hình như `TripleWorkspace`. */
export function DashboardSkeleton() {
  return (
    <main aria-busy="true" className={`wy-terminal ${WORKSPACE_FONT_CLASS} flex flex-col gap-3 pb-16`}>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface px-4 py-2.5 sm:px-5">
        <Skeleton className="h-[54px] w-96 max-w-full" />
        <Skeleton className="h-8 w-96 max-w-full" />
      </section>
      <div className="grid grid-cols-1 gap-3 wide:grid-cols-[minmax(0,1fr)_360px] min-[1360px]:grid-cols-[clamp(264px,17vw,320px)_minmax(0,1fr)_360px]">
        <section className="order-3 flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5 wide:col-span-2 min-[1360px]:order-none min-[1360px]:col-span-1">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-7" />
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12" />)}
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-[440px] sm:max-wide:h-[520px] wide:h-[clamp(300px,calc(100dvh_-_480px),620px)]" />
          </section>
          <Skeleton className="h-12" />
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-64" />
    </main>
  );
}
