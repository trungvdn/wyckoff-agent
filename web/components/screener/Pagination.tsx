"use client";

// Phân trang kết quả Lọc cổ phiếu (chỉ cắt danh sách đã lọc ở trình duyệt, không đổi cách lọc hay sắp xếp).
// Hàng cao cố định: đổi trang, đổi số dòng không làm khung nhảy.
import { cx } from "@/components/ui/Card";

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** Các số trang cần hiện: luôn có trang đầu, trang cuối, hai trang quanh trang đang xem; chỗ bị bỏ là null (dấu …). */
export function pageItems(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => keep.add(p));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((p) => keep.add(p));
  const out: (number | null)[] = [];
  let prev = 0;
  for (const p of [...keep].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b)) {
    if (p - prev > 1) out.push(null);
    out.push(p);
    prev = p;
  }
  return out;
}

const NAV_BTN = "grid size-8 cursor-pointer place-items-center rounded-md text-fg-2 hover:bg-raised hover:text-fg disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";

function Arrow({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, className, extra }: {
  page: number;
  pageSize: PageSize;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: PageSize) => void;
  className?: string;
  /** Nội dung phụ (lưu ý ngắn) đặt sát trước các nút trang */
  extra?: React.ReactNode;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Phân trang kết quả" className={cx("flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-fg-2 tabular-nums", className)}>
      <span aria-live="polite">
        <span className="font-mono font-medium text-fg">{from}–{to}</span> <span className="text-muted">/</span> <span className="font-mono">{total}</span> <span className="text-muted">mã</span>
      </span>
      <label className="flex items-center gap-2 text-muted max-sm:hidden">
        Mỗi trang
        <select
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value) as PageSize)}
          className="h-8 cursor-pointer rounded-md border border-line-strong bg-surface px-1.5 font-mono text-[13px] text-fg outline-none focus:border-pos"
        >
          {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <div className="ml-auto flex items-center gap-4">
      {extra}
      <div className={cx("flex items-center gap-0.5", pages <= 1 && "invisible")}>
        <button type="button" aria-label="Trang trước" disabled={page <= 1} onClick={() => onPage(page - 1)} className={NAV_BTN}>
          <Arrow dir="left" />
        </button>
        {/* Điện thoại: chỉ "trang x/y"; từ 640px: dãy số trang */}
        <span className="px-2 font-mono text-fg sm:hidden">{page}/{pages}</span>
        {pageItems(page, pages).map((p, i) =>
          p == null ? (
            <span key={`gap-${i}`} aria-hidden="true" className="w-6 text-center text-muted max-sm:hidden">…</span>
          ) : (
            <button
              key={p}
              type="button"
              aria-label={`Trang ${p}`}
              aria-current={p === page ? "page" : undefined}
              onClick={() => onPage(p)}
              className={cx(
                "h-8 min-w-8 cursor-pointer rounded-md px-2 font-mono text-[13px] max-sm:hidden",
                p === page ? "bg-pos-soft font-semibold text-pos-hover" : "text-fg-2 hover:bg-raised hover:text-fg",
              )}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" aria-label="Trang sau" disabled={page >= pages} onClick={() => onPage(page + 1)} className={NAV_BTN}>
          <Arrow dir="right" />
        </button>
      </div>
      </div>
    </nav>
  );
}
