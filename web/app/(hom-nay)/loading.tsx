import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục và chiều cao với TodayView: câu kết luận, biểu đồ cạnh khung việc, dải thị trường, bảng mã
export default function Loading() {
  return (
    <div aria-busy="true" className="flex w-full flex-col">
      <SetStatus kind="loading" text="Đang tải…" />
      <div className="flex flex-col gap-4 sm:gap-3">
        <div className="flex h-[68px] items-center sm:h-11"><Skeleton className="h-5 w-80 max-w-full" /></div>
        <Skeleton className="h-[102px] max-w-[900px] sm:h-[44px] wide:h-[52px]" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Skeleton className="h-6 w-[560px] max-w-full" />
          <Skeleton className="h-11 w-[226px]" />
        </div>
      </div>
      <div className="mt-8 grid grid-cols-1 items-start gap-10 sm:mt-10 wide:grid-cols-[minmax(0,1fr)_380px] wide:gap-14">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-[92px] w-72 max-w-full" />
          <Skeleton className="h-[280px] w-full" />
          <Skeleton className="h-11 w-96 max-w-full" />
        </div>
        <Skeleton className="h-[320px] w-full rounded-xl wide:col-start-2 wide:row-start-1" />
        <Skeleton className="h-[400px] w-full" />
      </div>
      <Skeleton className="mt-14 h-8 w-40 sm:mt-16" />
      <Skeleton className="mt-4 h-[240px] w-full" />
    </div>
  );
}
