"use client";

// Trang /thong-bao (docs/notifications.md#giao-diện): nhật ký phiên của tài khoản, ba cột.
// - Đầu trang: số chưa đọc, nút đọc hết.
// - Màn rộng (từ 1081px): cột nhóm bên trái, danh sách ở giữa (tìm, Chỉ chưa đọc, sắp xếp; cuộn trong khung cao bằng
//   màn hình, tải thêm khi cuộn gần cuối khung), chi tiết bên phải; ba cột dính khi cuộn. Cột chi tiết luôn giữ chỗ
//   (chưa chọn tin thì hiện gợi ý) để bố cục không nhảy khi mở tin.
// - Màn hẹp: nút nhóm cuộn ngang trên danh sách, cuộn theo trang; chi tiết mở thành ngăn kéo (toàn màn hình trên điện thoại).
// URL giữ nhóm (`?nhom=`) và tin đang mở (`?tin=`) để chuông dẫn thẳng tới tin. Mở một tin thì đánh dấu đã đọc.
import { CheckCheck, MousePointerClick } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { getNotification, readAllNotifications, readNotification } from "@/lib/api";
import { FIGURE_FONT_CLASS } from "@/lib/figureFont";
import { fmtInt } from "@/lib/format";
import { NOTIFICATION_CATEGORIES, categoryLabel, refreshNotifications, useNotificationSummary } from "@/lib/notifications";
import type { NotificationDetail as Detail } from "@/lib/types";
import { NotificationDetail } from "./NotificationDetail";
import { CategoryChips, CategoryNav, Toolbar, unreadOf, type ReadFilter, type SortOrder } from "./NotificationFilters";
import { NotificationList } from "./NotificationList";
import { useNotificationList } from "./useNotificationList";

const WIDE = "(min-width: 1081px)";   // breakpoint `wide` của globals.css

function subscribeWide(fn: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** Màn hẹp (dưới `wide`): chi tiết là ngăn kéo. Server coi là màn rộng. */
function useNarrow() {
  return !useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
}

export function NotificationsView() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const raw = search.get("nhom");
  const category = NOTIFICATION_CATEGORIES.some((c) => c.key === raw) ? raw : null;
  const selected = Number(search.get("tin")) || null;
  const summary = useNotificationSummary(true);
  const narrow = useNarrow();

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ReadFilter>("all");
  const [sort, setSort] = useState<SortOrder>("new");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Có tin mới (id tin mới nhất của nhóm nào đó đổi) thì tải lại trang đầu
  const latestKey = summary ? summary.categories.map((c) => c.latest?.id ?? 0).join(",") : null;
  const list = useNotificationList({ category, q, status, sort }, latestKey);
  const { patch, reload } = list;

  const go = useCallback((nhom: string | null, tin: number | null) => {
    const p = new URLSearchParams();
    if (nhom) p.set("nhom", nhom);
    if (tin) p.set("tin", String(tin));
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname]);

  // Tin đang mở: tải chi tiết, chưa đọc thì đánh dấu đã đọc (đồng bộ server, rồi dòng trong danh sách và chuông)
  useEffect(() => {
    if (!selected) return;
    const ctrl = new AbortController();
    getNotification(selected, ctrl.signal)
      .then(async (d) => {
        setDetail(d);
        setDetailError(null);
        if (!d.read) {
          const done = await readNotification(d.id);
          setDetail(done);
          patch((x) => (x.id === d.id ? { ...x, read: true } : x));
          void refreshNotifications();
        }
      })
      .catch((e: unknown) => {
        if (e instanceof Error && e.name === "AbortError") return;
        setDetail(null);
        setDetailError(e instanceof Error ? e.message : "Không tải được thông báo.");
      });
    return () => ctrl.abort();
  }, [selected, patch]);

  const close = useCallback(() => {
    const id = selected;
    go(category, null);
    // Focus về dòng tin vừa xem (nút Đóng đã biến mất cùng màn chi tiết)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tin="${id}"]`)?.focus());
  }, [selected, category, go]);

  // Ngăn kéo ở màn hẹp: Esc để đóng, Tab chỉ đi vòng trong ngăn kéo, khóa cuộn trang phía sau (khóa trên <html> vì
  // globals.css đặt `html { overflow-y: scroll }`; `scrollbar-gutter: stable` giữ chỗ thanh cuộn nên trang không nhảy)
  const drawer = narrow && selected != null;
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const els = [...panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])")];
      if (els.length === 0) return;
      const first = els[0], last = els[els.length - 1];
      const inside = panel.current.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === panel.current.querySelector("h2"))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = overflow;
    };
  }, [drawer, close]);

  const unread = unreadOf(summary, category);
  const readAll = async () => {
    try {
      const { updated } = await readAllNotifications(category);
      patch((x) => ({ ...x, read: true }));
      if (status === "unread") reload();
      void refreshNotifications();
      setToast({ id: Date.now(), text: `Đã đánh dấu ${fmtInt(updated)} thông báo là đã đọc.` });
    } catch (e) {
      setToast({ id: Date.now(), tone: "error", text: e instanceof Error ? e.message : "Chưa đánh dấu được. Thử lại sau." });
    }
  };

  const filtered = q.trim() !== "" || status !== "all";
  // Nút Xóa bộ lọc biến mất cùng trạng thái "không có kết quả": đưa focus về ô tìm
  const clearFilters = () => {
    setQ("");
    setStatus("all");
    searchRef.current?.focus();
  };
  const shown = selected && detail?.id === selected ? detail : null;

  return (
    <div className={cx(FIGURE_FONT_CLASS, "flex flex-col gap-4")}>
      {/* Tên trang "Thông báo" đã có ở tiêu đề lớn của khung (layout/PageTitle.tsx): h1 chỉ cho trình đọc màn hình */}
      <h1 className="sr-only">Thông báo</h1>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-live="polite" className="m-0 text-base text-fg-2">
          {summary ? (
            unread > 0 ? (
              <>
                <span className="font-semibold text-fg tabular-nums">{fmtInt(unread)}</span> thông báo chưa đọc
                {category && <> trong nhóm {categoryLabel(category)}</>}
              </>
            ) : (
              <span className="inline-flex items-center gap-2">
                <CheckCheck aria-hidden="true" className="size-4 text-muted" />
                Đã đọc hết{category ? ` nhóm ${categoryLabel(category)}` : " thông báo"}
              </span>
            )
          ) : list.error ? null : (
            <Skeleton className="h-5 w-52" />
          )}
        </p>
        {unread > 0 && (
          <Button variant="ghost" onClick={readAll} className="inline-flex !h-11 items-center gap-2 !px-3 !font-medium sm:!h-10">
            <CheckCheck aria-hidden="true" className="size-4" />
            Đánh dấu tất cả đã đọc
          </Button>
        )}
      </div>

      {/* Ba cột cùng chiều cao tối đa bằng màn hình (trừ thanh trên), dính khi cuộn trang */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 wide:grid-cols-[212px_minmax(0,1fr)_330px] min-[1360px]:grid-cols-[220px_minmax(0,1fr)_400px]">
        <aside className="hidden wide:sticky wide:top-4 wide:block menu-top:wide:top-26">
          <CategoryNav summary={summary} category={category} onSelect={(k) => go(k, null)} />
        </aside>

        <section aria-label="Danh sách thông báo"
          className="flex min-w-0 flex-col overflow-clip rounded-xl border border-line bg-surface wide:sticky wide:top-4 wide:max-h-[calc(100dvh-2rem)] menu-top:wide:top-26 menu-top:wide:max-h-[calc(100dvh-7.5rem)]">
          <div className="flex flex-none flex-col gap-3 border-b border-line p-3 sm:p-4">
            <CategoryChips summary={summary} category={category} onSelect={(k) => go(k, null)} />
            <Toolbar q={q} onQuery={setQ} searchRef={searchRef} status={status} onStatus={setStatus} sort={sort} onSort={setSort} />
            {/* Số kết quả chỉ hiện khi đang tìm hay lọc; luôn đọc cho trình đọc màn hình */}
            <p aria-live="polite" className={cx("m-0 text-sm text-fg-2", !filtered && "sr-only")}>
              {list.total != null && (
                <>
                  <span className="font-semibold text-fg tabular-nums">{fmtInt(list.total)}</span> thông báo
                  {status === "unread" && " chưa đọc"}
                  {q.trim() && <> có “{q.trim()}”</>}
                </>
              )}
            </p>
          </div>
          {/* Màn rộng: danh sách cuộn trong khung, tải thêm khi gần cuối khung; màn hẹp cuộn theo trang */}
          <div ref={scroller} className="min-h-0 flex-1 wide:overflow-y-auto wide:overscroll-contain">
            <NotificationList list={list} selected={selected} showCategory={category == null} filtered={filtered}
              unreadOnly={status === "unread" && q.trim() === ""} onOpen={(id) => go(category, id)} onClear={clearFilters}
              scrollRoot={narrow ? null : scroller} />
          </div>
        </section>

        {selected == null ? (
          // Màn rộng: giữ chỗ màn chi tiết để bố cục không nhảy khi mở tin
          <aside aria-label="Chi tiết thông báo"
            className="hidden flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-6 py-14 text-center wide:sticky wide:top-4 wide:flex menu-top:wide:top-26">
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-sunken text-muted">
              <MousePointerClick className="size-5" />
            </span>
            <p className="m-0 text-sm font-semibold text-fg">Chọn một thông báo để xem chi tiết</p>
            <p className="m-0 max-w-xs text-sm text-muted">Số liệu khớp lệnh, lãi lỗ, kết quả giải và nút mở trang liên quan hiện ở đây.</p>
          </aside>
        ) : (
          <>
            {drawer && <div aria-hidden="true" onClick={close} className="fixed inset-0 z-50 bg-black/60" />}
            <aside
              ref={panel}
              aria-label="Chi tiết thông báo"
              {...(drawer ? { role: "dialog", "aria-modal": true } : {})}
              className={cx(
                "min-w-0 bg-surface p-5 [scrollbar-gutter:stable]",
                "wide:sticky wide:top-4 wide:max-h-[calc(100dvh-2rem)] wide:overflow-y-auto wide:rounded-xl wide:border wide:border-line menu-top:wide:top-26 menu-top:wide:max-h-[calc(100dvh-7.5rem)]",
                "max-wide:fixed max-wide:inset-y-0 max-wide:right-0 max-wide:z-50 max-wide:w-full max-wide:overflow-y-auto max-wide:border-l max-wide:border-line max-wide:shadow-2xl max-wide:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-wide:w-[440px] motion-safe:max-wide:animate-dialog-in",
              )}
            >
              {shown ? (
                <NotificationDetail item={shown} onClose={close} focusOnOpen={narrow} />
              ) : detailError ? (
                <div className="flex flex-col items-start gap-3">
                  <p role="alert" className="m-0 text-sm text-neg">{detailError}</p>
                  <Button variant="ghost" onClick={close} className="!h-11 !px-3 !font-medium">Đóng</Button>
                </div>
              ) : (
                <div aria-busy="true" aria-label="Đang tải chi tiết" className="flex flex-col gap-5">
                  <div className="flex items-start gap-3"><Skeleton className="size-11 flex-none !rounded-xl" /><span className="flex flex-1 flex-col gap-2 pt-1"><Skeleton className="h-5 w-48" /><Skeleton className="h-3.5 w-32" /></span></div>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-[76px] w-full !rounded-xl" />
                  <Skeleton className="h-11 w-full !rounded-lg" />
                  <Skeleton className="h-40 w-full" />
                </div>
              )}
            </aside>
          </>
        )}
      </div>
      <Toast toast={toast} />
    </div>
  );
}
