import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với TodayView: hàng đầu trang, vùng Tổng quan (thị trường rộng hơn, tài sản), rồi ba vùng
// hai cột cân nhau từ `wide`, mỗi vùng có tiêu đề nhỏ
export default function Loading() {
  return (
    <div className="flex w-full flex-col gap-6 sm:gap-8">
      <SetStatus kind="loading" text="Đang tải…" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 w-72 max-w-full" />
      </div>
      <main aria-busy="true" className="flex w-full flex-col gap-8 sm:gap-10">
        <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] wide:gap-5">
          <Card className="min-h-[340px] sm:p-6">
            <Skeleton className="w-40" />
            <Skeleton className="h-10 w-56" />
            <Skeleton className="h-28 w-full" />
          </Card>
          <Card className="min-h-[340px] sm:p-6">
            <Skeleton className="w-40" />
            <Skeleton className="h-8 w-48" />
            <Skeleton />
          </Card>
        </div>
        {[0, 1, 2].map((zone) => (
          <div key={zone} className="flex flex-col gap-3">
            <Skeleton className="h-5 w-48" />
            <div className="grid grid-cols-1 gap-4 wide:grid-cols-2 wide:gap-5">
              {[0, 1].map((i) => (
                <Card key={i}>
                  <Skeleton className="w-1/3" />
                  <Skeleton className="h-7 w-2/3" />
                  <Skeleton />
                </Card>
              ))}
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}
