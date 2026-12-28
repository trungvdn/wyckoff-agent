import { Skeleton } from "@/components/ui/Skeleton";

/** Khung chờ của khung Cài đặt: mỗi số trong `rows` là số dòng của một nhóm, cùng chiều cao với dòng thật. Tiêu đề trang do
 *  SettingsShell vẽ nên không nằm ở đây. */
export function SettingsSkeleton({ rows }: { rows: number[] }) {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">Đang tải</span>
      {rows.map((n, i) => (
        <div key={i} aria-hidden="true">
          <Skeleton className="mt-[22px] mb-3 h-6 w-32 md:mt-[30px]" />
          <div className="divide-y divide-line rounded-[15px] border border-line bg-surface px-3.5 md:px-5">
            {Array.from({ length: n }, (_, j) => (
              <div key={j} className="flex h-[54px] items-center justify-between gap-4 md:h-[58px]">
                <Skeleton className="h-4 w-36" /><Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
