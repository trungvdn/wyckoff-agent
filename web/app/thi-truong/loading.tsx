import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với phần Chỉ số (IndexOverview): cột trái điểm, hàng tab, biểu đồ, bốn số; cột phải độ rộng, đóng góp
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải dữ liệu thị trường…" />
      <main aria-busy="true" className="market-v3 flex flex-col gap-4 pb-16">
        <div className="-mx-4 -mt-5 grid grid-cols-1 border-b border-line sm:-mx-6 sm:-mt-6 min-[961px]:grid-cols-[minmax(0,1fr)_clamp(350px,26vw,448px)]">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-[18px] sm:px-6 sm:py-6">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-14 w-80 max-w-full" />
            <Skeleton className="h-12" />
            <Skeleton className="h-9 w-72 max-w-full" />
            <Skeleton className="h-[330px] sm:h-[clamp(335px,43vh,540px)]" />
            <Skeleton className="h-9 max-w-[560px]" />
            <div className="grid grid-cols-2 gap-4 min-[1151px]:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
          </div>
          <div className="flex min-w-0 flex-col gap-6 border-line px-4 py-6 max-[960px]:border-t sm:px-6 min-[961px]:border-l">
            <Skeleton className="h-52" />
            <Skeleton className="h-[620px]" />
          </div>
        </div>
      </main>
    </>
  );
}
