"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/ui/Card";

const noop = () => () => undefined;

/**
 * Ngăn chi tiết trượt từ phải (toàn màn hình trên điện thoại). Gắn vào `document.body` để không bị khung cha có
 * `backdrop-filter`, `overflow` cắt. Esc, bấm nền tối hoặc nút X để đóng; focus vào ngăn khi mở và trả lại phần tử cũ khi đóng.
 */
export function Drawer({ open, onClose, title, subtitle, children, footer }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open]);
  if (!mounted || !open) return null;
  return createPortal(
    <div data-touch-fields="" className="fixed inset-0 z-[60] flex justify-end">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/55 transition-opacity duration-150 starting:opacity-0" />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} tabIndex={-1}
        className={cx("relative flex h-full w-full max-w-[440px] flex-col border-l border-line bg-surface text-sm text-fg shadow-2xl outline-none",
          "motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:translate-x-full")}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="m-0 text-base font-semibold">{title}</h2>
            {subtitle && <div className="text-xs text-muted">{subtitle}</div>}
          </div>
          <button type="button" aria-label="Đóng" onClick={onClose}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted max-sm:size-10 hover:bg-raised hover:text-fg">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Danh sách nhãn – giá trị trong ngăn chi tiết; `strong` tô đậm dòng tổng. */
export function DetailList({ rows, title }: { rows: { label: ReactNode; value: ReactNode; tone?: string; strong?: boolean }[]; title?: string }) {
  return (
    <section className="flex flex-col gap-1.5">
      {title && <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>}
      <dl className="m-0 flex flex-col divide-y divide-line rounded-lg border border-line bg-sunken/50">
        {rows.map((r, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 px-3 py-2">
            <dt className="text-muted">{r.label}</dt>
            <dd className={cx("m-0 text-right font-mono tabular-nums", r.strong && "font-semibold", r.tone ?? "text-fg")}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
