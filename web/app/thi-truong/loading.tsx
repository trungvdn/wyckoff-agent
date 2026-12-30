import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với phần Chỉ số (IndexOverview): vừa một khung màn hình, biểu đồ tràn ngang, dải ba hình ở dưới
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải dữ liệu thị trường…" />
      <main aria-busy="true" className="market-v3 flex flex-col gap-4 pb-16">
        <div className="-mx-4 -mt-5 grid grid-cols-1 border-b border-line sm:-mx-6 sm:-mt-6 min-[961px]:h-[max(620px,calc(100dvh-104px))] index-short:h-[max(540px,calc(100dvh-104px))] min-[961px]:grid-rows-[minmax(0,1fr)_clamp(132px,20vh,200px)]">
          <div className="flex min-h-0 min-w-0 flex-col gap-3 px-4 py-3 sm:px-6">
            <Skeleton className="h-14 w-[620px] max-w-full shrink-0" />
            <Skeleton className="h-9 shrink-0" />
            <Skeleton className="h-[424px] min-[961px]:h-auto min-[961px]:min-h-0 min-[961px]:flex-1" />
          </div>
          <div className="grid min-w-0 grid-cols-1 border-t border-line bg-sunken min-[961px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.3fr)]">
            {[0, 1, 2].map((i) => <div key={i} className="h-60 min-w-0 px-4 py-3 sm:px-6 min-[961px]:h-full"><Skeleton className="h-full" /></div>)}
          </div>
        </div>
      </main>
    </>
  );
}
