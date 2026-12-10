import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với SettingsPanel: thẻ Giao diện (3 lựa chọn) và thẻ Hỗ trợ (một nút gạt).
export default function Loading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4 text-sm">
      <Skeleton className="h-4 w-96 max-w-full" />
      <Card>
        <Skeleton className="h-4 w-20" />
        <div className="grid gap-2 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[66px]" />)}</div>
        <Skeleton className="h-3 w-72 max-w-full" />
        <span className="min-h-5" />
      </Card>
      <Card>
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-11" />
        <Skeleton className="h-3 w-56" />
      </Card>
    </div>
  );
}
