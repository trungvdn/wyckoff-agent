"use client";

// Bộ lọc của trang /thong-bao: cột nhóm (màn rộng), ô chọn nhóm (màn hẹp), ô tìm, lọc trạng thái đọc, sắp xếp.
// Mọi bộ lọc chạy ở server qua `/api/notifications` (useNotificationList).
import { Search, X } from "lucide-react";
import type { RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { badgeText, NOTIFICATION_CATEGORIES } from "@/lib/notifications";
import type { NotificationSummary } from "@/lib/types";
import { CategoryGlyph } from "./NotificationIcon";

export type ReadFilter = "all" | "unread" | "read";
export type SortOrder = "new" | "old";

export const GROUPS: { key: string | null; label: string }[] = [{ key: null, label: "Tất cả" }, ...NOTIFICATION_CATEGORIES];

export const unreadOf = (summary: NotificationSummary | null, key: string | null) =>
  key == null ? summary?.unread ?? 0 : summary?.categories.find((c) => c.key === key)?.unread ?? 0;

/** Cột nhóm ở màn rộng: biểu tượng, tên, số chưa đọc (không hiện số 0). */
export function CategoryNav({ summary, category, onSelect }: {
  summary: NotificationSummary | null; category: string | null; onSelect: (key: string | null) => void;
}) {
  const total = summary?.unread ?? 0;
  return (
    <nav aria-label="Nhóm thông báo" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between px-3">
        <span className="text-2xs font-semibold tracking-wide text-muted uppercase">Nhóm thông báo</span>
        {total > 0 && <span className="font-mono text-2xs text-muted tabular-nums">{badgeText(total)} chưa đọc</span>}
      </div>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {GROUPS.map((g) => {
          const active = g.key === category;
          const n = unreadOf(summary, g.key);
          return (
            <li key={g.key ?? "all"}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => onSelect(g.key)}
                className={cx(
                  "relative flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 px-3 text-left text-sm transition-colors duration-150",
                  active ? "bg-raised font-semibold text-fg" : "bg-transparent font-medium text-fg-2 hover:bg-raised/60 hover:text-fg",
                )}
              >
                {active && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-pos" />}
                <CategoryGlyph category={g.key} className={active ? "text-pos" : "text-muted"} />
                <span className="min-w-0 flex-1 truncate">{g.label}</span>
                {n > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-neg px-1.5 font-mono text-[11px] font-semibold text-on-neg tabular-nums">
                    <span className="sr-only">, </span>{badgeText(n)}<span className="sr-only"> chưa đọc</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Viền xanh khi focus, kèm vòng focus chung của globals.css (`:focus-visible`)
const FIELD = "h-10 rounded-lg border border-line bg-sunken text-sm text-fg transition-colors focus:border-pos";

const READ_OPTIONS: { key: ReadFilter; label: string }[] = [
  { key: "all", label: "Tất cả" }, { key: "unread", label: "Chưa đọc" }, { key: "read", label: "Đã đọc" },
];

export function Toolbar({ summary, category, onCategory, q, onQuery, searchRef, status, onStatus, sort, onSort }: {
  summary: NotificationSummary | null;
  category: string | null;
  onCategory: (key: string | null) => void;
  q: string;
  onQuery: (q: string) => void;
  searchRef?: RefObject<HTMLInputElement | null>;
  status: ReadFilter;
  onStatus: (s: ReadFilter) => void;
  sort: SortOrder;
  onSort: (s: SortOrder) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Màn hẹp: ô tìm một hàng riêng; chọn nhóm bằng ô thả xuống thay cho cột nhóm */}
      <label className="min-w-[10rem] flex-1 wide:hidden">
        <span className="sr-only">Nhóm thông báo</span>
        <select value={category ?? ""} onChange={(e) => onCategory(e.target.value || null)}
          className={cx(FIELD, "w-full cursor-pointer pr-8 pl-3")}>
          {GROUPS.map((g) => {
            const n = unreadOf(summary, g.key);
            return <option key={g.key ?? "all"} value={g.key ?? ""}>{g.label}{n > 0 ? ` (${badgeText(n)})` : ""}</option>;
          })}
        </select>
      </label>
      <div role="search" className="relative min-w-[12rem] flex-1 max-wide:order-first max-wide:basis-full">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          ref={searchRef}
          type="search"
          value={q}
          onChange={(e) => onQuery(e.target.value)}
          maxLength={100}
          aria-label="Tìm thông báo"
          placeholder="Tìm mã cổ phiếu, nội dung, loại tin"
          className={cx(FIELD, "w-full pr-9 pl-9 placeholder:text-faint [&::-webkit-search-cancel-button]:hidden")}
        />
        {q && (
          <button type="button" aria-label="Xóa từ khóa" onClick={() => onQuery("")}
            className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:text-fg">
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {/* Màn hẹp: một hàng riêng, ba nút chia đều; hàng trên là ô nhóm và ô sắp xếp */}
      <div role="group" aria-label="Trạng thái đọc" className="flex h-10 rounded-lg border border-line bg-sunken p-0.5 max-wide:order-last max-wide:basis-full">
        {READ_OPTIONS.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={status === o.key}
            onClick={() => onStatus(o.key)}
            className={cx(
              "cursor-pointer rounded-md border-0 px-3 text-sm whitespace-nowrap transition-colors duration-150 max-wide:flex-1",
              status === o.key ? "bg-raised font-semibold text-fg shadow-sm" : "bg-transparent font-medium text-muted hover:text-fg",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <label>
        <span className="sr-only">Sắp xếp</span>
        <select value={sort} onChange={(e) => onSort(e.target.value === "old" ? "old" : "new")}
          className={cx(FIELD, "cursor-pointer pr-8 pl-3")}>
          <option value="new">Mới nhất</option>
          <option value="old">Cũ nhất</option>
        </select>
      </label>
    </div>
  );
}
