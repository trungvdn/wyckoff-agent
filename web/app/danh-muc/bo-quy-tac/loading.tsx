import { RuleSetsBarLoading } from "@/components/portfolio/RuleSetsView";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với RuleSetsView
export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải bộ quy tắc…" />
      <RuleSetsBarLoading />
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <Card><Skeleton /><Skeleton /><Skeleton /></Card>
      </main>
    </>
  );
}
