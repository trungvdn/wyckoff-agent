"use client";

// Các trang con của Thị trường: VN-Index (/thi-truong), Vĩ mô Việt Nam và Thế giới (#83).
// Cùng kiểu gạch chân với tab Đầu tư giả lập (PaperTabs): đường kẻ ngang hết chiều rộng, vạch nhấn 2px trượt theo tab chọn.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { StatusPill } from "@/components/layout/Header";
import { cx } from "@/components/ui/Card";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";
import { useSlidingIndicator } from "@/lib/useSlidingIndicator";

const TABS = [
  { href: MARKET_HREF, label: "VN-Index" },
  { href: MACRO_VN_HREF, label: "Vĩ mô Việt Nam" },
  { href: MACRO_WORLD_HREF, label: "Thế giới" },
];

export function MarketTabs() {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const bar = useSlidingIndicator(nav, "[aria-current=page]", [pathname]);
  return (
    // Tab bên trái, pill trạng thái bên phải cùng một hàng; điện thoại: pill lên trên, tab dưới
    <div className="flex items-center justify-between gap-x-4 border-b border-line max-sm:flex-col-reverse max-sm:items-stretch max-sm:gap-y-2">
      <nav
        ref={nav}
        aria-label="Thị trường"
        data-bar={bar.box?.shown ? "on" : undefined}
        className="relative flex min-w-0 items-center gap-6 overflow-x-auto overflow-y-hidden"
      >
        {TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
            onClick={(e) => onMarketTabClick(e, t.href)}
              aria-current={active ? "page" : undefined}
              className={cx(
                "relative inline-flex h-11 items-center text-sm font-medium whitespace-nowrap transition-colors",
                // Vạch nhấn do thanh trượt vẽ; trước khi đo xong (lần vẽ đầu) thì tab tự kẻ
                active
                  ? "text-fg after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-pos in-data-[bar=on]:after:hidden"
                  : "text-muted hover:text-fg",
              )}
            >
              {t.label}
            </Link>
          );
        })}
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-pos",
            bar.animate && "transition-[transform,width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
            bar.box?.shown ? "opacity-100" : "opacity-0",
          )}
          style={bar.box ? { transform: `translateX(${bar.box.x}px)`, width: bar.box.w } : undefined}
        />
      </nav>
      <StatusPill />
    </div>
  );
}
