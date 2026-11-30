"use client";

// Hàng tab chuẩn của mọi trang, lấy theo hàng tab Đầu tư giả lập (#85): chữ trơn, đường kẻ ngang hết chiều rộng, vạch nhấn
// 2px màu `pos` trượt theo tab đang chọn (useSlidingIndicator, 250ms). Hai kiểu tab:
// - Liên kết (`href`): điều hướng giữa các trang con, tab đang chọn có `aria-current="page"` (`nav`).
// - Nút (không `href`): đổi phần hiện trong trang, `role="tab"` + `aria-selected` (`tablist`), mũi tên trái phải chuyển tab.
// `trailing`: phần tử bên phải cùng hàng (ô chọn tài khoản, pill trạng thái...).
import Link from "next/link";
import { useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { useSlidingIndicator } from "@/lib/useSlidingIndicator";

export type UnderlineTab = {
  key: string;
  label: ReactNode;
  active: boolean;
  /** Có `href` thì tab là liên kết. */
  href?: string;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  /** Kiểu nút: `id` của tab và `id` của khung nội dung nó điều khiển (aria-controls). */
  id?: string;
  controls?: string;
  /** Chữ đọc cho trình đọc màn hình khi `label` có thêm số liệu. */
  ariaLabel?: string;
};

const TAB = "relative inline-flex h-11 items-center text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-pos";
// Vạch nhấn của tab đang chọn do thanh trượt vẽ; trước khi thanh đo xong (lần vẽ đầu) thì tab tự kẻ
const ON = "text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:rounded-full after:bg-pos in-data-[bar=on]:after:hidden";
const OFF = "cursor-pointer text-muted hover:text-fg";

export function UnderlineTabs({ label, tabs, trailing, className, tabsClassName = "gap-4 sm:gap-6" }: {
  label: string; tabs: UnderlineTab[]; trailing?: ReactNode; className?: string;
  /** Khoảng cách giữa các tab; trang có nhiều tab và nút bên phải thu hẹp ở màn nhỏ để vừa 375px. */
  tabsClassName?: string;
}) {
  const nav = useRef<HTMLElement>(null);
  const bar = useSlidingIndicator(nav, "[aria-current=page],[aria-selected=true]", [tabs.map((t) => (t.active ? t.key : "")).join("")]);
  const buttons = tabs.every((t) => !t.href);
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step || !buttons) return;
    const all = [...(nav.current?.querySelectorAll<HTMLElement>("[role=tab]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    const next = all[(i + step + all.length) % all.length];
    next.focus();
    next.click();
  };
  return (
    <nav
      ref={nav}
      aria-label={label}
      role={buttons ? "tablist" : undefined}
      data-bar={bar.box?.shown ? "on" : undefined}
      onKeyDown={onKey}
      className={cx("relative flex w-full items-center justify-between gap-4 border-b border-line", className)}
    >
      {/* Wrapper không định vị (không relative) nên offsetParent của tab vẫn là <nav>, thanh trượt đo đúng */}
      <div className={cx("flex min-w-0 items-center", tabsClassName)}>
        {tabs.map((t) => t.href ? (
          <Link key={t.key} href={t.href} onClick={t.onClick} aria-current={t.active ? "page" : undefined} className={cx(TAB, t.active ? ON : OFF)}>
            {t.label}
          </Link>
        ) : (
          <button key={t.key} id={t.id} type="button" role="tab" aria-selected={t.active} aria-controls={t.controls} aria-label={t.ariaLabel}
            tabIndex={t.active ? 0 : -1} onClick={t.onClick} className={cx(TAB, "bg-transparent", t.active ? ON : OFF)}>
            {t.label}
          </button>
        ))}
      </div>
      {trailing}
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute -bottom-px left-0 h-[2px] rounded-full bg-pos",
          bar.animate && "transition-[transform,width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
          bar.box?.shown ? "opacity-100" : "opacity-0",
        )}
        style={bar.box ? { transform: `translateX(${bar.box.x}px)`, width: bar.box.w } : undefined}
      />
    </nav>
  );
}
