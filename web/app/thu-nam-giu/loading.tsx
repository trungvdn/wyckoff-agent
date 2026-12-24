import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Cùng bố cục, cùng chiều cao với HoldingView: hàng nhập, câu kết luận, biểu đồ 400px, đường đi 290px
export default function Loading() {
  return (
    <div aria-busy="true" className="wy-terminal mx-auto flex w-full max-w-[1240px] flex-col gap-6 pb-16">
      <SetStatus kind="loading" text="Đang tải Thử nắm giữ…" />
      <Skeleton className="h-[46px] w-[960px] max-w-full max-md:h-[180px]" />
      <div><Skeleton className="h-[74px] w-[700px] max-w-full max-sm:h-[84px]" /><Skeleton className="mt-1.5 h-10 w-[640px] max-w-full max-sm:h-[60px]" /></div>
      <div className="border-t border-line pt-5"><Skeleton className="mb-4 h-[62px] w-full max-md:h-[158px]" /><Skeleton className="mb-2.5 h-[45px] w-full max-md:h-[161px]" /><Skeleton className="h-[400px] w-full rounded-lg" /></div>
      <div className="grid gap-x-9 gap-y-4 border-t border-line pt-5 md:grid-cols-[minmax(0,1fr)_330px]"><Skeleton className="h-[347px] w-full rounded-lg max-md:h-[390px]" /><Skeleton className="h-[262px] w-full" /></div>
      <div className="border-t border-line pt-5"><Skeleton className="h-[348px] w-full" /></div>
    </div>
  );
}
