"use client";

// Mảnh ghép chung của tab Danh mục: khung, hộp thoại, nhãn trạng thái, nút chọn nhỏ.
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export function Panel({ className, ...rest }: ComponentProps<"section">) {
  return <section {...rest} className={cx("min-w-0 rounded-[14px] border border-line bg-surface", className)} />;
}

export const PAD = "p-4 sm:p-5";
export const BOX = "rounded-[10px] bg-sunken p-3.5";
/** Hai cột của cả ba phần: nội dung chính và khung bên phải. */
export const SPLIT = "grid items-start gap-3 sm:gap-4 wide:grid-cols-[minmax(0,1.95fr)_minmax(340px,1fr)]";
export const BTN = "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold whitespace-nowrap text-fg transition-colors hover:enabled:border-muted hover:enabled:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-45";
export const BTN_MAIN = "inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-pos px-3 text-sm font-semibold whitespace-nowrap text-on-pos transition-colors hover:enabled:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-45";
export const LINK_BTN = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] text-muted transition-colors hover:enabled:text-fg focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-45";

export function Heading({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="m-0 text-base font-semibold text-fg sm:text-[17px]">{children}</h2>;
}

export const Dot = ({ className }: { className?: string }) => <span aria-hidden="true" className={cx("inline-block size-[7px] flex-none rounded-full", className ?? "bg-current")} />;

/** Nhãn trạng thái: màu chữ quyết định cả nền nhạt. */
export function Pill({ tone, children, title }: { tone: string; children: ReactNode; title?: string }) {
  return <span title={title} className={cx("inline-flex items-center rounded-md bg-current/10 px-1.5 py-1 text-[11px] leading-none font-semibold whitespace-nowrap sm:px-2 sm:text-xs", tone)}>{children}</span>;
}

/** Nhóm nút chọn một (số phiên, mức VN-Index). */
export function Choices<T extends number>({ label, options, value, text, onPick }: { label: string; options: readonly T[]; value: number; text: (v: T) => string; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((v) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}
          className={cx("h-8 cursor-pointer rounded-lg border px-2 text-xs font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-pos max-wide:h-10 sm:px-2.5 wide:h-7",
            v === value ? "border-transparent bg-pos-soft text-pos" : "border-line text-muted hover:border-muted hover:text-fg")}>{text(v)}</button>
      ))}
    </div>
  );
}

/** Hộp thoại nhỏ: Esc, bấm nền hoặc nút Đóng để đóng. Nằm trong khung tab nên cũng theo nút Ẩn số tiền. */
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className="m-auto max-h-[92dvh] w-[430px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[14px] border border-line bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm motion-safe:animate-dialog-in">
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="m-0 text-[17px] font-semibold">{title}</h2>
          <button type="button" aria-label="Đóng" onClick={() => ref.current?.close()} className="-mr-2 grid size-10 flex-none cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
            <X aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Một dòng nhãn, số trong khung bên phải và hộp thoại. */
export function Line({ label, value, tone, className }: { label: string; value: string; tone?: string; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 text-right font-semibold whitespace-nowrap tabular-nums", tone ?? "text-fg", className)}>{value}</dd>
    </div>
  );
}
