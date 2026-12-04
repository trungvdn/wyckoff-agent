import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Nhãn nổi dưới nút icon của thanh trên cùng: hiện sau 0,5 giây rê chuột (chỉ thiết bị có chuột, biến thể `hover:` của
 *  Tailwind 4) hoặc ngay khi focus bằng bàn phím. Chỉ để nhìn: tên nút nằm ở `aria-label`. Phần tử cha cần
 *  `group relative`. `align="end"`: mép phải thẳng nút, cho nút sát mép phải màn hình. */
export function HoverTip({ children, align = "center" }: { children: ReactNode; align?: "center" | "end" }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute top-full z-50 mt-2 flex items-center gap-1.5 rounded-md border border-line-strong bg-raised px-2 py-1 text-xs font-medium whitespace-nowrap text-fg opacity-0 shadow-lg transition-opacity duration-150",
        "group-hover:opacity-100 group-hover:delay-500 group-focus-visible:opacity-100 group-aria-expanded:hidden",
        align === "end" ? "right-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      {children}
    </span>
  );
}
