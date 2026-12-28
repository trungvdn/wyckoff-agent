"use client";

// Popup của chuông (docs/notifications.md#giao-diện, mockup 28/12/2026): từng tin mới nhất trước, không chia ngày; tab Tất cả /
// Chưa đọc, Bộ lọc 5 nhóm, đọc hết kèm Hoàn tác, xem chi tiết ngay trong popup. Tin lấy từ `/api/notifications` (30 tin mỗi
// trang, cuộn tới cuối thì tải tiếp), số chưa đọc dùng chung với nút chuông (`lib/notifications.ts`).
// Esc lùi từng bước: đóng Bộ lọc, về danh sách, rồi đóng popup. Bấm ra ngoài thì đóng.
import { ArrowLeft, ArrowRight, BellCheck, CheckCheck, ChevronDown, Layers, ListFilter, Settings, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { readAllNotifications, readNotification, unreadNotifications } from "@/lib/api";
import { fmtClockOrDayMonth, fmtDate } from "@/lib/format";
import { ACCOUNT_NOTIFY_HREF, NOTIFICATIONS_HREF } from "@/lib/market";
import { badgeText, categoryLabel, NOTIFICATION_CATEGORIES, refreshNotifications, syncNotifications } from "@/lib/notifications";
import type { NotificationCategory, NotificationItem, NotificationSummary } from "@/lib/types";
import { linkLabel } from "./NotificationDetail";
import { CategoryIcon, POPUP_ICONS, SeverityBadge } from "./NotificationIcon";
import { useNotificationList } from "./useNotificationList";

/** Tên ngắn trên nút Bộ lọc khi đang lọc một nhóm. */
const SHORT: Record<NotificationCategory, string> = {
  trade: "Giao dịch", risk: "Rủi ro", contest: "Giải đấu", journey: "Hành trình", account: "Tài khoản",
};

const FOCUS = "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-notif-accent";
const ICON_BTN = cx("grid size-[33px] flex-none cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-notif-fg-2 transition-colors hover:bg-notif-hover hover:text-notif-fg max-sm:-my-1.5 max-sm:size-11", FOCUS);
const TAB = cx("relative h-[43px] cursor-pointer border-0 bg-transparent p-0 text-sm font-medium text-notif-muted transition-colors hover:text-notif-fg max-sm:h-11 max-sm:text-[13px]",
  "aria-pressed:text-notif-accent aria-pressed:after:absolute aria-pressed:after:inset-x-0 aria-pressed:after:-bottom-px aria-pressed:after:h-0.5 aria-pressed:after:bg-current", FOCUS);

function IconButton({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={ICON_BTN}>
      <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.7} />
    </button>
  );
}

/** "14:32 · 28/12/2026" */
const fullTime = (iso: string) => `${iso.slice(11, 16)} · ${fmtDate(iso)}`;

const titleOf = (x: NotificationItem) => (x.symbol && !x.title.includes(x.symbol) ? `${x.symbol} · ${x.title}` : x.title);

/** Tiêu đề đã có mã nên bỏ mã lặp ở đầu nội dung: "VRE: Lãi đạt 2%" -> "Lãi đạt 2%". */
const bodyOf = (x: NotificationItem) => (x.symbol && x.body.startsWith(`${x.symbol}: `) ? x.body.slice(x.symbol.length + 2) : x.body);

// Câu lãi lỗ do server soạn trong nội dung tin bán (`closed` ở wyckoff/paper/notices.py) tách thành dòng riêng có màu
const PNL = /\. (Lãi lỗ đã chốt(?: ở lệnh này)?) ([+-]?[\d.]+ đ(?: \([^)]*\))?)/;

function Body({ text, className, pnlClassName }: { text: string; className: string; pnlClassName: string }) {
  const m = PNL.exec(text);
  return (
    <>
      <span className={className}>{m ? text.replace(m[0], "") : text}</span>
      {m && (
        <span className={pnlClassName}>
          {m[1]} <span className={cx("font-medium whitespace-nowrap", m[2].startsWith("+") ? "text-pos" : m[2].startsWith("-") ? "text-neg" : "text-notif-fg-2")}>{m[2]}</span>
        </span>
      )}
    </>
  );
}

function Item({ x, onOpen }: { x: NotificationItem; onOpen: () => void }) {
  return (
    <li className="relative not-first:before:absolute not-first:before:top-0 not-first:before:right-5 not-first:before:left-[71px] not-first:before:h-px not-first:before:bg-notif-divider max-sm:not-first:before:right-3.5 max-sm:not-first:before:left-14">
      <button type="button" data-tin-popup={x.id} onClick={onOpen}
        className={cx("flex w-full cursor-pointer items-start gap-[13px] border-0 bg-transparent px-5 py-3.5 text-left transition-colors hover:bg-notif-hover max-sm:gap-2.5 max-sm:px-3.5 max-sm:py-[13px]", FOCUS)}>
        <CategoryIcon category={x.category} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 max-sm:gap-[5px]">
            <span className={cx("min-w-0 text-[14.5px] leading-[1.45] tracking-[-0.12px] break-words max-sm:text-sm", x.read ? "font-medium text-notif-read" : "font-semibold text-notif-fg")}>{titleOf(x)}</span>
            <time dateTime={x.created} title={fullTime(x.created)} className="ml-auto flex-none text-xs text-notif-muted max-sm:text-[11px]">{fmtClockOrDayMonth(x.created)}</time>
            {!x.read && <span className="size-[7px] flex-none rounded-full bg-notif-accent"><span className="sr-only">Chưa đọc</span></span>}
          </span>
          <Body text={bodyOf(x)}
            className={cx("mt-1 line-clamp-3 text-[13px] leading-[1.55] break-words", x.read ? "text-notif-muted" : "text-notif-fg-2")}
            pnlClassName="mt-[7px] block text-xs text-notif-muted" />
        </span>
      </button>
    </li>
  );
}

function State({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-center gap-4 px-4 py-[60px] text-center text-sm text-notif-fg-2">{children}</div>;
}

const RETRY = cx("min-h-9 cursor-pointer rounded-lg border border-notif-pop-line bg-transparent px-3 text-[13px] font-semibold text-notif-accent transition-colors hover:bg-notif-hover max-sm:min-h-11", FOCUS);

export function NotificationPopup({ id, anchor, summary, settings, onClose, className }: {
  id: string;
  /** Khung chứa cả nút chuông và popup: bấm ngoài khung thì đóng */
  anchor: RefObject<HTMLDivElement | null>;
  summary: NotificationSummary | null;
  settings: boolean;
  onClose: (refocus: boolean) => void;
  className: string;
}) {
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [category, setCategory] = useState<NotificationCategory | null>(null);
  const [picking, setPicking] = useState(false);
  const [detail, setDetail] = useState<NotificationItem | null>(null);
  const [undo, setUndo] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const left = useRef<{ id: number; top: number } | null>(null);   // tin vừa xem và chỗ đang cuộn, để quay lại đúng chỗ

  const unread = summary?.unread ?? 0;
  const latestKey = summary ? summary.categories.map((c) => (c.latest ? `${c.latest.id}@${c.latest.created}` : "")).join(",") : null;
  const list = useNotificationList({ category, status: onlyUnread ? "unread" : "all" }, latestKey);
  const { patch } = list;
  // API xếp theo id; tin được ghi đè (khớp thêm, hủy lệnh) giữ id cũ nhưng có giờ mới nên xếp lại theo giờ
  const items = list.items?.filter((x) => !onlyUnread || !x.read).sort((a, b) => b.created.localeCompare(a.created) || b.id - a.id);

  useEffect(() => { void refreshNotifications(); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (picking) {
        setPicking(false);
        filterButton.current?.focus();
      } else if (detail) setDetail(null);
      else onClose(true);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t)) onClose(false);
      else if (!picker.current?.contains(t) && !filterButton.current?.contains(t)) setPicking(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [picking, detail, anchor, onClose]);

  // Vào chi tiết: focus nút Quay lại. Về danh sách: trả chỗ cuộn, focus dòng vừa xem (đã rời tab Chưa đọc thì focus popup)
  useLayoutEffect(() => {
    if (detail) {
      panel.current?.querySelector<HTMLElement>("[aria-label='Quay lại']")?.focus();
    } else if (left.current) {
      const { id: tin, top } = left.current;
      left.current = null;
      if (scroller.current) scroller.current.scrollTop = top;
      (panel.current?.querySelector<HTMLElement>(`[data-tin-popup="${tin}"]`) ?? panel.current)?.focus({ preventScroll: true });
    }
  }, [detail]);

  const setRead = (ids: number[], read: boolean) => {
    const set = new Set(ids);
    patch((x) => (set.has(x.id) ? { ...x, read } : x));
  };

  const open = (x: NotificationItem) => {
    left.current = { id: x.id, top: scroller.current?.scrollTop ?? 0 };
    setPicking(false);
    setUndo([]);
    setError(null);
    setDetail(x);
    if (x.read) return;
    setRead([x.id], true);
    readNotification(x.id).then(syncNotifications).catch(() => setRead([x.id], false));
  };

  const readAll = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { ids } = await readAllNotifications();
      patch((x) => ({ ...x, read: true }));
      setUndo(ids);
      panel.current?.focus({ preventScroll: true });   // nút vừa bấm sắp biến mất
      await syncNotifications();
    } catch {
      setError("Chưa đánh dấu được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await unreadNotifications(undo);
      setRead(undo, false);
      setUndo([]);
      list.reload();   // tab Chưa đọc mở sau khi đọc hết đang trống: tải lại
      panel.current?.focus({ preventScroll: true });
      await syncNotifications();
    } catch {
      setError("Chưa hoàn tác được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  };

  const pick = (key: NotificationCategory | null) => {
    setCategory(key);
    setPicking(false);
    filterButton.current?.focus();
  };

  const allRead = onlyUnread && ((summary != null && unread === 0) || !list.hasMore);

  return (
    <div
      ref={panel}
      id={id}
      data-nav-panel=""
      role="dialog"
      aria-label="Thông báo"
      tabIndex={-1}
      className={cx(
        "absolute z-50 flex max-h-[min(672px,calc(100dvh-7.5rem))] flex-col overflow-hidden rounded-[17px] border border-notif-line bg-notif text-sm font-normal text-notif-fg tabular-nums [box-shadow:var(--shadow-notif)] outline-none motion-safe:animate-dialog-in sm:w-[456px]",
        className,
      )}
    >
      <div className="flex flex-none items-center gap-[9px] pt-4 pr-4 pb-2.5 pl-5 max-sm:pt-3 max-sm:pr-2.5 max-sm:pb-2 max-sm:pl-3.5">
        {detail && <IconButton icon={ArrowLeft} label="Quay lại" onClick={() => setDetail(null)} />}
        <h2 className="m-0 truncate text-xl leading-[1.45] font-semibold tracking-[-0.5px] max-sm:text-lg">{detail ? "Chi tiết thông báo" : "Thông báo"}</h2>
        {!detail && unread > 0 && (
          <span className="rounded-md bg-notif-accent-soft px-[7px] py-0.5 text-xs leading-[1.45] font-semibold text-notif-accent">
            {badgeText(unread)}<span className="sr-only"> tin chưa đọc</span>
          </span>
        )}
        <div className="ml-auto flex items-center gap-[3px] max-sm:gap-0">
          {!detail && unread > 0 && <IconButton icon={CheckCheck} label="Đánh dấu tất cả đã đọc" onClick={readAll} />}
          {!detail && settings && (
            <Link href={ACCOUNT_NOTIFY_HREF} aria-label="Cài đặt thông báo" title="Cài đặt thông báo" onClick={() => onClose(false)} className={ICON_BTN}>
              <Settings aria-hidden="true" className="size-[18px]" strokeWidth={1.7} />
            </Link>
          )}
          <IconButton icon={X} label="Đóng bảng thông báo" onClick={() => onClose(true)} />
        </div>
      </div>

      {detail ? (
        <div className="overflow-y-auto overscroll-contain p-[22px] max-sm:px-3.5">
          <div className="flex items-center gap-2.5">
            <CategoryIcon category={detail.category} />
            {categoryLabel(detail.category)}
            <SeverityBadge severity={detail.severity} className="ml-auto" />
          </div>
          <h3 className="mt-4 mb-2 text-[19px] leading-[1.45] font-semibold break-words">{titleOf(detail)}</h3>
          <Body text={bodyOf(detail)} className="block leading-[1.65] break-words text-notif-fg-2" pnlClassName="mt-3 block leading-[1.65] text-notif-fg-2" />
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-notif-line py-[13px] text-notif-muted">
            Thời gian
            <time dateTime={detail.created} className="font-semibold text-notif-fg">{fullTime(detail.created)}</time>
          </div>
          {detail.link && (
            <Link href={detail.link} onClick={() => onClose(false)}
              className={cx("mt-1 flex min-h-11 items-center justify-center gap-2.5 rounded-lg bg-notif-accent-soft px-4 text-[13px] font-semibold text-notif-accent transition-colors hover:text-notif-fg", FOCUS)}>
              {linkLabel(detail)}
              <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.7} />
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="relative z-10 flex flex-none items-center gap-6 border-b border-notif-line px-5 max-sm:gap-4 max-sm:px-3.5">
            <div role="group" aria-label="Lọc theo trạng thái" className="flex gap-6 max-sm:gap-4">
              <button type="button" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)} className={TAB}>Tất cả</button>
              <button type="button" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)} className={TAB}>Chưa đọc</button>
            </div>
            <button ref={filterButton} type="button" aria-expanded={picking} aria-controls={`${id}-loc`} onClick={() => setPicking(!picking)}
              aria-label={category ? `Bộ lọc: ${categoryLabel(category)}` : "Bộ lọc"}
              className={cx("ml-auto flex h-[43px] cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[13px] transition-colors hover:text-notif-fg max-sm:h-11 max-sm:text-xs", category ? "text-notif-accent" : "text-notif-muted", FOCUS)}>
              <ListFilter aria-hidden="true" className="size-[15px]" strokeWidth={1.7} />
              {category ? SHORT[category] : "Bộ lọc"}
              <ChevronDown aria-hidden="true" className="size-[15px]" strokeWidth={1.7} />
            </button>
            {picking && (
              <div ref={picker} id={`${id}-loc`} role="group" aria-label="Lọc theo nhóm"
                className="absolute top-full right-3 mt-0.5 max-h-[calc(100dvh-14.5rem)] overflow-y-auto rounded-xl border border-notif-pop-line bg-notif-pop p-[5px] [box-shadow:var(--shadow-notif)]">
                {[{ key: null, label: "Tất cả nhóm" }, ...NOTIFICATION_CATEGORIES].map(({ key, label }) => {
                  const Icon = key ? POPUP_ICONS[key] : Layers;
                  return (
                    <button key={label} type="button" aria-pressed={category === key} onClick={() => pick(key)}
                      className={cx("flex w-full cursor-pointer items-center gap-3 rounded-lg border-0 bg-transparent p-2.5 text-left text-[13px] text-notif-fg transition-colors hover:bg-notif-hover aria-pressed:bg-notif-hover aria-pressed:text-notif-accent max-sm:min-h-11", FOCUS)}>
                      <Icon aria-hidden="true" className="size-[18px] flex-none" strokeWidth={1.7} />
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {undo.length > 0 && (
            <div role="status" className="flex flex-none items-center justify-between gap-2.5 bg-notif-undo px-5 py-3 text-[13px] max-sm:px-3.5">
              Đã đọc tất cả thông báo
              <button type="button" onClick={restore} disabled={busy}
                className={cx("relative cursor-pointer rounded-lg border-0 bg-transparent p-0 font-medium text-notif-accent after:absolute after:-inset-3 hover:underline disabled:cursor-progress disabled:opacity-60",
                  "outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-notif-accent")}>
                Hoàn tác
              </button>
            </div>
          )}
          {error && <p role="alert" className="m-0 flex-none border-b border-notif-line px-5 py-3 text-[13px] text-neg max-sm:px-3.5">{error}</p>}

          <div ref={scroller} className="min-h-[min(290px,calc(100dvh-18rem))] flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--color-notif-pop-line)_transparent] [scrollbar-width:thin]"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (list.hasMore && !list.error && el.scrollHeight - el.scrollTop - el.clientHeight < 240) list.loadMore();
            }}>
            {!items ? (
              list.error ? (
                <State>
                  <p role="alert" className="m-0">Chưa tải được thông báo.</p>
                  <button type="button" onClick={list.retry} className={RETRY}>Thử lại</button>
                </State>
              ) : (
                <div aria-busy="true" aria-label="Đang tải thông báo">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="flex gap-[13px] px-5 py-3.5 max-sm:gap-2.5 max-sm:px-3.5">
                      <Skeleton className="size-[38px] flex-none !rounded-full max-sm:size-8" />
                      <span className="flex flex-1 flex-col gap-2.5 pt-1"><Skeleton className="h-3.5 w-44" /><Skeleton className="h-3 w-full" /></span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <>
                {items.length > 0 && (
                  <ul aria-label="Danh sách thông báo" className="m-0 list-none p-0">
                    {items.map((x) => <Item key={x.id} x={x} onOpen={() => open(x)} />)}
                  </ul>
                )}
                {items.length === 0 && (allRead || !list.hasMore) && (
                  <State>
                    <BellCheck aria-hidden="true" className="size-8 text-notif-accent" strokeWidth={1.7} />
                    {onlyUnread ? "Bạn đã đọc hết thông báo trong mục này."
                      : category ? "Chưa có thông báo nào trong nhóm này."
                      : "Chưa có thông báo. Kết quả khớp lệnh, quy tắc bán và giải đấu sẽ hiện ở đây."}
                  </State>
                )}
                {list.error && !list.hasMore && (
                  <div className="flex flex-col items-center gap-2 p-3 text-[13px] text-notif-fg-2">
                    <span role="alert">Chưa cập nhật được danh sách.</span>
                    <button type="button" onClick={list.reload} className={RETRY}>Thử lại</button>
                  </div>
                )}
                {list.hasMore && !allRead && (
                  <div className="flex flex-col items-center gap-2 p-3 text-[13px] text-notif-fg-2">
                    {list.error && <span role="alert">Chưa tải thêm được.</span>}
                    <button type="button" onClick={list.error ? list.retry : list.loadMore} disabled={list.loadingMore} className={RETRY}>
                      {list.loadingMore ? "Đang tải…" : list.error ? "Thử lại" : "Xem thêm"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <Link href={NOTIFICATIONS_HREF} onClick={() => onClose(false)}
            className={cx("flex flex-none items-center justify-center gap-2.5 rounded-b-2xl border-t border-notif-line p-[15px] text-[13px] leading-[1.45] font-semibold text-notif-accent transition-colors hover:bg-notif-hover", FOCUS)}>
            Xem tất cả thông báo
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.7} />
          </Link>
        </>
      )}
    </div>
  );
}
