import css from "@/components/holding/Holding.module.css";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Cùng khung, cùng chiều cao với HoldingView: tiêu đề, hàng nhập, khung kết quả, biểu đồ và ngưỡng lỗ, diễn biến
export default function Loading() {
  return (
    <div aria-busy="true" className={css.page}>
      <SetStatus kind="loading" text="Đang tải Thử nắm giữ…" />
      <div className={css.title}><h1>Thử nắm giữ</h1><Skeleton className="mt-[5px] h-[19px] w-[490px] max-w-full" /></div>
      <div className={css.controls}>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 w-full rounded-lg max-[1160px]:h-[69px]" />)}</div>
      <Skeleton className="mb-[18px] h-[267px] w-full rounded-2xl max-[700px]:mb-3.5 max-[700px]:h-[328px]" />
      <div className={css.grid}>
        <section className={css.panel}><Skeleton className="h-[34px] w-full" /><Skeleton className="mt-10 h-[320px] w-full" /><Skeleton className="mt-3.5 h-5 w-full" /></section>
        <section className={cx(css.panel, css.risk)}><Skeleton className="h-[410px] w-full" /></section>
      </div>
      <section className={css.panel}><Skeleton className="h-[280px] w-full" /></section>
    </div>
  );
}
