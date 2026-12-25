import { SetStatus } from "@/components/layout/StatusContext";
import { HistoryStripSkeleton, STRIP } from "@/components/screener/HistoryStrip";
import { PresetBarSkeleton } from "@/components/screener/PresetBar";
import { ResultsTableSkeleton } from "@/components/screener/ResultsTable";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục, cùng kích thước với ScreenerView: thanh công cụ, 6 bộ lọc có sẵn, phễu (tổng số mã, hai điều
// kiện), dải lịch sử, thanh cách xem, bảng và chân khung; từ 1081px cao vừa màn hình như trang thật, để lúc dữ liệu về trang không nhảy.
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải kết quả quét…" />
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="m-0 text-xl font-bold tracking-tight whitespace-nowrap text-fg sm:text-2xl">Lọc cổ phiếu</h1>
        <Skeleton className="ml-auto h-9 w-72 max-sm:w-40" />
      </div>
      <PresetBarSkeleton />
      <main aria-busy="true" className="flex flex-col gap-4 wide:h-[max(480px,calc(100dvh-19.5rem))] wide:flex-row">
        <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface max-wide:hidden wide:w-[304px] wide:flex-none min-[1360px]:w-[328px]">
          <div className="flex h-11 flex-none items-center border-b border-line px-4"><Skeleton className="h-3.5 w-20" /></div>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-4 pt-3">
            <Skeleton className="h-6 w-full" />
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-2.5 border-t border-line pt-3"><Skeleton className="h-3.5 w-40" /><Skeleton className="h-[52px] w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-3 w-24" /></div>
            ))}
          </div>
          <div className="border-t border-line p-3"><Skeleton className="h-10 w-full rounded-lg" /></div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0">
          <div className={STRIP}>
            <div className="flex flex-none items-center px-4 max-sm:h-[61px] max-sm:border-b max-sm:border-line sm:w-[128px]"><Skeleton className="h-10 w-20" /></div>
            <HistoryStripSkeleton />
          </div>
          <div className="flex h-11 flex-none items-center gap-5 border-b border-line px-4 max-sm:h-[60px]"><Skeleton className="h-8 w-60 max-sm:h-11 max-sm:w-full" /><Skeleton className="h-4 w-64 max-lg:hidden" /></div>
          {/* Hàng điều kiện đang dùng, chỉ có khi phễu ẩn */}
          <div className="flex h-[45px] flex-none items-center gap-1.5 border-b border-line px-4 max-sm:h-[53px] wide:hidden"><Skeleton className="h-7 w-32" /><Skeleton className="h-7 w-28" /></div>
          <div className="min-h-0 flex-1 overflow-hidden"><ResultsTableSkeleton /></div>
          <div className="flex flex-col sm:hidden">
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="flex h-[84px] items-center border-b border-line px-3.5"><Skeleton className="h-12 w-full" /></div>)}
          </div>
          <div className="flex h-9 flex-none items-center border-t border-line px-4"><Skeleton className="h-3 w-64" /></div>
        </div>
      </main>
    </>
  );
}
