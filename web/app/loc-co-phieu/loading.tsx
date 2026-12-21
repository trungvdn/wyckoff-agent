import { SetStatus } from "@/components/layout/StatusContext";
import { ResultsTableSkeleton } from "@/components/screener/ResultsTable";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục, cùng kích thước với ScreenerView: thanh công cụ một hàng, bảng điều kiện 300px (tiêu đề, 5 nhóm,
// nút lưu), thanh kết quả, bảng và chân khung; từ 1081px cao vừa màn hình như trang thật, để lúc dữ liệu về trang không nhảy.
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải kết quả quét…" />
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="m-0 text-xl font-bold tracking-tight whitespace-nowrap text-fg sm:text-2xl">Lọc cổ phiếu</h1>
        <span aria-hidden="true" className="h-6 w-px bg-line max-sm:hidden" />
        <Skeleton className="h-9 w-[300px] max-sm:w-full" />
        <Skeleton className="h-9 w-56 sm:ml-auto" />
      </div>
      <main aria-busy="true" className="flex flex-col gap-4 wide:h-[max(420px,calc(100dvh-16.5rem))] wide:flex-row wide:gap-4">
        <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface max-wide:hidden wide:w-[284px] wide:flex-none min-[1440px]:w-[300px]">
          <div className="flex h-11 items-center border-b border-line px-4"><Skeleton className="h-3.5 w-32" /></div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex h-10 items-center border-b border-line px-4"><Skeleton className="h-3 w-28" /></div>
          ))}
          <div className="flex-1" />
          <div className="border-t border-line p-3"><Skeleton className="h-10 w-full rounded-lg" /></div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface max-sm:border-0 max-sm:bg-transparent">
          <div className="flex min-h-12 items-center gap-3 border-b border-line py-2 sm:px-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-40 rounded-full" />
          </div>
          <div className="min-h-0 flex-1 overflow-hidden"><ResultsTableSkeleton /></div>
          <div className="flex flex-col gap-2.5 sm:hidden">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[120px] w-full rounded-xl" />)}
          </div>
          <div className="flex h-10 items-center border-t border-line px-4 max-sm:hidden"><Skeleton className="h-3.5 w-28" /></div>
        </div>
      </main>
    </>
  );
}
