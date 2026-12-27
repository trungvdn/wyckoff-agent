import { SetStatus } from "@/components/layout/StatusContext";
import { Skeleton } from "@/components/ui/Skeleton";

// Cùng bố cục, cùng chiều cao với DividendView: tiêu đề, thanh chọn, hai thẻ, bảng từng năm
export default function Loading() {
  const card = "rounded-2xl border border-line bg-surface p-3.5 sm:p-[22px]";
  return (
    <div aria-busy="true" className="wy-terminal mx-auto flex w-full max-w-[1200px] flex-col gap-4 pb-16">
      <SetStatus kind="loading" text="Đang tải Cổ tức hay gửi tiết kiệm…" />
      <Skeleton className="h-[63px] w-[420px] max-w-full max-sm:h-[129px]" />
      <Skeleton className="h-[106px] w-full rounded-2xl max-xl:h-[152px] max-lg:h-[229px] max-sm:h-[309px]" />
      <div className="grid gap-4 lg:grid-cols-[2.15fr_1fr]">
        <div className={card}><Skeleton className="h-[27px] w-40" /><Skeleton className="my-5 h-[80px] w-full max-xl:h-[70px] max-sm:h-[150px]" /><Skeleton className="h-[286px] w-full rounded-lg" /></div>
        <div className={card}><Skeleton className="h-[480px] w-full max-xl:h-[520px] max-lg:h-[441px] max-sm:h-[499px]" /></div>
      </div>
      <div className={card}><Skeleton className="h-[364px] w-full max-lg:h-[422px] max-sm:h-[480px]" /></div>
      <div className={card}><Skeleton className="h-10 w-full" /></div>
    </div>
  );
}
