import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với AdminShell và trang Tổng quan
export default function Loading() {
  return (
    <div role="status" aria-label="Đang tải trang quản trị" className="flex min-h-dvh bg-bg max-[820px]:flex-col">
      <div className="flex h-dvh w-[236px] flex-none flex-col gap-3 border-r border-line bg-sunken px-5 pt-[18px] max-[820px]:h-[61px] max-[820px]:w-full max-[820px]:flex-row max-[820px]:overflow-hidden max-[820px]:border-r-0 max-[820px]:border-b max-[820px]:py-3">
        {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-7 w-full max-[820px]:h-9 max-[820px]:w-24 max-[820px]:flex-none" />)}
      </div>
      <div className="flex min-w-0 max-w-[1440px] flex-1 flex-col gap-4 px-7 py-4 max-[820px]:px-4">
        <div className="flex h-10 items-center justify-between"><Skeleton className="h-6 w-32" /><Skeleton className="h-10 w-[280px] max-[820px]:hidden" /></div>
        <Skeleton className="h-[410px] rounded-xl" />
        <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-4 max-[1100px]:grid-cols-1"><Skeleton className="h-80 rounded-xl" /><Skeleton className="h-80 rounded-xl" /></div>
      </div>
    </div>
  );
}
