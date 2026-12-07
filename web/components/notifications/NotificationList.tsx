"use client";

// Danh sách tin của trang /thong-bao dạng "nhật ký phiên": nhóm theo ngày, trong ngày giao dịch chia Trước phiên (trước
// 09:00), Trong phiên (09:00–15:00), Sau phiên (từ 15:00: khớp sau phiên 15:10, 16:40, xếp hạng giải 17:05). Mỗi tin là
// một mốc trên trục thời gian dọc: mốc đặc màu chàm là chưa đọc, rỗng là đã đọc, đỏ là tin Khẩn chưa đọc. Ngày thứ Bảy,
// Chủ nhật không chia đoạn. Màn rộng: danh sách cuộn trong khung riêng (`scrollRoot`), tiêu đề ngày dính đầu khung; tải
// thêm 30 tin khi cuộn gần cuối khung (IntersectionObserver, kèm nút Xem thêm cho bàn phím). Màn hẹp: cuộn theo trang.
import { CheckCheck, Inbox, RefreshCw, SearchX } from "lucide-react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtDayLabel, fmtHourMinute, fmtInt, fmtWeekdayDate } from "@/lib/format";
import { categoryLabel } from "@/lib/notifications";
import type { NotificationItem } from "@/lib/types";
import { CategoryGlyph, NotificationIcon, SeverityBadge } from "./NotificationIcon";
import type { NotificationList as ListState } from "./useNotificationList";

/** Ngày thứ Bảy, Chủ nhật (theo ngày trong chuỗi ISO giờ Việt Nam của API): không có phiên. */
function weekend(iso: string): boolean {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 || w === 6;
}

/** Đoạn trong ngày giao dịch theo giờ Việt Nam: trước 09:00, 09:00–14:59, từ 15:00. Ngày nghỉ trả null. */
function sessionPart(iso: string): string | null {
  if (weekend(iso)) return null;
  const minutes = Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
  return minutes < 540 ? "Trước phiên" : minutes < 900 ? "Trong phiên" : "Sau phiên";
}

// Cột: giờ (ẩn ở màn hẹp, giờ chuyển vào dòng tiêu đề), trục thời gian, nội dung
const COLS = "grid grid-cols-[1.25rem_minmax(0,1fr)] sm:grid-cols-[3.25rem_1.25rem_minmax(0,1fr)]";

/** Đoạn trục dọc chạy suốt chiều cao ô (nối các mốc liền nhau thành một đường). */
const Spine = ({ children }: { children?: ReactNode }) => (
  <span aria-hidden="true" className="relative flex justify-center">
    <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line-strong" />
    {children}
  </span>
);

function Row({ x, selected, showCategory, onOpen }: {
  x: NotificationItem; selected: boolean; showCategory: boolean; onOpen: (id: number) => void;
}) {
  const unread = !x.read;
  const urgent = unread && x.severity === "high";
  const time = fmtHourMinute(x.created);
  return (
    <li>
      <button
        type="button"
        data-tin={x.id}
        onClick={() => onOpen(x.id)}
        aria-current={selected ? "true" : undefined}
        className={cx(COLS,
          "w-full cursor-pointer border-0 py-3 pr-3 pl-1 text-left transition-colors duration-150 sm:pr-4",
          "focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn",
          selected ? "bg-raised shadow-[inset_3px_0_0_var(--color-attn)]" : unread ? "bg-attn-soft hover:bg-raised" : "bg-transparent hover:bg-raised/60",
        )}
      >
        <time dateTime={x.created} className={cx("hidden pt-1.5 pr-1 text-right text-sm leading-5 tabular-nums sm:block",
          unread ? "font-semibold text-fg" : "text-muted")}>
          {time}
        </time>
        <Spine>
          <span className={cx("relative mt-[11px] size-2.5 rounded-full",
            urgent ? "bg-neg ring-4 ring-neg/20" : unread ? "bg-attn ring-4 ring-attn/20" : "border-2 border-line-strong bg-surface")} />
        </Spine>
        <span className="flex min-w-0 items-start gap-3 pl-1">
          <NotificationIcon kind={x.kind} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-baseline gap-2">
              {unread && <span className="sr-only">Chưa đọc:</span>}
              <span className={cx("min-w-0 flex-1 truncate text-sm leading-6", unread ? "font-semibold text-fg" : "font-medium text-fg-2")}>
                {x.title}
              </span>
              <span aria-hidden="true" className={cx("flex-none text-xs tabular-nums sm:hidden", unread ? "font-semibold text-fg" : "text-muted")}>{time}</span>
            </span>
            <span className={cx("line-clamp-2 text-sm leading-relaxed", unread ? "text-fg-2" : "text-muted")}>{x.body}</span>
            {(showCategory || x.severity) && (
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <SeverityBadge severity={x.severity} />
                {showCategory && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <CategoryGlyph category={x.category} className="!size-3.5" />
                    {categoryLabel(x.category)}
                  </span>
                )}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

function State({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <span aria-hidden="true" className="mb-1 grid size-12 place-items-center rounded-xl border border-line bg-sunken text-muted">{icon}</span>
      <p className="m-0 text-base font-semibold text-fg">{title}</p>
      {children}
    </div>
  );
}

const GHOST = "mt-2 inline-flex h-11 cursor-pointer items-center rounded-lg border border-field-line bg-transparent px-4 text-sm font-medium text-fg transition-colors hover:bg-raised sm:h-10";

export function NotificationList({ list, selected, showCategory, filtered, unreadOnly, onOpen, onClear, scrollRoot }: {
  list: ListState;
  /** Khung cuộn của danh sách (màn rộng); null là cuộn theo trang */
  scrollRoot?: RefObject<HTMLElement | null> | null;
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
    }, { root: scrollRoot?.current ?? null, rootMargin: "240px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore, items?.length, scrollRoot]);

  if (items == null) {
    if (error) {
      return (
        <State icon={<RefreshCw className="size-5" />} title="Không tải được thông báo">
          <p className="m-0 max-w-sm text-sm text-muted">{error}</p>
          <button type="button" onClick={retry} className={GHOST}>Thử lại</button>
        </State>
      );
    }
    // Khung giữ chỗ cùng lưới với dòng thật: tiêu đề ngày, rồi 6 mốc
    return (
      <div aria-label="Đang tải thông báo" aria-busy="true">
        <div className="px-4 pt-4 pb-2"><Skeleton className="h-4 w-44" /></div>
        <ul className="m-0 list-none p-0">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className={cx(COLS, "py-3 pr-3 pl-1 sm:pr-4")}>
              <span className="hidden justify-end pt-1.5 pr-1 sm:flex"><Skeleton className="h-3.5 w-9" /></span>
              <Spine><span className="relative mt-[11px] size-2.5 rounded-full bg-line-strong" /></Spine>
              <span className="flex gap-3 pl-1">
                <Skeleton className="size-8 flex-none !rounded-lg" />
                <span className="flex flex-1 flex-col gap-2 pt-1">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-2/3" />
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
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
          <button type="button" onClick={onClear} className={GHOST}>Xóa bộ lọc</button>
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

  // Ngày, rồi đoạn trong ngày (theo thứ tự danh sách: mới trước hoặc cũ trước)
  type Part = { part: string | null; rows: NotificationItem[] };
  const days: { day: string; iso: string; parts: Part[] }[] = [];
  for (const x of items) {
    const day = x.created.slice(0, 10);
    let d = days[days.length - 1];
    if (d?.day !== day) {
      d = { day, iso: x.created, parts: [] };
      days.push(d);
    }
    const part = sessionPart(x.created);
    const last = d.parts[d.parts.length - 1];
    if (last && last.part === part) last.rows.push(x);
    else d.parts.push({ part, rows: [x] });
  }

  return (
    <div aria-busy={stale} className={cx("transition-opacity duration-150", stale && "opacity-60")}>
      {days.map((d) => {
        const label = fmtDayLabel(d.iso);
        const relative = label === "Hôm nay" || label === "Hôm qua";
        const off = weekend(d.iso);
        return (
          <section key={d.day} aria-labelledby={`ngay-${d.day}`} className="border-t border-line first:border-t-0">
            <h3 id={`ngay-${d.day}`} className="m-0 flex flex-wrap items-baseline gap-x-2 bg-surface px-4 pt-4 pb-1 text-base font-semibold text-fg wide:sticky wide:top-0 wide:z-10 wide:pb-2">
              {label}
              {relative && <span className="text-sm font-normal text-muted">{fmtWeekdayDate(d.iso)}</span>}
              {off && <span className="text-sm font-normal text-muted">{relative ? "(ngày nghỉ)" : "Ngày nghỉ"}</span>}
              {!relative && !off && <span className="sr-only">{fmtDate(d.iso)}</span>}
            </h3>
            {d.parts.map((p, i) => (
              <div key={`${p.part}-${i}`}>
                {p.part && (
                  <p className={cx(COLS, "m-0 pr-3 pl-1")}>
                    <span className="hidden sm:block" />
                    <Spine><span className="relative mt-[9px] h-px w-2.5 bg-muted" /></Spine>
                    <span className="py-1.5 pl-1 text-xs font-semibold text-fg-2">{p.part}</span>
                  </p>
                )}
                <ul aria-label={p.part ?? label} className="m-0 list-none p-0">
                  {p.rows.map((x) => (
                    <Row key={x.id} x={x} selected={x.id === selected} showCategory={showCategory} onOpen={onOpen} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
      {error && (
        <p role="alert" className="m-0 flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-neg">
          {error}
          <button type="button" onClick={retry} className="min-h-10 cursor-pointer border-0 bg-transparent px-2 text-sm font-medium text-fg underline underline-offset-2">
            Thử lại
          </button>
        </p>
      )}
      <div ref={sentinel} className="flex justify-center border-t border-line px-4 py-3.5">
        {hasMore ? (
          <button type="button" disabled={loadingMore} onClick={loadMore} className={cx(GHOST, "!mt-0 disabled:cursor-progress disabled:opacity-60")}>
            {loadingMore ? "Đang tải…" : "Xem thêm"}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <CheckCheck aria-hidden="true" className="size-3.5" />
            Đã hiện hết {fmtInt(list.total ?? items.length)} thông báo
          </span>
        )}
      </div>
    </div>
  );
}
