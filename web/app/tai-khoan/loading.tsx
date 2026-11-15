import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với AccountView
export default function Loading() {
  return (
    <main aria-busy="true" className="flex max-w-[880px] flex-col gap-4 sm:gap-5">
      <Card><Skeleton className="h-3.5 w-40" /><Skeleton /><Skeleton /></Card>
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
        </div>
      </Card>
      <Card><Skeleton /><Skeleton /></Card>
    </main>
  );
}
