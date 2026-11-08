import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với TodayView: hai cột, mỗi cột hai khối
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải…" />
      <main aria-busy="true" className="grid grid-cols-1 items-start gap-4 sm:gap-5 wide:grid-cols-2">
        {[0, 1].map((col) => (
          <div key={col} className="flex flex-col gap-4 sm:gap-5">
            {[0, 1].map((i) => (
              <Card key={i}>
                <Skeleton />
                <Skeleton className="h-7 w-2/3" />
                <Skeleton />
              </Card>
            ))}
          </div>
        ))}
      </main>
    </>
  );
}
