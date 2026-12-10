import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với Hồ sơ & Tổng quan (nằm trong cột nội dung của layout)
export default function Loading() {
  return (
    <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
      <Card className="gap-4">
        <Skeleton className="h-4 w-40" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-16 flex-none rounded-full" />
          <Skeleton className="h-11 flex-1" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[62px]" />)}
        </div>
      </Card>
      <Card className="gap-4">
        <Skeleton className="h-4 w-36" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => <Skeleton key={i} className="h-36" />)}
        </div>
      </Card>
    </main>
  );
}
