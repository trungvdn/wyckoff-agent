import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Cùng bố cục, cùng chiều cao với OverviewView: câu tóm tắt, bản đồ 516px, hai cột danh sách, biểu đồ tỷ lệ, bảng ngành
export default function Loading() {
  return (
    <main aria-busy="true" className="wy-terminal flex flex-col gap-5 pb-16">
      <SetStatus kind="loading" text="Đang tải Toàn cảnh Wyckoff…" />
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0 max-sm:w-full"><Skeleton className="h-9 w-[560px] max-w-full max-sm:h-[62px]" /><Skeleton className="mt-1.5 h-5 w-[480px] max-w-full max-sm:h-[60px]" /></div>
        <Skeleton className="h-[46px] w-[270px]" />
      </div>
      <Skeleton className="h-[612px] w-full rounded-lg max-lg:h-[1180px]" />
      <div className="grid gap-x-10 gap-y-8 border-t border-line pt-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        {[0, 1].map((k) => <div key={k} className="flex flex-col gap-2"><Skeleton className="h-6 w-60" />{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>)}
      </div>
      <div className="flex flex-col gap-2 border-t border-line pt-5"><Skeleton className="h-6 w-[460px] max-w-full" /><Skeleton className="h-5 w-[560px] max-w-full" /><Skeleton className="h-[380px] w-full" /></div>
      <div className="flex flex-col gap-2 border-t border-line pt-5"><Skeleton className="h-6 w-48" />{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
    </main>
  );
}
