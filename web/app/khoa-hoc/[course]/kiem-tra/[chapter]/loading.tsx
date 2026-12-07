import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ bài kiểm tra cuối chương: tiêu đề và thẻ một câu hỏi
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải bài kiểm tra…" />
      <main aria-busy="true" className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <Skeleton className="h-4 w-60 max-w-full" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-[420px] rounded-xl" />
      </main>
    </>
  );
}
