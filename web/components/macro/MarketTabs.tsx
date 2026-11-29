"use client";

// Các trang con của Thị trường: VN-Index (/thi-truong), Vĩ mô Việt Nam và Thế giới (#83).
// Dạng viên thuốc có icon: khối sáng trượt theo tab chọn (cùng cơ chế thanh trượt với tab Đầu tư giả lập).
import { ChartLine, Globe, Landmark } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { StatusPill } from "@/components/layout/Header";
import { cx } from "@/components/ui/Card";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";
import { useSlidingIndicator } from "@/lib/useSlidingIndicator";

const TABS = [
  { href: MARKET_HREF, label: "VN-Index", Icon: ChartLine },
  { href: MACRO_VN_HREF, label: "Vĩ mô Việt Nam", Icon: Landmark },
  { href: MACRO_WORLD_HREF, label: "Thế giới", Icon: Globe },
];

export function MarketTabs() {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const bar = useSlidingIndicator(nav, "[aria-current=page]", [pathname]);
  return (
    // Tab bên trái, pill trạng thái bên phải cùng một hàng; điện thoại: pill lên trên, tab dưới
    <div className="flex items-center justify-between gap-x-4 max-sm:flex-col-reverse max-sm:items-stretch max-sm:gap-y-2">
      <nav
        ref={nav}
        aria-label="Thị trường"
        data-bar={bar.box?.shown ? "on" : undefined}
        className="relative flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden"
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
                "relative z-10 my-1 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm whitespace-nowrap transition-colors",
                // Nền tab chọn do khối sáng trượt vẽ; trước khi đo xong (lần vẽ đầu) thì tab tự tô
                active
                  ? "border-pos/30 bg-pos/15 font-semibold text-pos-hover in-data-[bar=on]:border-transparent in-data-[bar=on]:bg-transparent"
                  : "border-transparent font-medium text-muted hover:text-fg",
              )}
            >
              <t.Icon aria-hidden="true" className="size-4" />
              {t.label}
            </Link>
          );
        })}
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute top-1 left-0 h-9 rounded-lg border border-pos/30 bg-pos/15",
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
