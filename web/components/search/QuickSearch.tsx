"use client";

// Tìm mã nhanh ở thanh trên cùng (layout/TopNav.tsx): nút dạng ô lõm có kính lúp, chữ "Tìm mã..." và phím tắt; bấm, hoặc
// nhấn Ctrl+K / ⌘K / "/" (khi không gõ trong ô nhập) mở hộp tìm ở giữa trên trang. Chọn mã thì mở trang Phân tích cơ bản
// của mã đó, như mặc định của menu Công cụ. Hộp dùng lại ô SymbolSearch (#90): danh sách mã tải một lần, lọc ở trình duyệt.
import { Search, X, ChartNoAxesCombined } from "lucide-react";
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

/** Mở hộp tìm từ nơi khác (nút trong ngăn kéo điện thoại). */
const OPEN_EVENT = "wyckoff:quick-search";

/** Ô tìm ở đầu ngăn kéo điện thoại: dưới 768px thanh trên cùng nhường chỗ cho ô tài khoản. `onOpen` đóng ngăn kéo. */
export function DrawerSearchButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => { onOpen(); window.dispatchEvent(new Event(OPEN_EVENT)); }}
      className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line-strong bg-sunken px-3 text-left text-sm text-fg-2 transition-colors hover:border-muted hover:text-fg"
    >
      <Search aria-hidden="true" className="size-[18px] flex-none" />
      Tìm mã cổ phiếu
    </button>
  );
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
        if (open) close(); else setOpen(true);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => { document.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_EVENT, onOpen); };
  }, [open, close]);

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
          // Ô lõm cao 40px, là phần tử duy nhất có nền sẵn cạnh nút chính (22/12/2026). Dưới 768px nút nằm trong ngăn kéo
          "group relative hidden h-10 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border-0 text-fg-2 outline-none md:flex",
          "transition-colors duration-150 hover:text-fg focus-visible:ring-2 focus-visible:ring-fg/70",
          // Dưới 1500px chỉ còn kính lúp không nền; rộng hơn hiện chữ và phím tắt
          "w-10 justify-center bg-transparent hover:bg-nav-chip-hover min-[1500px]:w-[216px] min-[1500px]:justify-start min-[1500px]:bg-nav-well min-[1500px]:px-3 min-[1500px]:hover:bg-nav-well-hover",
        )}
      >
        <Search aria-hidden="true" className="size-[18px] flex-none" />
        <span className="hidden flex-1 text-left text-[13px] min-[1500px]:inline">Tìm mã cổ phiếu</span>
        <kbd className="hidden font-sans text-[11px] font-medium text-fg-2 min-[1500px]:inline">
          {shortcut}
        </kbd>
      </button>
      {open && mounted && createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-4 sm:pt-[12dvh]">
          <div aria-hidden="true" onClick={close} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm mã cổ phiếu"
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              e.preventDefault();
              e.currentTarget.querySelector<HTMLElement>(e.target instanceof HTMLInputElement ? "button" : "input")?.focus();
            }}
            className="relative max-h-[calc(100dvh-3rem)] sm:max-h-[80dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line-strong bg-surface p-4 shadow-2xl motion-safe:animate-dialog-in"
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
              <ChartNoAxesCombined aria-hidden="true" className="size-5 text-pos-hover" />
              Phân tích cổ phiếu
              <button type="button" aria-label="Đóng tìm kiếm" onClick={close}
                className="ml-auto grid size-8 max-md:size-11 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg">
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <SymbolSearch
              wide
              autoFocus
              placeholder="Tìm mã hoặc tên công ty"
              onSelect={(sym) => { setOpen(false); router.push(fundamentalHref(sym)); }}
            />
            <p className="m-0 mt-3 hidden items-center gap-4 border-t border-line pt-3 sm:flex text-xs text-muted">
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
