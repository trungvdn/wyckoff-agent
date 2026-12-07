"use client";

// Bộ lọc của trang /thong-bao: cột nhóm (màn rộng), hàng nút nhóm cuộn ngang (màn hẹp), ô tìm, công tắc Chỉ chưa
// đọc, sắp xếp. Mọi bộ lọc chạy ở server qua `/api/notifications` (useNotificationList).
import { Search, X } from "lucide-react";
import type { RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { badgeText, NOTIFICATION_CATEGORIES } from "@/lib/notifications";
import type { NotificationSummary } from "@/lib/types";
import { CategoryGlyph } from "./NotificationIcon";

export type ReadFilter = "all" | "unread";
export type SortOrder = "new" | "old";

export const GROUPS: { key: string | null; label: string }[] = [{ key: null, label: "Tất cả" }, ...NOTIFICATION_CATEGORIES];

export const unreadOf = (summary: NotificationSummary | null, key: string | null) =>
  key == null ? summary?.unread ?? 0 : summary?.categories.find((c) => c.key === key)?.unread ?? 0;

/** Cột nhóm ở màn rộng (từ 1081px): biểu tượng, tên, số chưa đọc (không hiện số 0). Nhóm đang xem nền `raised`,
 *  vạch trái chàm. */
export function CategoryNav({ summary, category, onSelect }: {
  summary: NotificationSummary | null; category: string | null; onSelect: (key: string | null) => void;
}) {
  return (
    <nav aria-label="Nhóm thông báo" className="flex flex-col gap-0.5 rounded-xl border border-line bg-surface p-2">
      {GROUPS.map((g, i) => {
        const active = g.key === category;
        const n = unreadOf(summary, g.key);
        return (
          <button
            key={g.key ?? "all"}
            type="button"
            aria-current={active ? "true" : undefined}
            onClick={() => onSelect(g.key)}
            className={cx(
              "relative flex h-11 w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2.5 text-left text-sm transition-colors duration-150",
              // Vạch mảnh tách Tất cả khỏi các nhóm
              i === 1 && "mt-1.5 before:absolute before:inset-x-2 before:-top-1 before:h-px before:bg-line",
              active ? "bg-raised font-semibold text-fg shadow-[inset_3px_0_0_var(--color-attn)]" : "bg-transparent font-medium text-fg-2 hover:bg-raised/60 hover:text-fg",
            )}
          >
            <CategoryGlyph category={g.key} className={active ? "text-attn" : "text-muted"} />
            <span className="min-w-0 flex-1 truncate">{g.label}</span>
            {n > 0 && (
              <span className={cx("grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-xs font-semibold tabular-nums",
                active ? "bg-attn text-on-attn" : "bg-attn-soft text-attn")}>
                <span className="sr-only">, </span>{badgeText(n)}<span className="sr-only"> chưa đọc</span>
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/** Hàng nút nhóm ở màn hẹp (thay cột nhóm): biểu tượng, tên, số chưa đọc (không hiện số 0). Màn hẹp cuộn ngang, không xuống dòng. Nút có
 *  `relative` để chữ `sr-only` (định vị tuyệt đối) nằm trong vùng cuộn, không kéo giãn trang trên điện thoại. */
export function CategoryChips({ summary, category, onSelect }: {
  summary: NotificationSummary | null; category: string | null; onSelect: (key: string | null) => void;
}) {
  return (
    <div role="group" aria-label="Nhóm thông báo"
      className="-mx-3 flex min-w-0 wide:hidden gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] sm:-mx-4 sm:px-4 [&::-webkit-scrollbar]:hidden">
      {GROUPS.map((g) => {
        const active = g.key === category;
        const n = unreadOf(summary, g.key);
        return (
          <button
            key={g.key ?? "all"}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(g.key)}
            className={cx(
              "relative inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm whitespace-nowrap transition-colors duration-150 sm:h-10",
              active
                ? "border-fg bg-fg font-semibold text-bg"
                : "border-line-strong bg-transparent font-medium text-fg-2 hover:border-field-line hover:bg-raised hover:text-fg",
            )}
          >
            <CategoryGlyph category={g.key} className={active ? "text-bg" : "text-muted"} />
            {g.label}
            {n > 0 && (
              <span className={cx("grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-xs font-semibold tabular-nums",
                active ? "bg-bg text-fg" : "bg-attn-soft text-attn")}>
                <span className="sr-only">, </span>{badgeText(n)}<span className="sr-only"> chưa đọc</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Viền ô nhập liệu đủ 3:1 với nền (token field-line), kèm vòng focus chung của globals.css (`:focus-visible`)
const FIELD = "h-11 rounded-lg border border-field-line bg-sunken text-sm text-fg transition-colors focus:border-attn sm:h-10";

export function Toolbar({ q, onQuery, searchRef, status, onStatus, sort, onSort }: {
  q: string;
  onQuery: (q: string) => void;
  searchRef?: RefObject<HTMLInputElement | null>;
  status: ReadFilter;
  onStatus: (s: ReadFilter) => void;
  sort: SortOrder;
  onSort: (s: SortOrder) => void;
}) {
  const unreadOnly = status === "unread";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="search" className="group relative min-w-0 flex-1 max-sm:basis-full wide:max-[1359px]:basis-full">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted transition-colors group-focus-within:text-attn" />
        <input
          ref={searchRef}
          type="search"
          value={q}
          onChange={(e) => onQuery(e.target.value)}
          maxLength={100}
          aria-label="Tìm thông báo"
          placeholder="Tìm mã cổ phiếu, nội dung"
          className={cx(FIELD, "w-full pr-11 pl-9 placeholder:text-faint [&::-webkit-search-cancel-button]:hidden")}
        />
        {q && (
          <button type="button" aria-label="Xóa từ khóa" onClick={() => onQuery("")}
            className="absolute top-1/2 right-0.5 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:text-fg sm:size-9">
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {/* Công tắc thay cho ba nút Tất cả / Chưa đọc / Đã đọc: lọc hay dùng là "chỉ chưa đọc" */}
      <button
        type="button"
        role="switch"
        aria-checked={unreadOnly}
        onClick={() => onStatus(unreadOnly ? "all" : "unread")}
        className={cx(FIELD, "inline-flex flex-none cursor-pointer items-center gap-2.5 px-3 font-medium max-sm:flex-1",
          unreadOnly ? "border-attn text-fg" : "text-fg-2 hover:text-fg")}
      >
        <span aria-hidden="true" className={cx("relative h-5 w-8 flex-none rounded-full border transition-colors",
          unreadOnly ? "border-attn bg-attn" : "border-field-line bg-raised")}>
          <span className={cx("absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full transition-[left] duration-150 motion-reduce:transition-none",
            unreadOnly ? "left-[14px] bg-on-attn" : "left-[2px] bg-muted")} />
        </span>
        Chỉ chưa đọc
      </button>
      <label className="flex-none max-sm:flex-1">
        <span className="sr-only">Sắp xếp</span>
        <select value={sort} onChange={(e) => onSort(e.target.value === "old" ? "old" : "new")}
          className={cx(FIELD, "w-full cursor-pointer pr-8 pl-3")}>
          <option value="new">Mới nhất</option>
          <option value="old">Cũ nhất</option>
        </select>
      </label>
    </div>
  );
}
