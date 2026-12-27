"use client";

// Dấu (?) giải thích thuật ngữ: rê chuột hoặc bấm để mở (dùng được trên điện thoại), Esc hoặc bấm ra ngoài để đóng.
import { HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cx } from "./Card";

/** Bề rộng tooltip kiểu `float`, px */
const FLOAT_W = 272;

/** `icon`: nút là icon HelpCircle (cạnh tiêu đề trang) thay cho chấm tròn (?) nhỏ cạnh nhãn, tooltip rộng hơn.
 *  `align="right"`: tooltip của icon mở về bên trái (icon nằm sát mép phải màn hình).
 *  `float`: tooltip bám theo màn hình (position fixed) nên không bị khung cuộn chứa nó cắt mất, tự lật lên khi sát đáy;
 *  cuộn trang thì đóng.
 *  `label`: cả nhãn là nút mở giải thích, dấu (?) đứng sau (`mark` thay dấu này bằng icon khác); `quiet`: điện thoại bỏ dấu (?), nhãn gạch chân chấm. */
export function HelpTip({ term, children, className, icon = false, align = "left", float = false, label, mark, quiet = false }: {
  term: string; children: React.ReactNode; className?: string; icon?: boolean; align?: "left" | "right"; float?: boolean;
  label?: React.ReactNode; mark?: React.ReactNode; quiet?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<React.CSSProperties | undefined>();
  const show = () => {
    const r = float ? box.current?.getBoundingClientRect() : null;
    if (r) {
      const width = Math.min(FLOAT_W, window.innerWidth - 16);
      const left = Math.min(Math.max(r.left + r.width / 2 - width / 2, 8), window.innerWidth - width - 8);
      setAt({ left, width, ...(r.bottom > window.innerHeight * 0.6 ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setPinned(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(); } };   // hộp thoại chứa nó vẫn mở
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    if (float) window.addEventListener("scroll", close, { capture: true, passive: true });
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, float]);

  return (
    <span ref={box} className={cx("relative inline-flex align-middle", className)}
      onMouseEnter={show} onMouseLeave={() => { if (!pinned) setOpen(false); }}>
      <button
        type="button"
        aria-label={`Giải thích: ${term}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          e.preventDefault();          // nằm trong <label>: không chuyển focus sang ô nhập
          setPinned(!pinned);
          if (pinned) setOpen(false); else show();
        }}
        className={label != null
          ? "relative inline-flex cursor-pointer items-center gap-1.5 rounded text-left before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-[''] hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos"
          : icon
          ? "inline-flex cursor-pointer items-center justify-center rounded-full text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
          : "relative inline-flex h-4 w-4 cursor-pointer before:absolute before:-inset-3 before:content-[''] wide:before:-inset-1 items-center justify-center rounded-full border border-line-strong text-xs leading-none font-semibold text-muted hover:border-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"}
      >
        {label != null ? (
          <>
            <span className={cx("inline-flex items-center gap-1.5", quiet && "max-sm:underline max-sm:decoration-faint max-sm:decoration-dotted max-sm:underline-offset-4")}>{label}</span>
            {mark ?? <HelpCircle aria-hidden="true" className={cx("size-3.5 flex-none", quiet && "max-sm:hidden")} strokeWidth={1.75} />}
          </>
        ) : icon ? <HelpCircle aria-hidden="true" className="size-[18px]" strokeWidth={1.75} /> : "?"}
      </button>
      {open && (
        <span id={id} role="tooltip" style={float ? at : undefined}
          className={cx(float ? "fixed z-50 whitespace-normal" : "absolute z-30 max-w-[80vw]", " rounded-lg border border-line-strong bg-raised px-3 py-2 text-left text-xs leading-relaxed font-normal text-fg-2 normal-case shadow-lg",
            float ? undefined : icon ? cx("top-7 w-80", align === "right" ? "right-0" : "left-0") : "top-5 left-1/2 w-60 -translate-x-1/2")}>
          <span className="mb-0.5 block font-semibold text-fg">{term}</span>
          {children}
        </span>
      )}
    </span>
  );
}
