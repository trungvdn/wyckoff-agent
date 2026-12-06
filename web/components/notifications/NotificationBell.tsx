"use client";

// Chuông thông báo (docs/notifications.md): số tin chưa đọc trên nút, bấm mở hộp các nhóm tin (tin mới nhất, số chưa đọc
// của từng nhóm). Bấm một nhóm mở /thong-bao ở nhóm đó và tin mới nhất. Hai kiểu đặt:
// - `top`: nút icon ở vùng tiện ích của thanh trên cùng (layout/TopNav.tsx), hộp thả xuống mép phải; màn hẹp là bảng từ dưới lên.
// - `dock`: dòng "Thông báo" ở đáy dock trái (từ 1280px), hộp mở sang phải dock.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { readAllNotifications } from "@/lib/api";
import { fmtClockOrDate } from "@/lib/format";
import { NOTIFICATIONS_HREF } from "@/lib/market";
import { badgeText, refreshNotifications, useNotificationSummary } from "@/lib/notifications";
import { CategoryIcon } from "./NotificationIcon";

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const BELL = <svg {...ICON}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>;

export function NotificationBell({ variant, tip }: { variant: "top" | "dock"; tip?: (label: string) => ReactNode }) {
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

  useEffect(() => {
    if (!open) return;
    void refreshNotifications();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenOn(null);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpenOn(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const readAll = async () => {
    await readAllNotifications().catch(() => {});
    await refreshNotifications();
  };

  // Nút tròn: góc trên phải. Dock thu gọn: mép trái ở giữa chuông, số dài giãn sang phải, không che chuông
  const badge = (pos: string) => unread > 0 && (
    <span aria-hidden="true" className={cx("absolute grid", pos)}>
      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-neg px-1 font-mono text-[11px] leading-none font-semibold text-on-neg">
        {badgeText(unread)}
      </span>
    </span>
  );

  return (
    <div ref={box} className={cx("relative", variant === "top" ? "" : "max-xl:hidden menu-top:hidden")}>
      {variant === "top" ? (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={label}
          onClick={() => setOpenOn(open ? null : pathname)}
          className={cx(
            "group relative grid size-10 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-pos/60",
            open ? "bg-surface text-fg" : here ? "bg-surface/40 text-fg hover:bg-surface/70" : "text-fg-2 hover:bg-surface/70 hover:text-fg",
          )}
        >
          {BELL}
          {badge("-top-0.5 -right-0.5")}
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
        <>
          <div aria-hidden="true" onClick={() => setOpenOn(null)} className="fixed inset-0 z-50 bg-black/60 xl:hidden" />
          <div
            id={panelId}
            role="dialog"
            aria-label="Thông báo"
            className={cx(
              // Màn hẹp z-50: trên nút Hỗ trợ góc dưới (SupportWidget, z-40)
              "z-40 flex flex-col border border-line-strong bg-surface text-fg shadow-2xl max-xl:z-50",
              "max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:max-h-[85vh] max-xl:overflow-y-auto max-xl:rounded-t-2xl max-xl:pb-4",
              "xl:absolute xl:w-[380px] xl:rounded-xl",
              variant === "top" ? "menu-top:top-full menu-top:right-0 menu-top:mt-2" : "xl:bottom-0 xl:left-full xl:ml-3",
            )}
          >
            <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong xl:hidden" />
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <span className="flex-1 font-semibold">Thông báo</span>
              {unread > 0 && (
                <button type="button" onClick={readAll} className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-muted hover:text-fg max-xl:min-h-10 max-xl:px-2">
                  Đánh dấu đã đọc
                </button>
              )}
              <Link href={NOTIFICATIONS_HREF} className="text-xs font-semibold text-pos hover:text-pos-hover max-xl:inline-flex max-xl:min-h-10 max-xl:items-center max-xl:px-2">
                Xem tất cả ›
              </Link>
            </div>
            {!summary ? (
              <div className="flex flex-col">
                {[0, 1].map((i) => (
                  <div key={i} className="flex gap-3 border-b border-line px-4 py-3 last:border-b-0">
                    <Skeleton className="size-9 flex-none rounded-full" />
                    <span className="flex flex-1 flex-col gap-2 pt-1"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-3 w-full" /></span>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="m-0 list-none p-0">
                {summary.categories.map((g) => (
                  <li key={g.key} className="border-b border-line last:border-b-0">
                    <Link
                      href={`${NOTIFICATIONS_HREF}?nhom=${g.key}${g.latest ? `&tin=${g.latest.id}` : ""}`}
                      className="flex gap-3 px-4 py-3 text-fg transition-colors hover:bg-raised"
                    >
                      <CategoryIcon category={g.key} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{g.label}</span>
                          {g.unread > 0 && (
                            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-neg px-1.5 font-mono text-[11px] font-semibold text-on-neg">
                              {badgeText(g.unread)}
                            </span>
                          )}
                          {g.latest && <span className="ml-auto flex-none font-mono text-2xs text-muted">{fmtClockOrDate(g.latest.created)}</span>}
                        </span>
                        <span className={cx("line-clamp-2 text-xs leading-relaxed", g.latest && !g.latest.read ? "text-fg-2" : "text-muted")}>
                          {g.latest ? g.latest.body : "Chưa có thông báo."}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
