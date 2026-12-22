"use client";

// Mảnh dùng chung của các form lệnh (kiểu ô nhập, đọc giá, câu lỗi, hộp thoại). Tách khỏi OrderTicket.tsx để Đầu tư giả
// lập và trang khác không phải tải kèm form đặt lệnh DNSE, hộp OTP.
import { useEffect, useRef } from "react";
import { ApiError } from "@/lib/api";

export const inputCls =
  "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg outline-none focus:border-muted";

/** "27,05" hoặc "27.05" -> 27.05; không hợp lệ -> null. */
export function parsePrice(raw: string): number | null {
  const v = Number(raw.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function errMessage(err: unknown, fallback: string): { message: string; code?: string } {
  return err instanceof ApiError ? { message: err.message, code: err.code } : { message: fallback };
}

/** Hộp thoại gốc `<dialog>` mở bằng showModal như các hộp khác của Danh mục. */
export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      className="m-auto w-[520px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] font-semibold">{label}</p>
        {children}
      </div>
    </dialog>
  );
}
