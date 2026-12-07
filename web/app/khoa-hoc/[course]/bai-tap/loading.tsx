import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ trang bài tập: tiêu đề và danh sách đề (dùng chung cho trang làm bài)
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải bài tập…" />
      <main aria-busy="true" className="flex flex-col gap-4">
        <Skeleton className="h-4 w-60 max-w-full" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-96 rounded-xl" />
      </main>
    </>
  );
}
