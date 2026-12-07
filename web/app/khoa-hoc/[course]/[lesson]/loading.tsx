import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ trang bài học: tiêu đề, công tắc chế độ, danh mục chương và vùng nội dung
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải bài học…" />
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <Skeleton className="h-12 w-96 max-w-full" />
          <Skeleton className="h-[54px] w-full rounded-xl sm:w-80" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-[268px_minmax(0,1fr)]">
          <Skeleton className="h-11 rounded-xl wide:h-96" />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
      </main>
    </>
  );
}
