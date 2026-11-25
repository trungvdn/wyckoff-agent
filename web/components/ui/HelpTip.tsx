"use client";

// Dấu (?) giải thích thuật ngữ: rê chuột hoặc bấm để mở (dùng được trên điện thoại), Esc hoặc bấm ra ngoài để đóng.
import { useEffect, useId, useRef, useState } from "react";
import { cx } from "./Card";

export function HelpTip({ term, children, className }: { term: string; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setPinned(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <span ref={box} className={cx("relative inline-flex align-middle", className)}
      onMouseEnter={() => setOpen(true)} onMouseLeave={() => { if (!pinned) setOpen(false); }}>
      <button
        type="button"
        aria-label={`Giải thích: ${term}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          e.preventDefault();          // nằm trong <label>: không chuyển focus sang ô nhập
          setPinned(!pinned);
          setOpen(!pinned);
        }}
        className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-line-strong text-[10px] leading-none font-semibold text-muted hover:border-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
      >
        ?
      </button>
      {open && (
        <span id={id} role="tooltip"
          className="absolute top-5 left-1/2 z-30 w-60 max-w-[80vw] -translate-x-1/2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-left text-xs leading-relaxed font-normal text-fg-2 normal-case shadow-lg">
          <span className="mb-0.5 block font-semibold text-fg">{term}</span>
          {children}
        </span>
      )}
    </span>
  );
}
