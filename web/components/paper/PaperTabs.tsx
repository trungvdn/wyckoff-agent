"use client";

// Năm tab của Đầu tư giả lập (#85): Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử. Từ 1280px cột trái cũng có mục con tương ứng.
// Kiểu gạch chân tối giản: đường kẻ ngang hết chiều rộng, vạch nhấn 2px trượt theo tab đang chọn (useSlidingIndicator,
// 250ms). Bấm tab chỉ đổi URL
// tại chỗ (onPaperTabClick), PaperTabShell giữ các tab cùng sống nên không dựng lại biểu đồ.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { cx } from "@/components/ui/Card";
import { PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, paperHref } from "@/lib/market";
import { useSlidingIndicator } from "@/lib/useSlidingIndicator";
import { usePaperAccount } from "./PaperAccount";
import { PaperHeaderControls } from "./PaperHeader";
import { onPaperTabClick } from "./PaperTabShell";

export const PAPER_TABS = [
  { href: PAPER_BOARD_HREF, label: "Bảng giá" },
  { href: PAPER_HREF, label: "Đặt lệnh" },
  { href: PAPER_ORDERS_HREF, label: "Sổ lệnh" },
  { href: PAPER_ASSETS_HREF, label: "Tài sản" },
  { href: PAPER_HISTORY_HREF, label: "Lịch sử" },
];

export function PaperTabs() {
  const pathname = usePathname();
  const account = usePaperAccount();
  const nav = useRef<HTMLElement>(null);
  const bar = useSlidingIndicator(nav, "[aria-current=page]", [pathname]);
  return (
    <nav
      ref={nav}
      aria-label="Đầu tư giả lập"
      data-bar={bar.box?.shown ? "on" : undefined}
      className="relative flex w-full items-center justify-between gap-4 border-b border-line"
    >
      {/* Wrapper không định vị (không relative) nên offsetParent của tab vẫn là <nav>, thanh trượt đo đúng */}
      <div className="flex min-w-0 items-center gap-6">
      {PAPER_TABS.map((t) => {
        const active = pathname === t.href;
        const href = paperHref(t.href, account);
        return (
          <Link
            key={t.href}
            href={href}
            onClick={(e) => onPaperTabClick(e, href)}
            aria-current={active ? "page" : undefined}
            className={cx(
              "relative inline-flex h-11 items-center text-sm font-medium whitespace-nowrap transition-colors",
              // Vạch nhấn của tab đang chọn do thanh trượt vẽ; trước khi thanh đo xong (lần vẽ đầu) thì tab tự kẻ
              active
                ? "text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:rounded-full after:bg-pos in-data-[bar=on]:after:hidden"
                : "text-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        );
      })}
      </div>
      <PaperHeaderControls />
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
