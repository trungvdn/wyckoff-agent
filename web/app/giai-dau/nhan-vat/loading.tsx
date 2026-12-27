import { Skeleton } from "@/components/ui/Skeleton";

/** Khung chờ của Studio nhân vật (#86): sân khấu bên trái, bảng tùy chỉnh bên phải, đúng kích thước khung thật. */
export default function Loading() {
  const box = "flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-line bg-surface";
  return (
    <main className="mx-auto w-full max-w-[640px] lg:max-w-[1200px]" aria-busy="true" aria-label="Đang tải nhân vật">
      <Skeleton className="mb-2.5 h-4 w-44" />
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-5">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-52 sm:h-9 sm:w-60" />
          <Skeleton className="h-4 w-96 max-sm:hidden" />
        </div>
        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>
      <div className="grid gap-3 sm:gap-3.5 lg:grid-cols-2 xl:gap-5">
        <div className={box}>
          <Skeleton className="h-[300px] rounded-none sm:h-auto sm:min-h-[380px] sm:flex-1 lg:min-h-[425px] xl:min-h-[475px]" />
          <div className="grid grid-cols-3 gap-[5px] p-2.5 sm:gap-[9px] sm:p-3.5 xl:p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
        </div>
        <div className={box}>
          <div className="grid gap-2 p-3.5 sm:p-[17px] xl:px-6 xl:py-5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-11 rounded-[7px]" />
          </div>
          <div className="grid flex-1 content-start gap-5 border-t border-line p-3.5 sm:p-[17px] lg:min-h-[390px] xl:px-6">
            <Skeleton className="h-9 w-56" />
            <div className="grid grid-cols-5 gap-[5px] sm:gap-[9px]">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 rounded-[9px] sm:h-32" />)}</div>
            <Skeleton className="h-9 w-72" />
          </div>
          <div className="flex justify-end gap-2 border-t border-line p-3 sm:p-[15px]">{[0, 1].map((i) => <Skeleton key={i} className="h-10 w-28 rounded-lg" />)}</div>
        </div>
      </div>
    </main>
  );
}
