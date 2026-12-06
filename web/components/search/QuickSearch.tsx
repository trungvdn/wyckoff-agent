"use client";

// Tìm nhanh cổ phiếu từ Sidebar (nút kính lúp hoặc Ctrl/Cmd+K): hộp thoại với ô tìm theo mã, tên công ty (#90),
// chọn thì mở trang `/co-phieu/<mã>`. Esc, bấm nền hoặc chọn xong thì đóng.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { SymbolSearch } from "@/components/search/SymbolSearch";
import { getSubscription } from "@/lib/api";
import { HoverTip } from "@/components/ui/HoverTip";

const ICON = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", width: 18, height: 18, "aria-hidden": true } as const;

/** `variant`: "dock" ô tìm ở dock trái, "bar" nút icon ở thanh trên cùng. `hotkey`: chỉ một bản nghe Ctrl/Cmd+K (Sidebar dựng
 *  cả hai bản, CSS ẩn bản không dùng) để phím tắt không mở hai hộp. */
export function QuickSearch({ variant = "dock", hotkey = true }: { variant?: "dock" | "bar"; hotkey?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  // Bản miễn phí xem phân tích có giới hạn mã mỗi ngày: tải mã đã xem hôm nay mỗi lần mở hộp tìm
  const [viewed, setViewed] = useState<ReadonlySet<string> | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    getSubscription(ctrl.signal)
      .then((s) => setViewed(s.access.analysis_max != null ? new Set(s.access.analysis_today ?? []) : undefined))
      .catch(() => {});
    return () => ctrl.abort();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hotkey && (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hotkey]);

  // Mở hộp thoại thì đưa con trỏ vào ô tìm
  useEffect(() => {
    if (open) panel.current?.querySelector("input")?.focus();
  }, [open]);

  return (
    <>
      {variant === "bar" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Tìm cổ phiếu (Ctrl+K)"
          className="group relative flex size-10 flex-none cursor-pointer items-center justify-center gap-2.5 rounded-full border border-transparent bg-transparent p-0 text-sm text-fg-2 outline-none transition-colors duration-150 hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-fg/70 xl:w-56 xl:justify-start xl:border-fg/20 xl:bg-fg/10 xl:pr-2 xl:pl-3.5 xl:hover:border-fg/35 xl:hover:bg-fg/15"
        >
          <svg {...ICON} className="flex-none"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.5" y2="16.5" /></svg>
          <span className="hidden flex-1 text-left text-[13px] xl:inline">Tìm kiếm</span>
          <kbd className="hidden rounded-md border border-fg/20 bg-fg/10 px-1.5 py-0.5 font-sans text-[11px] leading-none font-medium text-fg-2 xl:inline">Ctrl K</kbd>
          <HoverTip>Tìm cổ phiếu <kbd className="rounded border border-line px-1 font-sans text-[11px] text-faint">Ctrl K</kbd></HoverTip>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Tìm cổ phiếu (Ctrl+K)"
          title="Tìm cổ phiếu (Ctrl+K)"
          className="group relative flex h-10 w-full flex-none cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-raised/60 px-3 text-[13px] text-muted transition-colors hover:border-line-strong hover:text-fg dock-collapsed:w-10 dock-collapsed:justify-center dock-collapsed:self-center dock-collapsed:px-0"
        >
          <svg {...ICON} className="flex-none"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.5" y2="16.5" /></svg>
          <span className="min-w-0 flex-1 truncate text-left dock-collapsed:sr-only">Tìm cổ phiếu</span>
          <kbd className="rounded border border-line px-1.5 text-[11px] font-sans text-faint dock-collapsed:hidden">Ctrl K</kbd>
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tìm cổ phiếu"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[15vh] backdrop-blur-sm"
          onPointerDown={(e) => { if (!panel.current?.contains(e.target as Node)) close(); }}
        >
          <div ref={panel} className="w-full max-w-xl rounded-2xl border border-glass-edge bg-surface p-3 shadow-2xl">
            <SymbolSearch
              className="sm:max-w-none"
              placeholder="Nhập mã hoặc tên công ty, Enter để mở"
              viewed={viewed}
              onSelect={(symbol) => { close(); router.push(`/co-phieu/${symbol}`); }}
            />
          </div>
        </div>
      )}
    </>
  );
}
