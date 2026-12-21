import { Skeleton } from "@/components/ui/Skeleton";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";

/** Khung giữ chỗ cùng bố cục với Dashboard (Wyckoff Workspace chart-first 21/12/2026: thanh mã một hàng; Watchlist | biểu
 *  đồ | Chẩn đoán; thanh tab), hiện ngay khi điều hướng (app/co-phieu/[symbol]/loading.tsx). Thứ tự cột và độ rộng theo
 *  màn hình như `TripleWorkspace` khi hai cột bên ở trạng thái mặc định. */
export function DashboardSkeleton() {
  return (
    <main aria-busy="true" className={`wy-terminal ${WORKSPACE_FONT_CLASS} flex flex-col gap-2.5 pb-16`}>
      <section className="flex flex-col gap-2 rounded-[10px] border border-line bg-surface px-3 py-2 wide:flex-row wide:items-center wide:justify-between wide:py-1.5">
        <Skeleton className="h-10 w-72 max-w-full wide:h-9" />
        <Skeleton className="h-10 w-full wide:h-8 wide:w-[26rem]" />
      </section>
      <div className="grid grid-cols-1 gap-3 wide:grid-cols-[40px_minmax(0,1fr)_340px] wide:gap-2.5 min-[1360px]:grid-cols-[clamp(232px,15vw,288px)_minmax(0,1fr)_340px]">
        <section className="order-3 flex flex-col gap-2 rounded-[10px] border border-line bg-surface p-3 wide:order-none wide:max-[1359px]:p-0">
          <div className="contents wide:max-[1359px]:hidden">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-6" />
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-11" />)}
          </div>
        </section>
        <section className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-surface p-3">
          <Skeleton className="h-10 w-2/3 wide:h-8" />
          <Skeleton className="h-[clamp(320px,calc(100svh-290px),480px)] sm:max-wide:h-[clamp(420px,calc(100svh-300px),560px)] wide:h-[clamp(320px,calc(100dvh-330px),760px)]" />
          <Skeleton className="h-7" />
        </section>
        <div className="order-2 flex flex-col gap-3 rounded-[10px] border border-line bg-surface p-3 wide:order-none">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-20" />
          <Skeleton className="h-36" />
          <Skeleton className="h-10" />
        </div>
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-64" />
    </main>
  );
}
