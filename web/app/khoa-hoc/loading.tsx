import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ trang danh sách khóa học: thẻ Tiếp tục học và ba thẻ khóa
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải khóa học…" />
      <main aria-busy="true" className="flex flex-col gap-6 sm:gap-8">
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="h-[405px] rounded-2xl sm:h-[234px]" />
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[485px] rounded-xl xl:h-[540px]" />)}
        </div>
      </main>
    </>
  );
}
