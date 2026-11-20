import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với MacroView
export function MacroLoading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải số liệu vĩ mô…" />
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <div className="grid grid-cols-1 gap-3 sm:max-wide:grid-cols-2 wide:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Card key={i}>
              <Skeleton className="w-1/2" />
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-8" />
            </Card>
          ))}
        </div>
        <Card>
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-[320px] sm:h-[380px]" />
        </Card>
      </main>
    </>
  );
}
