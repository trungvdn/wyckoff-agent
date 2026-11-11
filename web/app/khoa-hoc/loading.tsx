import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ dùng cho cả mục lục và trang bài học
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải khóa học…" />
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <Card>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </Card>
        <Card>
          <Skeleton className="h-[300px] sm:h-[420px]" />
        </Card>
      </main>
    </>
  );
}
