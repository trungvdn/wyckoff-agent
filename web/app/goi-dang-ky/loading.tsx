import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với BillingView
export default function Loading() {
  return (
    <>
      <h1 className="m-0 text-lg font-semibold">Gói dịch vụ</h1>
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <Card><Skeleton className="h-3.5 w-32" /><Skeleton className="h-10 w-2/3" /><Skeleton /></Card>
        <Card>
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
          </div>
        </Card>
        <Card><Skeleton /><Skeleton /><Skeleton /></Card>
      </main>
    </>
  );
}
