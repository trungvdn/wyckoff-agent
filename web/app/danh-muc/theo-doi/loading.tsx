import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { WatchlistBarLoading } from "@/components/watchlist/WatchlistView";

// Khung giữ chỗ cùng bố cục với WatchlistView
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải danh sách theo dõi…" />
      <WatchlistBarLoading />
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <Card><Skeleton /><Skeleton /><Skeleton /><Skeleton /><Skeleton /></Card>
      </main>
    </>
  );
}
