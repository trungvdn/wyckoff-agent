"use client";

// Mảnh ghép chung của tab Danh mục: nút, tiêu đề khung, ô mã, hộp thoại.
import { ArrowLeft, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import css from "./Portfolio.module.css";
import { SymbolMark } from "./SymbolMark";

export const BOX = "rounded-[10px] bg-sunken p-3.5";
export const BTN = "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold whitespace-nowrap text-fg transition-colors hover:enabled:border-muted hover:enabled:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-45";
export const LINK_BTN = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] text-muted transition-colors hover:enabled:text-fg focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-45";

/** Hàng đầu khung Cân tỷ trọng, Thử kịch bản, cùng chỗ với tiêu đề bảng Vị thế: nút về bảng, tên khung, nút riêng của khung. */
export function SheetHead({ id, title, count, onBack, children }: { id: string; title: string; count?: number; onBack: () => void; children?: ReactNode }) {
  return (
    <div className={css.topline}>
      <div className={css.heading}>
        <button type="button" aria-label="Về bảng vị thế" title="Về bảng vị thế" onClick={onBack} className={css.back}><ArrowLeft aria-hidden="true" className="size-4" /></button>
        <h2 id={id}>{title}{count != null && <> <em>{fmtInt(count)}</em></>}</h2>
      </div>
      {children}
    </div>
  );
}

/** Ô mã của một dòng: hình, mã, tên ngắn như bảng Vị thế, không bấm được. */
export const SymbolCell = ({ symbol, name }: { symbol: string; name?: string }) => (
  <span className={css.identity}><SymbolMark symbol={symbol} /><span>{symbol}{name && <small>{name}</small>}</span></span>
);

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
