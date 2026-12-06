"use client";

// Trang /thong-bao (docs/notifications.md#giao-diện): trung tâm thông báo ba vùng.
// - Màn rộng (từ 1081px): cột nhóm, danh sách tin (tìm, lọc đã đọc, sắp xếp, tải thêm khi cuộn), màn chi tiết bên phải
//   dính khi cuộn; chưa chọn tin thì danh sách chiếm cả phần còn lại.
// - Màn hẹp: nhóm thành ô thả xuống trong thanh lọc; chi tiết mở thành ngăn kéo (toàn màn hình trên điện thoại).
// URL giữ nhóm (`?nhom=`) và tin đang mở (`?tin=`) để chuông dẫn thẳng tới tin. Mở một tin thì đánh dấu đã đọc.
import { CheckCheck } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { getNotification, readAllNotifications, readNotification } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { NOTIFICATION_CATEGORIES, categoryLabel, refreshNotifications, useNotificationSummary } from "@/lib/notifications";
import type { NotificationDetail as Detail } from "@/lib/types";
import { NotificationDetail } from "./NotificationDetail";
import { CategoryNav, Toolbar, unreadOf, type ReadFilter, type SortOrder } from "./NotificationFilters";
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
      setToast({ id: Date.now(), text: e instanceof Error ? e.message : "Chưa đánh dấu được. Thử lại sau." });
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
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-xl font-semibold">Thông báo</h1>
          <p className="m-0 text-sm text-muted">Theo dõi các hoạt động và cập nhật tài khoản đầu tư.</p>
        </div>
        <div className="ml-auto flex items-center gap-3 max-sm:basis-full max-sm:justify-between">
          {summary && (
            <span className="text-sm text-muted">
              {unread > 0
                ? <><span className="font-mono font-semibold text-fg tabular-nums">{fmtInt(unread)}</span> chưa đọc{category ? ` · ${categoryLabel(category)}` : ""}</>
                : "Đã đọc hết"}
            </span>
          )}
          {unread > 0 && (
            <button type="button" onClick={readAll}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-transparent px-3 text-sm font-medium whitespace-nowrap text-fg transition-colors hover:border-muted max-wide:h-10">
              <CheckCheck aria-hidden="true" className="size-4 text-pos" />
              Đánh dấu tất cả đã đọc
            </button>
          )}
        </div>
      </header>

      <div className={cx("grid items-start gap-5",
        // Chi tiết 340px, rộng 400px từ 1360px để danh sách đủ chỗ cho thanh lọc một hàng
        selected ? "wide:grid-cols-[220px_minmax(0,1fr)_340px] min-[1360px]:grid-cols-[220px_minmax(0,1fr)_400px]" : "wide:grid-cols-[220px_minmax(0,1fr)]")}>
        <aside className="hidden wide:sticky wide:top-4 wide:block menu-top:wide:top-26">
          <CategoryNav summary={summary} category={category} onSelect={(k) => go(k, null)} />
        </aside>

        <section aria-label="Danh sách thông báo" className="min-w-0 overflow-clip rounded-xl border border-line bg-surface">
          <div className="flex flex-col gap-2 border-b border-line p-3">
            <Toolbar summary={summary} category={category} onCategory={(k) => go(k, null)}
              q={q} onQuery={setQ} searchRef={searchRef} status={status} onStatus={setStatus} sort={sort} onSort={setSort} />
            <p aria-live="polite" className="m-0 h-4 text-xs text-muted">
              {list.total != null && (
                <>
                  <span className="font-mono tabular-nums">{fmtInt(list.total)}</span> thông báo
                  {q.trim() && <> cho “{q.trim()}”</>}
                  {status === "unread" && " chưa đọc"}
                  {status === "read" && " đã đọc"}
                </>
              )}
            </p>
          </div>
          <NotificationList list={list} selected={selected} showCategory={category == null} filtered={filtered}
            unreadOnly={status === "unread" && q.trim() === ""} onOpen={(id) => go(category, id)} onClear={clearFilters} />
        </section>

        {selected != null && (
          <>
            {drawer && <div aria-hidden="true" onClick={close} className="fixed inset-0 z-50 bg-black/60" />}
            <aside
              ref={panel}
              aria-label="Chi tiết thông báo"
              {...(drawer ? { role: "dialog", "aria-modal": true } : {})}
              className={cx(
                "min-w-0 bg-surface p-5",
                "wide:sticky wide:top-4 wide:max-h-[calc(100dvh-2rem)] wide:overflow-y-auto wide:rounded-xl wide:border wide:border-line menu-top:wide:top-26 menu-top:wide:max-h-[calc(100dvh-7.5rem)]",
                "max-wide:fixed max-wide:inset-y-0 max-wide:right-0 max-wide:z-50 max-wide:w-full max-wide:overflow-y-auto max-wide:border-l max-wide:border-line max-wide:shadow-2xl sm:max-wide:w-[420px]",
              )}
            >
              {shown ? (
                <NotificationDetail item={shown} onClose={close} focusOnOpen={narrow} />
              ) : detailError ? (
                <div className="flex flex-col items-start gap-3">
                  <p role="alert" className="m-0 text-sm text-neg">{detailError}</p>
                  <button type="button" onClick={close} className="h-9 cursor-pointer rounded-lg border border-line-strong bg-transparent px-3 text-sm font-medium text-fg hover:border-muted">
                    Đóng
                  </button>
                </div>
              ) : (
                <div aria-busy="true" aria-label="Đang tải chi tiết" className="flex flex-col gap-4">
                  <div className="flex items-center gap-3"><Skeleton className="size-11 flex-none !rounded-full" /><Skeleton className="h-4 w-40" /></div>
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                  <Skeleton className="h-40 w-full rounded-lg" />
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
