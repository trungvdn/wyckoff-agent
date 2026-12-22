import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";

// Khung chờ cùng bố cục với ReadingView: thanh mã, tiêu đề, sáu bước, biểu đồ và khung đọc
export default function Loading() {
  return (
    <div aria-busy="true" className={`wy-terminal ${WORKSPACE_FONT_CLASS} flex flex-col gap-4 pb-16`}>
      <SetStatus kind="loading" text="Đang phân tích…" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-[68px] w-full max-w-xl rounded-lg" />
      <Skeleton className="h-[290px] w-full rounded-[10px] wide:h-[110px]" />
      <div className="grid gap-4 wide:grid-cols-[minmax(0,1fr)_minmax(0,448px)]">
        <Skeleton className="h-[450px] rounded-[10px] min-[700px]:h-[634px]" />
        <Skeleton className="h-[400px] rounded-[10px] wide:h-[640px]" />
      </div>
    </div>
  );
}
