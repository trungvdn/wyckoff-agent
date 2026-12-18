import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với tab Tổng quan của MacroVnView: hàng tab, 4 trụ cột, điểm nhấn và sắp công bố, lưới thẻ
export function VnLoading() {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải số liệu vĩ mô…" />
      <main aria-busy="true" className="flex flex-col gap-4 pb-6">
        <div className="flex h-11 items-center gap-6 border-b border-line">
          {["w-18", "w-13", "w-24"].map((w) => <Skeleton key={w} className={`h-4 ${w}`} />)}
        </div>
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[236px]" />)}
        </div>
        <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1fr)_minmax(340px,38%)]">
          <Skeleton className="h-[220px]" />
          <Skeleton className="h-[220px]" />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-[178px]" />)}
        </div>
      </main>
    </>
  );
}
