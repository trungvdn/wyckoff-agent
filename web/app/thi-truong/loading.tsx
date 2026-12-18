import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với MarketView: đầu trang gọn, dải tổng quan 5 ô, biểu đồ (68%) và nhận định (32%), dải hiệu
// suất 5 ô, bản đồ nhiệt (58%) và tác động chỉ số (42%)
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải dữ liệu thị trường…" />
      <main aria-busy="true" className="flex flex-col gap-3 sm:gap-4">
        <div className="flex min-h-9 flex-wrap items-center gap-3">
          <Skeleton className="mr-auto h-8 w-72" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-40" />
        </div>
        <div className="grid grid-cols-1 gap-5 rounded-xl border border-line bg-surface p-4 sm:p-5 sm:max-wide:grid-cols-2 wide:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className={i === 0 ? "h-10 w-48" : "h-7 w-32"} />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]">
          <div className="rounded-xl border border-line bg-surface p-4">
            <Skeleton className="mb-3 h-8 w-2/3" />
            <Skeleton className="h-[340px] sm:max-wide:h-[400px] wide:h-[440px] min-[1600px]:h-[520px]" />
          </div>
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 sm:p-5">
            <Skeleton className="h-6 w-1/2" /><Skeleton className="h-9" /><Skeleton /><Skeleton /><Skeleton /><Skeleton /><Skeleton />
          </div>
        </div>
        <Skeleton className="h-[97px] rounded-xl" />
        <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
          <Skeleton className="h-[540px] rounded-xl" />
          <Skeleton className="h-[540px] rounded-xl" />
        </div>
      </main>
    </>
  );
}
