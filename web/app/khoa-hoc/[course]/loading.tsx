import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ trang mục lục: đầu trang hai cột, lộ trình chương, danh sách chương
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải khóa học…" />
      <main aria-busy="true" className="flex flex-col gap-6 sm:gap-8">
        <div className="grid gap-5 wide:grid-cols-[minmax(0,1fr)_380px] wide:gap-8">
          <Skeleton className="h-52 rounded-xl" />
          <Skeleton className="h-52 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </main>
    </>
  );
}
