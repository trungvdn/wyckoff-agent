// Khung dùng chung cho các phần của trang VN-Index vẽ bằng SVG: phần có tiêu đề là câu kết luận (không đóng khung thẻ),
// hộp số khi rê chuột đặt trong khung biểu đồ, đường nối điểm.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Một phần của trang: tiêu đề nói thẳng kết luận từ số liệu, một câu cách đọc, bộ điều khiển bên phải. Neo cuộn chừa chỗ
 *  cho menu (104px) và thanh chỉ số ghim ở đỉnh. */
export function Band({ id, title, lead, tag, aside, children, className }: {
  id: string; title: ReactNode; lead?: ReactNode; tag?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={cx("flex min-w-0 scroll-mt-20 flex-col gap-5 pt-10 sm:pt-14 xl:scroll-mt-36", className)}>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-2 max-sm:basis-full">
          <h2 id={`${id}-h`} className="m-0 text-[22px] leading-tight font-semibold tracking-tight text-balance text-fg tabular-nums sm:text-[27px]">{title}</h2>
          {(lead || tag) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {lead && <p className="m-0 max-w-[70ch] text-[15px] leading-relaxed text-pretty text-fg-2 tabular-nums">{lead}</p>}
              {tag}
            </div>
          )}
        </div>
        {aside && <div className="flex flex-wrap items-center gap-2.5 max-sm:w-full">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

const TIP_W = 216;

/** Hộp số tại điểm đang xem, đặt tuyệt đối trong khung biểu đồ (cha `relative`), tự lật để không tràn hai mép. */
export function ChartTip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.max(0, Math.min(w - TIP_W, x + 14 + TIP_W > w ? x - TIP_W - 14 : x + 14));
  return (
    <div aria-hidden="true" style={{ left, top: Math.max(0, y), width: TIP_W }}
      className="pointer-events-none absolute z-20 flex flex-col gap-0.5 rounded-lg border border-line-strong bg-raised px-3 py-2 text-[13px] text-fg-2 tabular-nums shadow-lg">
      {children}
    </div>
  );
}

export function TipRow({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return <span className="flex justify-between gap-4"><span>{label}</span><span className={cx("font-semibold text-fg", className)}>{value}</span></span>;
}

export const linePath = (pts: (readonly [number, number])[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
