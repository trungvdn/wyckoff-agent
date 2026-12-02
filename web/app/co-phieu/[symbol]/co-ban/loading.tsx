import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Thay khung chờ của trang Phương pháp Wyckoff (../loading.tsx): trang này không chạy phân tích
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải…" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </>
  );
}
