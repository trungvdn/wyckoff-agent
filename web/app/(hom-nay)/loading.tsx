import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với TodayView: hàng chào, hai cột, mỗi cột ba thẻ (thẻ cuối giãn cho hai cột bằng nhau)
export default function Loading() {
  return (
    <div className="flex w-full flex-col gap-4 sm:gap-5">
      <SetStatus kind="loading" text="Đang tải…" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 w-72 max-w-full" />
      </div>
      <main aria-busy="true" className="grid w-full grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-2">
        {[0, 1].map((col) => (
          <div key={col} className="flex min-w-0 flex-col gap-4 sm:gap-5">
            {[0, 1, 2].map((i) => (
              <Card key={i} className={i === 2 ? "wide:flex-1" : undefined}>
                <Skeleton />
                <Skeleton className="h-7 w-2/3" />
                <Skeleton />
              </Card>
            ))}
          </div>
        ))}
      </main>
    </div>
  );
}
