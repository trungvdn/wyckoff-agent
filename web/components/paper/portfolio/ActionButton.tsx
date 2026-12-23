import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Nút của một vị thế (Mua thêm, Bán, Thêm quy tắc): chỉ chữ trên nền trơn, ba nút ngang hàng. */
export function PlainButton({ className, ...rest }: ComponentProps<"button">) {
  return (
    <button type="button" {...rest}
      className={cx("h-11 cursor-pointer rounded-lg bg-line px-2 text-sm font-semibold whitespace-nowrap text-fg transition-colors duration-150 hover:enabled:bg-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:opacity-45 sm:h-10", className)} />
  );
}

/** Màu vòng tròn theo loại việc. Viết đủ tên lớp để Tailwind sinh tiện ích. */
const DISC = { sell: "bg-neg text-on-neg", buy: "bg-pos text-on-pos", near: "bg-event text-bg", plain: "bg-fg text-bg" };
export type DiscTone = keyof typeof DISC;

/** Nút phụ trên một dòng: chữ và biểu tượng trong vòng tròn màu; rê chuột thì hiện nền và vòng tròn trượt nhẹ. */
export function DiscButton({ tone, icon, children, className, ...rest }: ComponentProps<"button"> & { tone: DiscTone; icon: ReactNode }) {
  return (
    <button type="button" {...rest}
      className={cx("group inline-flex h-10 cursor-pointer items-center justify-end gap-2.5 rounded-full pr-1.5 pl-4 text-sm font-semibold whitespace-nowrap text-fg transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos", className)}>
      {children}
      <span aria-hidden="true" className={cx("grid size-7 flex-none place-items-center rounded-full transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none [&_svg]:size-4", DISC[tone])}>{icon}</span>
    </button>
  );
}
