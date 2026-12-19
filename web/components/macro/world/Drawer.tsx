"use client";

// Ngăn bên phải của trang Vĩ mô Thế giới (Tác động tới Việt Nam, chi tiết sự kiện lịch): khóa cuộn nền, Esc hoặc bấm
// nền để đóng, focus vào nút Đóng khi mở và trả về phần tử đã mở khi đóng. Màn hẹp chiếm hết chiều ngang.
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function Drawer({ open, title, subtitle, onClose, children, footer, head }: {
  open: boolean; title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode;
  /** hàng nút cố định cuối ngăn */
  footer?: ReactNode;
  /** khối số chính dưới tiêu đề (giá trị, biến động, trạng thái) */
  head?: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Đóng ngăn chi tiết" tabIndex={-1} onClick={onClose}
        className="absolute inset-0 cursor-default bg-bg/70 backdrop-blur-[2px] motion-safe:animate-drawer-fade" />
      <aside role="dialog" aria-modal="true" aria-label={title}
        className="relative flex h-full w-full max-w-[540px] flex-col border-l border-line-strong bg-surface shadow-2xl motion-safe:animate-macro-panel-in">
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="m-0 text-lg leading-snug font-semibold text-fg">{title}</h2>
            {subtitle && <div className="text-xs text-muted tabular-nums">{subtitle}</div>}
          </div>
          <button ref={closeRef} type="button" aria-label="Đóng" onClick={onClose}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>
        {head && <div className="border-b border-line px-5 py-3">{head}</div>}
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-fg-2">{children}</div>
        {footer && <footer className="flex flex-wrap gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}

/** Mục trong ngăn: tiêu đề nhỏ đánh số và nội dung. */
export function DrawerSection({ n, title, children }: { n?: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="m-0 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
        {n != null && <span className="grid size-5 place-items-center rounded bg-sunken font-mono text-[11px] text-fg-2 tabular-nums">{n}</span>}
        {title}
      </h3>
      <div className="text-sm text-fg-2">{children}</div>
    </section>
  );
}
