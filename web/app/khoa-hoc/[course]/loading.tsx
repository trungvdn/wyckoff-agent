import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ trang một khóa: đầu trang, danh mục chương và các bài
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải khóa học…" />
      <main aria-busy="true" className="flex flex-col gap-8 sm:gap-10">
        <Skeleton className="h-64 rounded-xl wide:h-40" />
        <div className="grid gap-6 wide:grid-cols-[300px_minmax(0,1fr)] wide:gap-12">
          <Skeleton className="h-12 rounded-lg wide:h-80" />
          <Skeleton className="h-[480px] rounded-xl" />
        </div>
      </main>
    </>
  );
}
