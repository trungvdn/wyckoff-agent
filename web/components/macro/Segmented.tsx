"use client";

// Công tắc nhiều lựa chọn của trang Vĩ mô (#83): khung lõm, nền của mục đang chọn trượt bằng `layoutId` (framer-motion).
// Dùng cho khoảng thời gian, cách xem theo tháng / năm, bộ lọc Lịch công bố và (kiểu liên kết) chọn Việt Nam / Thế giới.
// Mỗi mục là nút `aria-pressed` (hoặc liên kết `aria-current`), chữ nhỏ đều cột; giảm chuyển động thì nền nhảy thẳng.
import { motion, MotionConfig } from "framer-motion";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export type SegmentItem<K extends string> = {
  key: K;
  label: ReactNode;
  /** chữ đọc cho trình đọc màn hình khi nhãn là chữ viết tắt (12T -> 12 tháng) */
  ariaLabel?: string;
  /** có `href` thì mục là liên kết */
  href?: string;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
  /** badge nhỏ sau nhãn (Sắp ra mắt) */
  badge?: string;
};

const ITEM =
  "relative inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-[13px] whitespace-nowrap " +
  "transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-macro sm:h-8";

export function Segmented<K extends string>({ id, label, items, value, onChange, size = "md", className }: {
  /** khóa `layoutId` riêng cho từng công tắc trên trang (hai công tắc không dùng chung nền trượt) */
  id: string;
  label: string;
  items: SegmentItem<K>[];
  value: K;
  onChange?: (k: K) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <div role="group" aria-label={label}
        className={cx("inline-flex min-w-0 items-center gap-0.5 rounded-lg border border-line bg-sunken p-0.5", className)}>
        {items.map((it) => {
          const on = it.key === value;
          const body = (
            <>
              {on && (
                <motion.span layoutId={`seg-${id}`} aria-hidden="true" transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-md border border-line-strong bg-raised shadow-[0_1px_0_0_var(--color-line-strong)]" />
              )}
              <span className="relative">{it.label}</span>
              {it.badge && (
                <span className="relative rounded-full border border-line-strong px-1.5 text-[10px] leading-4 font-medium text-muted">{it.badge}</span>
              )}
            </>
          );
          const cls = cx(ITEM, size === "sm" && "px-2.5", on ? "font-semibold text-fg" : "text-muted hover:text-fg");
          return it.href ? (
            <Link key={it.key} href={it.href} onClick={it.onClick} aria-current={on ? "page" : undefined} className={cls}>{body}</Link>
          ) : (
            <button key={it.key} type="button" aria-pressed={on} aria-label={it.ariaLabel} onClick={() => onChange?.(it.key)} className={cls}>
              {body}
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}
