import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải tài khoản giả lập…" />
      <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
        <Card><Skeleton /><Skeleton /><Skeleton /></Card>
      </main>
    </>
  );
}
