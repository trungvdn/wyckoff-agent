"use client";

// Danh sách tin của trang /thong-bao: nhóm theo ngày, dòng chưa đọc có vạch trái và nền nhạt, tin quan trọng có nhãn,
// tải thêm khi cuộn tới cuối (IntersectionObserver, kèm nút Xem thêm cho bàn phím và trình đọc màn hình).
import { CheckCheck, Inbox, RefreshCw, SearchX } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDayLabel, fmtHourMinute, fmtInt } from "@/lib/format";
import { categoryLabel } from "@/lib/notifications";
import type { NotificationItem } from "@/lib/types";
import { NotificationIcon, severityOf } from "./NotificationIcon";
import type { NotificationList as ListState } from "./useNotificationList";

function Severity({ kind }: { kind: string }) {
  const s = severityOf(kind);
  if (!s) return null;
  return (
    <span className={cx("flex-none rounded px-1.5 py-px text-2xs font-semibold",
      s === "high" ? "bg-neg/12 text-neg" : "bg-notice-warn/12 text-notice-warn")}>
      Quan trọng
    </span>
  );
}

function Row({ x, selected, showCategory, onOpen }: {
  x: NotificationItem; selected: boolean; showCategory: boolean; onOpen: (id: number) => void;
}) {
  return (
    <li>
      <button
        type="button"
        data-tin={x.id}
        onClick={() => onOpen(x.id)}
        aria-current={selected ? "true" : undefined}
        className={cx(
          "group relative flex w-full cursor-pointer gap-3 border-0 px-4 py-3 text-left transition-colors duration-150",
          "focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
          selected ? "bg-raised" : x.read ? "bg-transparent hover:bg-raised/60" : "bg-pos/[0.04] hover:bg-raised/60",
        )}
      >
        {/* Vạch trái: đang chọn (đậm) hoặc chưa đọc (nhạt) */}
        <span aria-hidden="true" className={cx("absolute inset-y-0 left-0 w-0.5 transition-colors",
          selected ? "bg-pos" : x.read ? "bg-transparent" : "bg-pos/60")} />
        <NotificationIcon kind={x.kind} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            {!x.read && (
              <>
                <span aria-hidden="true" className="size-1.5 flex-none rounded-full bg-pos" />
                <span className="sr-only">Chưa đọc:</span>
              </>
            )}
            <span className={cx("min-w-0 truncate text-sm", x.read ? "font-medium text-fg-2" : "font-semibold text-fg")}>
              {x.title}
            </span>
            <Severity kind={x.kind} />
            <span className="ml-auto flex-none pl-2 font-mono text-xs text-muted tabular-nums">{fmtHourMinute(x.created)}</span>
          </span>
          <span className={cx("line-clamp-2 text-[13px] leading-relaxed", x.read ? "text-muted" : "text-fg-2")}>{x.body}</span>
          {showCategory && <span className="text-2xs text-faint">{categoryLabel(x.category)}</span>}
        </span>
      </button>
    </li>
  );
}

function State({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-raised text-muted">{icon}</span>
      <p className="m-0 text-sm font-semibold text-fg">{title}</p>
      {children}
    </div>
  );
}

export function NotificationList({ list, selected, showCategory, filtered, unreadOnly, onOpen, onClear }: {
  list: ListState;
  selected: number | null;
  /** Đang xem Tất cả: ghi nhóm dưới mỗi tin */
  showCategory: boolean;
  /** Có tìm kiếm hoặc lọc trạng thái (để chọn giữa "chưa có thông báo" và "không có kết quả") */
  filtered: boolean;
  unreadOnly: boolean;
  onOpen: (id: number) => void;
  onClear: () => void;
}) {
  const { items, error, hasMore, loadingMore, stale, loadMore, retry } = list;
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) loadMore();
    }, { rootMargin: "240px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore, items?.length]);

  if (items == null) {
    if (error) {
      return (
        <State icon={<RefreshCw className="size-5" />} title="Không tải được thông báo">
          <p className="m-0 text-sm text-muted">{error}</p>
          <button type="button" onClick={retry} className="mt-2 h-10 cursor-pointer rounded-lg border border-line-strong bg-transparent px-4 text-sm font-medium text-fg hover:border-muted">
            Thử lại
          </button>
        </State>
      );
    }
    return (
      <ul aria-label="Đang tải thông báo" aria-busy="true" className="m-0 list-none divide-y divide-line p-0">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="flex gap-3 px-4 py-3">
            <Skeleton className="size-9 flex-none !rounded-full" />
            <span className="flex flex-1 flex-col gap-2 pt-1">
              <span className="flex justify-between gap-4"><Skeleton className="h-3.5 w-40" /><Skeleton className="h-3 w-10" /></span>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </span>
          </li>
        ))}
      </ul>
    );
  }

  if (items.length === 0) {
    if (unreadOnly) {
      return (
        <State icon={<CheckCheck className="size-5" />} title="Đã đọc hết thông báo">
          <p className="m-0 text-sm text-muted">Không còn tin chưa đọc trong mục này.</p>
        </State>
      );
    }
    if (filtered) {
      return (
        <State icon={<SearchX className="size-5" />} title="Không có thông báo phù hợp">
          <p className="m-0 text-sm text-muted">Thử từ khóa khác, hoặc bỏ bộ lọc.</p>
          <button type="button" onClick={onClear} className="mt-2 h-10 cursor-pointer rounded-lg border border-line-strong bg-transparent px-4 text-sm font-medium text-fg hover:border-muted">
            Xóa bộ lọc
          </button>
        </State>
      );
    }
    return (
      <State icon={<Inbox className="size-5" />} title="Chưa có thông báo">
        <p className="m-0 max-w-sm text-sm text-muted">
          Lệnh đặt, khớp ở Đầu tư giả lập, quy tắc bán đạt, kết quả giải đấu, chặng Hành trình và gói đăng ký sẽ hiện ở đây.
        </p>
      </State>
    );
  }

  // Nhóm theo ngày (theo thứ tự danh sách: mới trước hoặc cũ trước)
  const groups: { label: string; rows: NotificationItem[] }[] = [];
  for (const x of items) {
    const label = fmtDayLabel(x.created);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.rows.push(x);
    else groups.push({ label, rows: [x] });
  }

  return (
    <div aria-busy={stale} className={cx("transition-opacity duration-150", stale && "opacity-60")}>
      {groups.map((g, i) => (
        <section key={`${g.label}-${i}`} aria-label={g.label}>
          <h3 className="m-0 border-b border-line bg-sunken px-4 py-1.5 text-2xs font-semibold tracking-wide text-muted uppercase">
            {g.label}
          </h3>
          <ul className="m-0 list-none divide-y divide-line p-0">
            {g.rows.map((x) => (
              <Row key={x.id} x={x} selected={x.id === selected} showCategory={showCategory} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
      {error && (
        <p role="alert" className="m-0 flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-neg">
          {error}
          <button type="button" onClick={retry} className="cursor-pointer border-0 bg-transparent p-0 text-sm font-medium text-fg underline-offset-2 hover:underline">
            Thử lại
          </button>
        </p>
      )}
      <div ref={sentinel} className="flex justify-center border-t border-line px-4 py-3">
        {hasMore ? (
          <button type="button" disabled={loadingMore} onClick={loadMore}
            className="h-9 cursor-pointer rounded-lg border border-line-strong bg-transparent px-4 text-sm font-medium text-fg hover:border-muted disabled:cursor-progress disabled:opacity-60">
            {loadingMore ? "Đang tải…" : "Xem thêm"}
          </button>
        ) : (
          <span className="text-xs text-faint">Đã hiện hết {fmtInt(list.total ?? items.length)} thông báo</span>
        )}
      </div>
    </div>
  );
}
