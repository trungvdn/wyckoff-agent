"use client";

// Nút chuông thông báo (docs/notifications.md) có số tin chưa đọc; bấm mở popup các tin mới nhất (NotificationPopup). Hai kiểu:
// - `top`: nút icon ở vùng tiện ích của thanh trên cùng (layout/TopNav.tsx), popup thả xuống dưới nút; điện thoại thì popup
//   rộng gần hết màn hình ngay dưới thanh (nút không là mốc định vị, mốc là khung thanh trên cùng ở Sidebar.tsx).
// - `dock`: dòng "Thông báo" ở đáy dock trái (từ 1280px), popup mở sang phải dock.
import { usePathname } from "next/navigation";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { NOTIFICATIONS_HREF } from "@/lib/market";
import { badgeText, useNotificationSummary } from "@/lib/notifications";
import { NotificationPopup } from "./NotificationPopup";

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const BELL = <svg {...ICON}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>;

export function NotificationBell({ variant, settings = true, tip }: {
  variant: "top" | "dock";
  /** Có nút Cài đặt thông báo (người chơi thử chưa có trang này) */
  settings?: boolean;
  tip?: (label: string) => ReactNode;
}) {
  const pathname = usePathname();
  const summary = useNotificationSummary(true);
  const unread = summary?.unread ?? 0;
  // Hộp gắn với trang lúc mở: đổi trang thì tự đóng (như thẻ tài khoản)
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const here = pathname === NOTIFICATIONS_HREF;
  const label = unread ? `Thông báo, ${unread} tin chưa đọc` : "Thông báo";

  const close = useCallback((refocus: boolean) => {
    setOpenOn(null);
    if (refocus) button.current?.focus();
  }, []);

  // Nút vuông: góc trên phải. Dock thu gọn: mép trái ở giữa chuông, số dài giãn sang phải, không che chuông.
  // Vòng sáng lan ra 3 lần khi có tin chưa đọc (không lặp mãi để khỏi rối mắt; tắt khi người dùng giảm chuyển động)
  const badge = (pos: string) => unread > 0 && (
    <span aria-hidden="true" className={cx("absolute grid w-max", pos)}>
      <span className="absolute inset-0 rounded-full bg-neg/70 motion-safe:animate-ping motion-safe:[animation-iteration-count:3] motion-reduce:hidden" />
      <span className="relative grid h-3.5 min-w-3.5 place-items-center rounded-full bg-neg px-1 font-mono text-[10px] leading-none font-semibold text-on-neg tabular-nums ring-2 ring-nav-teal">
        {badgeText(unread)}
      </span>
    </span>
  );

  return (
    <div ref={box} className={cx(variant === "top" ? "sm:relative" : "relative max-xl:hidden menu-top:hidden")}>
      {variant === "top" ? (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={label}
          onClick={() => setOpenOn(open ? null : pathname)}
          className={cx(
            "group relative grid size-10 max-md:size-9 max-md:after:absolute max-md:after:-inset-1 cursor-pointer place-items-center rounded-lg border-0 p-0 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-fg/70",
            open || here ? "bg-nav-chip-hover text-fg" : "bg-transparent text-fg hover:bg-nav-chip-hover",
          )}
        >
          {BELL}
          {badge("top-0.5 left-1/2 ml-0.5")}
          {!open && tip?.("Thông báo")}
        </button>
      ) : (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={label}
          onClick={() => setOpenOn(open ? null : pathname)}
          className={cx(
            "group relative mb-2 flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 text-left text-sm font-medium transition-colors",
            "xl:dock-collapsed:justify-center xl:dock-collapsed:px-0",
            open || here ? "bg-raised text-fg" : "text-fg-2 hover:bg-raised hover:text-fg",
          )}
        >
          <span className="relative grid place-items-center">
            {BELL}
            <span className="hidden xl:dock-collapsed:contents">{badge("-top-2 left-[9px]")}</span>
          </span>
          <span className="flex-1 xl:dock-collapsed:sr-only">Thông báo</span>
          {unread > 0 && (
            <span aria-hidden="true" className="grid h-5 min-w-5 place-items-center rounded-full bg-neg px-1.5 font-mono text-[11px] font-semibold text-on-neg xl:dock-collapsed:hidden">
              {badgeText(unread)}
            </span>
          )}
          {!open && tip?.("Thông báo")}
        </button>
      )}

      {open && (
        <NotificationPopup
          id={panelId}
          anchor={box}
          summary={summary}
          settings={settings}
          onClose={close}
          className={variant === "top"
            ? "max-sm:inset-x-2 max-sm:top-full max-sm:-mt-1 sm:top-full sm:-right-4 sm:mt-2"
            : "xl:bottom-0 xl:left-full xl:ml-3"}
        />
      )}
    </div>
  );
}
