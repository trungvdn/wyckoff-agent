import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";

// Thay khung chờ của trang Phương pháp Wyckoff (../loading.tsx): trang này không chạy phân tích. Cùng khung `.wy-terminal`
// với FundamentalView để hàng tiêu đề lớn ẩn ngay từ lúc chờ (không nhảy bố cục): thanh mã, hàng tab, bốn thẻ chỉ số.
export default function Loading() {
  return (
    <div aria-busy="true" className={`wy-terminal ${WORKSPACE_FONT_CLASS} flex flex-col gap-3 pb-16`}>
      <SetStatus kind="loading" text="Đang tải…" />
      <Skeleton className="h-[150px] w-full rounded-[10px] sm:h-[112px] min-[1360px]:h-[54px]" />
      <Skeleton className="h-11 w-full max-w-xl rounded-lg" />
      <Skeleton className="h-5 w-2/3 rounded" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[300px] rounded-xl" />)}
      </div>
    </div>
  );
}
