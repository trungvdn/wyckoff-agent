import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với AdminView
export default function Loading() {
  return (
    <>
      <h1 className="m-0 text-lg font-semibold">Quản trị</h1>
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Card><Skeleton className="h-3.5 w-32" /><Skeleton /><Skeleton /><Skeleton /></Card>
        <Card><Skeleton /><Skeleton /></Card>
      </main>
    </>
  );
}
