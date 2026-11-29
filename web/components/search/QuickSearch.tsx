"use client";

// Tìm nhanh cổ phiếu từ Sidebar (nút kính lúp hoặc Ctrl/Cmd+K): hộp thoại với ô tìm theo mã, tên công ty (#90),
// chọn thì mở trang `/co-phieu/<mã>`. Esc, bấm nền hoặc chọn xong thì đóng.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { SymbolSearch } from "@/components/search/SymbolSearch";
import { getSubscription } from "@/lib/api";

const ICON = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", width: 18, height: 18, "aria-hidden": true } as const;

export function QuickSearch() {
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
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Mở hộp thoại thì đưa con trỏ vào ô tìm
  useEffect(() => {
    if (open) panel.current?.querySelector("input")?.focus();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Tìm cổ phiếu (Ctrl+K)"
        title="Tìm cổ phiếu (Ctrl+K)"
        className={cx(
          "group relative flex h-10 flex-none cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-raised/60 px-3 text-[13px] text-muted transition-colors hover:border-line-strong hover:text-fg",
          "max-xl:hidden menu-side:w-full xl:dock-collapsed:w-10 xl:dock-collapsed:justify-center xl:dock-collapsed:self-center xl:dock-collapsed:px-0",
          // Menu hàng trên cùng: mục menu cùng hàng với logo nên ô tìm chỉ còn icon (title, Ctrl+K vẫn dùng được),
          // đứng sau cụm mục menu, trước các nút bên phải
          "menu-top:order-1 menu-top:w-10 menu-top:justify-center menu-top:px-0",
        )}
      >
        <svg {...ICON} className="flex-none"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.5" y2="16.5" /></svg>
        <span className="min-w-0 flex-1 truncate text-left menu-top:sr-only xl:dock-collapsed:sr-only">Tìm cổ phiếu</span>
        <kbd className="rounded border border-line px-1.5 text-[11px] font-sans text-faint menu-top:hidden xl:dock-collapsed:hidden">Ctrl K</kbd>
      </button>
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
