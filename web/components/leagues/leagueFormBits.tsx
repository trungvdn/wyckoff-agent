"use client";

// Phần dùng chung của form Tạo giải nhóm và hộp Chỉnh sửa luật chơi (#102): ô chọn, nhãn, hộp thoại có đầu và chân cố định.
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtVndWords } from "@/lib/format";

export const formLabel = "mb-2 block p-0 text-sm font-medium text-fg-2";
export const formField = "block h-[46px] w-full min-w-0 rounded-lg border bg-sunken px-3 text-fg placeholder:text-muted hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";
export const formBtn = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted";
export const formPrimary = cx(formBtn, "bg-pos text-on-pos hover:bg-pos-hover");
export const formGhost = cx(formBtn, "border border-line-strong text-fg hover:bg-raised");
/** "100 triệu đ": đủ ngắn cho ba ô trên điện thoại */
export const capitalText = (vnd: number) => fmtVndWords(vnd).replace("đồng", "đ");

/** Hàng ô chọn một. `sub`: dòng phụ và chấm tròn ở góc (ô Thời lượng); không có thì chữ nằm giữa ô */
export function Choices<T extends string | number | null>({ name, label, value, items, onChange, cols }: {
  name: string; label: string; value: T; items: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void; cols: string;
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={formLabel}>{label}</legend>
      <div className={cx("grid gap-1.5 sm:gap-2.5", cols)}>
        {items.map((it) => {
          const on = it.value === value;
          return (
            <label key={String(it.value)} className={cx("relative min-w-0 cursor-pointer rounded-[9px] border tabular-nums transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pos",
              it.sub ? "px-1.5 py-2.5 text-center sm:px-[15px] sm:py-[13px] sm:text-left" : "grid min-h-11 place-content-center px-1 text-center",
              on ? "border-pos bg-pos-soft" : "border-line-strong bg-sunken hover:border-muted")}>
              <input type="radio" name={name} className="sr-only" checked={on} onChange={() => onChange(it.value)} />
              <span className={cx("block font-semibold", it.sub ? "text-sm sm:text-base" : "text-[13px] sm:text-sm", on ? "text-pos" : "text-fg")}>{it.label}</span>
              {it.sub && <span className="mt-0.5 block text-xs text-muted sm:text-[13px]">{it.sub}</span>}
              {it.sub && (
                <span aria-hidden="true" className={cx("absolute top-[13px] right-3 grid size-4 place-items-center rounded-full border max-sm:hidden", on ? "border-pos" : "border-muted")}>
                  {on && <span className="size-2.5 rounded-full bg-pos" />}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Hộp thoại của form: Esc, bấm nền hoặc nút X để đóng (`locked`: đang gửi thì không đóng được) */
export function FormDialog({ title, foot, children, onClose, locked }: {
  title: string; foot: ReactNode; children: ReactNode; onClose: () => void; locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onCancel={(e) => { if (locked) e.preventDefault(); }}
      onClick={(e) => { if (e.target === ref.current && !locked) ref.current?.close(); }}
      className="m-auto max-h-[92dvh] w-[570px] max-w-[94vw] overflow-y-auto rounded-[14px] border border-line bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm motion-safe:animate-dialog-in">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-3.5 py-2.5 sm:px-[22px]">
        <h2 id={id} className="m-0 text-base font-semibold tracking-tight sm:text-lg">{title}</h2>
        <button type="button" aria-label="Đóng" disabled={locked} onClick={() => ref.current?.close()} className="-mr-2 grid size-10 flex-none cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
          <X className="size-[18px]" aria-hidden="true" />
        </button>
      </div>
      <div className="px-3.5 py-3.5 sm:px-[22px] sm:py-5">{children}</div>
      <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-line bg-surface px-3.5 py-3 sm:px-[22px] sm:py-4">{foot}</div>
    </dialog>
  );
}
