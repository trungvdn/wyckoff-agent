import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";
import type { MacroRegion } from "@/lib/types";
import { MacroHeader } from "./MacroHeader";

/** Khung giữ chỗ cùng bố cục với Tổng quan vĩ mô: đầu trang thật (chuyển khu vực được ngay), màn đầu, bảng chỉ số kèm khung
 *  diễn biến. */
export function MacroLoading({ region }: { region: MacroRegion }) {
  return (
    <>
      <SetStatus kind="loading" text="Đang tải số liệu vĩ mô…" />
      <main aria-busy="true" className="flex flex-col gap-4 pb-6">
        <MacroHeader region={region} pending />
        <div className="mt-6 flex flex-col gap-14">
          <div className="grid grid-cols-1 items-center gap-x-12 gap-y-8 wide:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
            <div className="flex flex-col gap-4">
              <Skeleton className="h-10 w-11/12" /><Skeleton className="h-10 w-2/3" />
              <Skeleton className="mt-2 h-5 w-full" /><Skeleton className="h-5 w-10/12" />
            </div>
            <Skeleton className="h-[516px] rounded-xl max-sm:h-[480px]" />
          </div>
          <div className="grid grid-cols-1 gap-10 wide:grid-cols-[minmax(0,1fr)_minmax(320px,26rem)]">
            <div className="flex flex-col gap-3">
              <Skeleton className="mb-3 h-6 w-48" />
              {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10" />)}
            </div>
            <Skeleton className="h-[420px] rounded-xl max-wide:hidden" />
          </div>
        </div>
      </main>
    </>
  );
}
