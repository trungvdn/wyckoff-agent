import { ResumeHeroSkeleton } from "@/components/course/ResumeHero";
import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ trang danh sách khóa học: ô tìm bài, bài đang học dở, dải bài
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải khóa học…" />
      <main aria-busy="true" className="flex flex-col gap-10 sm:gap-14">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <Skeleton className="h-6 w-80 max-w-full" />
            <Skeleton className="h-11 w-full rounded-lg sm:max-w-md" />
          </div>
          <ResumeHeroSkeleton />
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </main>
    </>
  );
}
