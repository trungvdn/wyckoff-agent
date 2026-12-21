"use client";

// Nút ☆ Theo dõi (#43) ở trang cổ phiếu và hàng của Lọc cổ phiếu. Chỉ thêm, bỏ mã khỏi danh sách theo dõi;
// danh sách đầy thì báo kèm link Xem các gói.
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, addWatch, getWatchedSymbols, removeWatch } from "@/lib/api";

export interface WatchNoticeValue {
  text: string;
  /** Danh sách đã đủ số mã của gói: kèm link Xem các gói */
  upgrade: boolean;
}

/** Các mã đang theo dõi (tải một lần, không phân tích) và hàm bật / tắt một mã. */
export function useWatched() {
  const [symbols, setSymbols] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<WatchNoticeValue | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    getWatchedSymbols(ctrl.signal).then((d) => setSymbols(new Set(d.symbols))).catch(() => {});
    return () => ctrl.abort();
  }, []);

  async function toggle(symbol: string) {
    if (!symbols || busy) return;
    const on = symbols.has(symbol);
    setBusy(symbol);
    setNotice(null);
    const apply = (watched: boolean) => setSymbols((prev) => {
      const next = new Set(prev);
      if (watched) next.add(symbol);
      else next.delete(symbol);
      return next;
    });
    try {
      if (on) await removeWatch(symbol);
      else await addWatch(symbol);
      apply(!on);
    } catch (err) {
      // Tab khác đã thêm hoặc đã bỏ mã này: coi như xong
      if (err instanceof ApiError && on && err.status === 404) apply(false);
      else if (err instanceof ApiError && !on && err.status === 409 && err.code !== "watchlist_full") apply(true);
      else setNotice({ text: err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.", upgrade: err instanceof ApiError && err.code === "watchlist_full" });
    } finally {
      setBusy(null);
    }
  }

  return { symbols, busy, notice, toggle, clearNotice: () => setNotice(null) };
}

function StarIcon({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12 3 14.8 8.9 21 9.6 16.4 13.9 17.6 20.1 12 17 6.4 20.1 7.6 13.9 3 9.6 9.2 8.9" />
    </svg>
  );
}

/** `compact`: chỉ biểu tượng (hàng của bảng); mặc định có chữ Theo dõi / Đang theo dõi. */
export function StarButton({ symbol, watched, disabled, onClick, compact = false, dense = false, className }: {
  symbol: string;
  /** Nút cao 40px thay vì 44px (hàng tiêu đề trang Phân tích cơ bản) */
  dense?: boolean;
  watched: boolean;
  disabled?: boolean;
  onClick: () => void;
  compact?: boolean;
  className?: string;
}) {
  const label = watched ? `Bỏ theo dõi ${symbol}` : `Theo dõi ${symbol}`;
  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={watched}
        aria-label={label}
        title={label}
        className={cx(
          "inline-grid size-11 flex-none cursor-pointer place-items-center rounded-lg transition-colors hover:bg-raised disabled:cursor-wait disabled:opacity-60",
          watched ? "text-event" : "text-faint hover:text-fg",
          className,
        )}
      >
        <StarIcon filled={watched} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={watched}
      title={label}
      className={cx(
        "inline-flex flex-none cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-wait disabled:opacity-60",
        dense ? "h-10" : "h-11",
        watched ? "border-event-dim bg-event-soft text-event" : "border-line-strong bg-surface text-fg hover:border-muted",
        className,
      )}
    >
      <StarIcon filled={watched} size={16} />
      {watched ? "Đang theo dõi" : "Theo dõi"}
    </button>
  );
}

export function WatchNotice({ notice, onClose, className }: { notice: WatchNoticeValue | null; onClose: () => void; className?: string }) {
  if (!notice) return null;
  return (
    <p role="status" className={cx("m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-event", className)}>
      <span className="min-w-0">{notice.text}</span>
      {notice.upgrade && <UpgradeLink />}
      <button type="button" onClick={onClose} className="cursor-pointer text-muted underline-offset-2 hover:text-fg hover:underline">Đóng</button>
    </p>
  );
}

/** Nút Theo dõi của trang cổ phiếu (thanh trên nội dung). */
/** `compact`: chỉ biểu tượng ngôi sao (thanh mã của Phương pháp Wyckoff); `className` cho nút ngôi sao. */
export function WatchToggle({ symbol, dense = false, compact = false, className }: { symbol: string; dense?: boolean; compact?: boolean; className?: string }) {
  const w = useWatched();
  return (
    <>
      <StarButton dense={dense} compact={compact} className={className} symbol={symbol} watched={w.symbols?.has(symbol) ?? false} disabled={!w.symbols || w.busy === symbol} onClick={() => w.toggle(symbol)} />
      <WatchNotice notice={w.notice} onClose={w.clearNotice} className="w-full sm:order-last" />
    </>
  );
}
