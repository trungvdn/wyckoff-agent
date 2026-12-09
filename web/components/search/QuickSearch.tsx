"use client";

// Tìm mã nhanh ở thanh trên cùng (layout/TopNav.tsx): nút dạng ô lõm có kính lúp, chữ "Tìm mã..." và phím tắt; bấm, hoặc
// nhấn Ctrl+K / ⌘K / "/" (khi không gõ trong ô nhập) mở hộp tìm ở giữa trên trang. Chọn mã thì mở trang Phân tích cơ bản
// của mã đó, như mặc định của menu Công cụ. Hộp dùng lại ô SymbolSearch (#90): danh sách mã tải một lần, lọc ở trình duyệt.
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/ui/Card";
import { fundamentalHref } from "@/lib/market";
import { SymbolSearch } from "./SymbolSearch";

const noop = () => () => {};
/** Máy Mac thì phím tắt hiện ⌘K, máy khác Ctrl K. Phía server chưa biết: giữ chỗ bằng Ctrl K. */
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Đang gõ trong ô nhập, vùng soạn thảo: phím "/" là chữ, không mở hộp. */
function typing(t: EventTarget | null) {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT";
}

export function QuickSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const mac = useSyncExternalStore(noop, isMac, () => false);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  // Phím tắt toàn trang
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Hộp đang mở: Esc đóng và trả focus về nút, khóa cuộn trang
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open, close]);

  const shortcut = mac ? "⌘K" : "Ctrl K";
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+K Meta+K /"
        aria-label="Tìm mã cổ phiếu"
        className={cx(
          // Cao 32px như mọi phần tử vùng tiện ích, nền bán trong suốt hòa vào thanh (10/12/2026)
          "group relative flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-nav-edge bg-nav-chip text-fg-2 outline-none",
          "transition-colors duration-150 hover:bg-nav-chip-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-fg/70",
          // Màn hẹp: chỉ còn kính lúp trong ô vuông; từ 1440px hiện chữ và phím tắt
          "w-8 justify-center min-[1440px]:w-48 min-[1440px]:justify-start min-[1440px]:pr-1.5 min-[1440px]:pl-2.5",
        )}
      >
        <Search aria-hidden="true" className="size-3.5 flex-none" />
        <span className="hidden flex-1 text-left text-xs text-muted min-[1440px]:inline">Tìm mã...</span>
        <kbd className="hidden items-center rounded border border-nav-edge bg-nav-chip px-1.5 py-0.5 font-sans text-[10px] leading-none font-medium text-muted min-[1440px]:inline-flex">
          {shortcut}
        </kbd>
      </button>
      {open && mounted && createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
          <div aria-hidden="true" onClick={close} className="absolute inset-0 bg-black/60" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm mã cổ phiếu"
            className="relative w-full max-w-lg rounded-xl border border-line-strong bg-surface p-3 shadow-2xl motion-safe:animate-dialog-in"
          >
            <SymbolSearch
              wide
              autoFocus
              placeholder="Nhập mã hoặc tên công ty, ví dụ HPG"
              onSelect={(sym) => { setOpen(false); router.push(fundamentalHref(sym)); }}
            />
            <p className="m-0 mt-2.5 flex items-center gap-3 px-1 text-xs text-muted">
              <span><kbd className="font-sans font-semibold text-fg-2">↑ ↓</kbd> chọn</span>
              <span><kbd className="font-sans font-semibold text-fg-2">Enter</kbd> mở phân tích</span>
              <span><kbd className="font-sans font-semibold text-fg-2">Esc</kbd> đóng</span>
            </p>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
