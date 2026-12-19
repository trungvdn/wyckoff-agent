"use client";

// Chuông thông báo (docs/notifications.md): số tin chưa đọc trên nút, bấm mở hộp các nhóm tin (tin mới nhất, số chưa đọc
// của từng nhóm). Bấm một nhóm mở /thong-bao ở nhóm đó và tin mới nhất. Hai kiểu đặt:
// - `top`: nút icon ở vùng tiện ích của thanh trên cùng (layout/TopNav.tsx), hộp thả xuống mép phải; màn hẹp là bảng từ dưới lên.
// - `dock`: dòng "Thông báo" ở đáy dock trái (từ 1280px), hộp mở sang phải dock.
import { ArrowRight, CheckCheck, ChevronRight, X } from "lucide-react";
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
  const [onlyUnread, setOnlyUnread] = useState(false);
  // Đưa nhóm có tin chưa đọc lên đầu, giữ nguyên thứ tự trong mỗi nhóm.
  const categories = summary?.categories.filter((g) => !onlyUnread || g.unread > 0)
    .sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0));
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

  // Nút vuông: góc trên phải. Dock thu gọn: mép trái ở giữa chuông, số dài giãn sang phải, không che chuông.
  // Vòng sáng lan ra 3 lần khi có tin chưa đọc (không lặp mãi để khỏi rối mắt; tắt khi người dùng giảm chuyển động)
  const badge = (pos: string) => unread > 0 && (
    <span aria-hidden="true" className={cx("absolute grid", pos)}>
      <span className="absolute inset-0 rounded-full bg-neg/70 motion-safe:animate-ping motion-safe:[animation-iteration-count:3] motion-reduce:hidden" />
      <span className="relative grid h-3.5 min-w-3.5 place-items-center rounded-full bg-neg px-1 font-mono text-[10px] leading-none font-semibold text-on-neg tabular-nums ring-2 ring-nav-teal">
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
          onClick={() => { setOnlyUnread(false); setOpenOn(open ? null : pathname); }}
          className={cx(
            "group relative grid size-9 max-md:after:absolute max-md:after:-inset-1 cursor-pointer place-items-center rounded-full border border-nav-edge p-0 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-fg/70",
            open || here ? "bg-nav-chip-hover text-fg" : "bg-nav-chip text-fg hover:bg-nav-chip-hover hover:border-fg/40",
          )}
        >
          {BELL}
          {badge("-top-1 -right-1")}
          {!open && tip?.("Thông báo")}
        </button>
      ) : (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={label}
          onClick={() => { setOnlyUnread(false); setOpenOn(open ? null : pathname); }}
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
            data-nav-panel=""
            role="dialog"
            aria-label="Thông báo"
            className={cx(
              // Màn hẹp z-50: trên nút Hỗ trợ góc dưới (SupportWidget, z-40)
              "z-40 flex flex-col overscroll-contain border border-line-strong bg-surface text-fg shadow-2xl max-xl:z-50",
              "max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:max-h-[85vh] max-xl:overflow-y-auto max-xl:rounded-t-2xl max-xl:pb-[env(safe-area-inset-bottom)] motion-safe:animate-dialog-in",
              "xl:absolute xl:w-[416px] xl:max-h-[calc(100dvh-8rem)] xl:overflow-y-auto xl:rounded-2xl",
              variant === "top" ? "menu-top:top-full menu-top:right-0 menu-top:mt-2" : "xl:bottom-0 xl:left-full xl:ml-3",
            )}
          >
            <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong xl:hidden" />
            <div className="flex items-center gap-1 border-b border-line px-4 py-2 xl:py-3">
              <span className="mr-auto font-semibold">Thông báo</span>
              {unread > 0 && (
                <button type="button" onClick={readAll}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent px-2 text-xs font-medium text-fg-2 transition-colors hover:bg-raised hover:text-fg max-xl:min-h-11">
                  <CheckCheck aria-hidden="true" className="size-3.5" />
                  Đánh dấu đã đọc
                </button>
              )}
              <button type="button" aria-label="Đóng bảng thông báo" onClick={() => { setOpenOn(null); button.current?.focus(); }}
                className="grid size-11 shrink-0 place-items-center rounded-full text-fg-2 hover:bg-raised xl:hidden">
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            {summary && (
              <div role="group" aria-label="Lọc thông báo" className="flex gap-1 px-4 py-2">
                {[false, true].map((filter) => (
                  <button key={String(filter)} type="button" aria-pressed={onlyUnread === filter}
                    onClick={() => setOnlyUnread(filter)}
                    className="min-h-8 cursor-pointer rounded-full px-3 py-1.5 max-xl:min-h-11 text-xs font-semibold text-muted transition-colors hover:bg-raised aria-pressed:bg-pos-soft aria-pressed:text-pos-hover">
                    {filter ? "Chưa đọc" : "Tất cả"}
                    {filter && unread > 0 && <span className="ml-1.5 tabular-nums">{badgeText(unread)}</span>}
                  </button>
                ))}
              </div>
            )}
            {!summary ? (
              <div aria-busy="true" aria-label="Đang tải thông báo" className="flex flex-col">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3 border-b border-line px-4 py-3 last:border-b-0">
                    <Skeleton className="size-9 flex-none !rounded-full" />
                    <span className="flex flex-1 flex-col gap-2 pt-1"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-3 w-full" /></span>
                  </div>
                ))}
              </div>
            ) : (
              <ul aria-label="Nhóm thông báo" className="m-0 list-none divide-y divide-line p-0">
                {onlyUnread && !categories?.length && (
                  <li className="flex flex-col items-center gap-2 py-8 text-sm text-fg-2">
                    <CheckCheck aria-hidden="true" className="size-6 text-pos-hover" />
                    Bạn đã đọc hết thông báo.
                  </li>
                )}
                {categories?.map((g) => {
                  const fresh = g.latest != null && !g.latest.read;
                  return (
                    <li key={g.key}>
                      <Link
                        href={`${NOTIFICATIONS_HREF}?nhom=${g.key}${g.latest ? `&tin=${g.latest.id}` : ""}`}
                        className={cx("relative flex gap-3 px-4 py-3 text-fg transition-colors hover:bg-raised focus-visible:-outline-offset-2",
                          !g.latest && "items-center py-2", g.unread > 0 && "bg-attn-soft")}
                      >
                        {g.unread > 0 && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-attn" />}
                        <CategoryIcon category={g.key} />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-semibold text-fg-2">{g.label}</span>
                            {g.unread > 0 && (
                              <span className="grid h-[18px] min-w-[18px] place-items-center rounded-md bg-attn px-1.5 text-xs font-semibold text-on-attn tabular-nums">
                                <span className="sr-only">, </span>{badgeText(g.unread)}<span className="sr-only"> chưa đọc</span>
                              </span>
                            )}
                            {g.latest && <time dateTime={g.latest.created} className="ml-auto flex-none text-xs text-muted tabular-nums">{fmtClockOrDate(g.latest.created)}</time>}
                          </span>
                          {g.latest && (
                            <>
                              <span className={cx("truncate text-sm", fresh ? "font-semibold text-fg" : "font-medium text-fg-2")}>{g.latest.title}</span>
                              <span className={cx("line-clamp-2 text-xs leading-relaxed", fresh ? "text-fg-2" : "text-muted")}>{g.latest.body}</span>
                            </>
                          )}
                        </span>
                        {!g.latest && <ChevronRight aria-hidden="true" className="size-4 text-muted" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link href={NOTIFICATIONS_HREF}
              className="flex min-h-11 items-center justify-center gap-1.5 border-t border-line px-4 text-sm font-semibold text-attn transition-colors hover:bg-raised focus-visible:-outline-offset-2 xl:rounded-b-xl">
              Xem tất cả thông báo
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
