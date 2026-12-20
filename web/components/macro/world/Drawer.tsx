"use client";

// Ngăn bên phải của trang Vĩ mô Thế giới (Tác động tới Việt Nam, chi tiết sự kiện lịch): khóa cuộn nền, Esc hoặc bấm
// nền để đóng, focus vào nút Đóng khi mở và trả về phần tử đã mở khi đóng. Màn hẹp chiếm hết chiều ngang. Ngăn phủ lên
// trang (fixed, nền tối mờ), không đẩy hay co bảng bên dưới. Có `nav` thì ArrowUp / ArrowDown và nút ↑ ↓ trên đầu ngăn
// chuyển sang mục trước, sau của danh sách đang xem mà không phải đóng ngăn.
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Điều hướng trong ngăn: vị trí (từ 1) trên tổng số mục, mục trước, mục sau (null khi đã ở đầu, cuối). */
export interface DrawerNav { index: number; count: number; onPrev: (() => void) | null; onNext: (() => void) | null }

const NAV_BTN = "grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 " +
  "hover:enabled:bg-raised hover:enabled:text-fg focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-default disabled:opacity-35";

export function Drawer({ open, title, subtitle, onClose, children, footer, head, nav, sheet = false }: {
  open: boolean; title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode;
  /** hàng nút cố định cuối ngăn */
  footer?: ReactNode;
  /** khối số chính dưới tiêu đề (giá trị, biến động, trạng thái) */
  head?: ReactNode;
  nav?: DrawerNav;
  /** Màn hẹp (dưới md) mở từ đáy lên, cao theo nội dung (bộ lọc của FilterSheet); màn rộng vẫn là ngăn bên phải. */
  sheet?: boolean;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLElement>(null);
  // Esc, ↑ ↓ đọc onClose, nav mới nhất qua ref: hiệu ứng chỉ chạy lại khi mở, đóng (chạy lại mỗi lần cha vẽ sẽ trả
  // focus về phần tử đã mở rồi kéo lại nút Đóng, nhảy focus khi chuyển mục)
  const navRef = useRef(nav);
  const closeFn = useRef(onClose);
  useEffect(() => { navRef.current = nav; closeFn.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { closeFn.current(); return; }
      // giữ Tab trong ngăn (focus trap): đi vòng từ phần tử cuối về đầu và ngược lại
      if (e.key === "Tab" && boxRef.current) {
        const f = [...boxRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex='-1'])")]
          .filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || !boxRef.current.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      const n = navRef.current;
      const t = e.target as HTMLElement | null;
      if (!n || e.altKey || e.ctrlKey || e.metaKey || t?.closest("input, select, textarea, [role=slider]")) return;
      const go = e.key === "ArrowUp" ? n.onPrev : n.onNext;
      e.preventDefault();
      go?.();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className={cx("fixed inset-0 z-50 flex justify-end", sheet && "max-md:items-end")}>
      <button type="button" aria-label="Đóng ngăn chi tiết" tabIndex={-1} onClick={onClose}
        className="absolute inset-0 cursor-default bg-bg/45 motion-safe:animate-drawer-fade" />
      <aside ref={boxRef} role="dialog" aria-modal="true" aria-label={title}
        className={cx("relative flex h-full w-full flex-col border-l border-line-strong bg-surface shadow-2xl motion-safe:animate-macro-panel-in sm:max-w-[min(620px,calc(100vw-48px))] min-[1800px]:max-w-[640px]",
          sheet && "md:max-w-[420px] max-md:h-auto max-md:max-h-[85dvh] max-md:max-w-none max-md:rounded-t-xl max-md:border-t max-md:border-l-0 max-md:pb-[env(safe-area-inset-bottom)]")}>
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="m-0 text-lg leading-snug font-semibold text-fg">{title}</h2>
            {subtitle && <div className="text-xs text-muted tabular-nums">{subtitle}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {nav && nav.count > 1 && (
              <>
                <span className="mr-1 font-mono text-xs text-muted tabular-nums" aria-live="polite">{nav.index}/{nav.count}</span>
                <button type="button" aria-label="Mục trước (phím ↑)" title="Mục trước (↑)" disabled={!nav.onPrev} onClick={() => nav.onPrev?.()} className={NAV_BTN}>
                  <ChevronUp className="size-4" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Mục sau (phím ↓)" title="Mục sau (↓)" disabled={!nav.onNext} onClick={() => nav.onNext?.()} className={NAV_BTN}>
                  <ChevronDown className="size-4" aria-hidden="true" />
                </button>
              </>
            )}
            <button ref={closeRef} type="button" aria-label="Đóng" onClick={onClose} className={NAV_BTN}>
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </header>
        {head && <div className="border-b border-line px-5 py-3">{head}</div>}
        <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-4 text-sm leading-relaxed text-fg-2">{children}</div>
        {footer && <footer className="flex flex-wrap gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}

/** Mục trong ngăn: tiêu đề nhỏ đánh số và nội dung. */
export function DrawerSection({ n, title, children }: { n?: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="m-0 flex items-center gap-2 text-xs font-semibold text-muted">
        {n != null && <span className="grid size-5 place-items-center rounded bg-sunken font-mono text-xs text-fg-2 tabular-nums">{n}</span>}
        {title}
      </h3>
      <div className="text-sm text-fg-2">{children}</div>
    </section>
  );
}
