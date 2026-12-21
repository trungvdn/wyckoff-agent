"use client";

// Hàng tab chuẩn của mọi trang, lấy theo hàng tab Đầu tư giả lập (#85): chữ trơn, đường kẻ ngang hết chiều rộng, vạch nhấn
// 2px màu `pos` trượt theo tab đang chọn (useSlidingIndicator, 250ms). Hai kiểu tab:
// - Liên kết (`href`): điều hướng giữa các trang con, tab đang chọn có `aria-current="page"` (`nav`).
// - Nút (không `href`): đổi phần hiện trong trang, `role="tab"` + `aria-selected` (`tablist`), mũi tên trái phải, Home, End chuyển tab.
// `trailing`: phần tử bên phải cùng hàng (ô chọn tài khoản, pill trạng thái...).
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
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

export function UnderlineTabs({ label, tabs, trailing, className, tabsClassName = "gap-4 sm:gap-6", fadeEdges = false, scrollHint = false }: {
  label: string; tabs: UnderlineTab[]; trailing?: ReactNode; className?: string;
  /** Hàng tab cuộn ngang: mép còn tab khuất mờ dần (mask 20px) để báo còn tab bên trái, phải. Mặc định tắt. */
  fadeEdges?: boolean;
  /** Cùng `fadeEdges`: thêm nút mũi tên nhỏ ở mép còn tab khuất, bấm cuộn hàng tab (bàn phím vẫn dùng mũi tên trái phải). */
  scrollHint?: boolean;
  /** Khoảng cách giữa các tab; trang có nhiều tab và nút bên phải thu hẹp ở màn nhỏ để vừa 375px. */
  tabsClassName?: string;
}) {
  const nav = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const activeKey = tabs.map((t) => (t.active ? t.key : "")).join("");
  const bar = useSlidingIndicator(nav, "[aria-current=page],[aria-selected=true]", [activeKey]);
  // Hàng tab cuộn ngang (`overflow-x-auto` ở màn hẹp): thanh trượt đo theo offsetLeft (không tính cuộn) nên trừ scrollLeft,
  // tab đang chọn khuất ngoài khung thì ẩn thanh; đổi tab thì cuộn ngang cho tab đó hiện đủ (không cuộn dọc trang).
  const [view, setView] = useState<{ scroll: number; left: number; width: number } | null>(null);
  useEffect(() => {
    const w = strip.current;
    const a = w?.querySelector<HTMLElement>("[aria-current=page],[aria-selected=true]");
    if (!w || !a || w.scrollWidth <= w.clientWidth) return;
    const left = a.offsetLeft - w.offsetLeft;
    // Lề an toàn ở mép: có nút gợi ý cuộn (28px) và mép mờ (20px) thì chừa 40px để tab đang chọn không nằm dưới nút, vùng mờ
    const pad = scrollHint && fadeEdges ? 40 : 16;
    if (left < w.scrollLeft + pad) w.scrollTo({ left: Math.max(0, left - pad) });
    else if (left + a.offsetWidth > w.scrollLeft + w.clientWidth - pad) w.scrollTo({ left: left + a.offsetWidth - w.clientWidth + pad });
  }, [activeKey, scrollHint, fadeEdges]);
  // mép còn tab khuất: đo lại khi cuộn, đổi cỡ khung
  // `x0`, `x1`: mép trái, phải của hàng tab trong <nav> (đặt nút gợi ý cuộn đúng mép hàng tab, không đè `trailing`)
  const [edges, setEdges] = useState({ l: false, r: false, x0: 0, x1: 0 });
  useEffect(() => {
    const w = strip.current;
    if (!fadeEdges || !w) return;
    const on = () => setEdges((e) => {
      const l = w.scrollLeft > 1, r = w.scrollLeft + w.clientWidth < w.scrollWidth - 1;
      const x0 = w.offsetLeft, x1 = w.offsetLeft + w.clientWidth;
      return e.l === l && e.r === r && e.x0 === x0 && e.x1 === x1 ? e : { l, r, x0, x1 };
    });
    on();
    w.addEventListener("scroll", on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(w);
    return () => { w.removeEventListener("scroll", on); ro.disconnect(); };
  }, [fadeEdges]);
  const mask = fadeEdges && (edges.l || edges.r)
    ? `linear-gradient(to right, ${edges.l ? "transparent, black 20px" : "black"}, ${edges.r ? "black calc(100% - 20px), transparent" : "black"})`
    : undefined;
  const x = bar.box ? bar.box.x - (view?.scroll ?? 0) : 0;
  const inView = !bar.box || !view || (x >= view.left - 1 && x + bar.box.w <= view.left + view.width + 1);
  const buttons = tabs.every((t) => !t.href);
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const edge = e.key === "Home" || e.key === "End";
    if ((!step && !edge) || !buttons) return;
    const all = [...(nav.current?.querySelectorAll<HTMLElement>("[role=tab]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    const next = edge ? all[e.key === "Home" ? 0 : all.length - 1] : all[(i + step + all.length) % all.length];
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
      <div ref={strip} onScroll={(e) => {
        const el = e.currentTarget;
        setView({ scroll: el.scrollLeft, left: el.offsetLeft, width: el.clientWidth });
      }} data-edge-l={edges.l || undefined} data-edge-r={edges.r || undefined}
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
        className={cx("flex min-w-0 items-center", tabsClassName)}>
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
      {scrollHint && fadeEdges && (["l", "r"] as const).map((side) => edges[side] && (
        <button key={side} type="button" tabIndex={-1} aria-hidden="true"
          onClick={() => strip.current?.scrollBy({ left: (side === "r" ? 1 : -1) * strip.current.clientWidth * 0.6 })}
          style={{ left: side === "r" ? edges.x1 - 28 : edges.x0 }}
          className="absolute top-1/2 z-[1] grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line-strong bg-surface text-muted shadow-md hover:text-fg">
          {side === "r" ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
        </button>
      ))}
      {trailing}
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute -bottom-px left-0 h-[2px] rounded-full bg-pos",
          bar.animate && "transition-[transform,width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
          bar.box?.shown && inView ? "opacity-100" : "opacity-0",
        )}
        style={bar.box ? { transform: `translateX(${x}px)`, width: bar.box.w } : undefined}
      />
    </nav>
  );
}
