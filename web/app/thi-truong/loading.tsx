import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với MarketView: thanh chỉ số, câu kết luận, biểu đồ so sánh và cột mã tác động, dải số bốn ô
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải dữ liệu thị trường…" />
      <main aria-busy="true" className="flex flex-col gap-4 pb-16">
        <div className="-mx-4 -mt-5 flex min-h-[60px] flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 sm:-mx-6 sm:-mt-6 sm:px-6">
          <Skeleton className="mr-auto h-8 w-72" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-40" />
        </div>
        <div className="flex flex-col gap-5 pt-5 sm:pt-8">
          <div className="flex flex-col gap-3">
            <Skeleton className="h-[94px] max-w-[760px] sm:max-wide:h-[85px] wide:h-[107px]" />
            <Skeleton className="h-[112px] max-w-[700px] sm:h-[55px]" />
          </div>
          <Skeleton className="h-9 max-w-[345px] max-sm:h-[100px]" />
          <div className="grid grid-cols-1 gap-8 wide:grid-cols-[minmax(0,1fr)_330px] wide:gap-11">
            <Skeleton className="h-[300px] sm:h-[400px]" />
            <Skeleton className="h-[340px]" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 border-y border-line py-5 sm:max-wide:grid-cols-2 wide:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-32" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
