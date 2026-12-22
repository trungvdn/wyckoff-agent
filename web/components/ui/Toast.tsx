"use client";

// Thông báo nổi góc dưới bên phải, tự ẩn sau 5 giây (đặt lệnh giả lập thành công...). `tone: "error"` cho lỗi: biểu
// tượng, vạch màu đỏ và `role="alert"` để trình đọc màn hình báo ngay; lỗi giữ 8 giây cho người dùng kịp đọc. Gắn vào document.body để
// không bị khung cha (overflow, transform) cắt. Mỗi thông báo mới có `id` mới để hiện lại và đếm giờ lại từ đầu.
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

export type ToastMessage = { id: number; text: string; tone?: "success" | "error" };

const HIDE_MS = 5_000;
const ERROR_HIDE_MS = 8_000;
const noop = () => () => {};

export function Toast({ toast }: { toast: ToastMessage | null }) {
  const [hidden, setHidden] = useState<number | null>(null);
  // Chỉ dựng portal ở trình duyệt (server không có document)
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const id = toast?.id ?? null;
  const error = toast?.tone === "error";

  useEffect(() => {
    if (id == null) return;
    const t = setTimeout(() => setHidden(id), error ? ERROR_HIDE_MS : HIDE_MS);
    return () => clearTimeout(t);
  }, [id, error]);

  if (!mounted || !toast || toast.id === hidden) return null;
  return createPortal(
    // data-floating-bottom: nút Hỗ trợ và góp ý (SupportWidget) dịch lên trên khi có thông báo ở góc này
    <div role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"} data-floating-bottom="" key={toast.id}
      className="fixed right-4 bottom-4 z-50 max-wide:[body:has([data-desk-bar])_&]:bottom-[84px] flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3 overflow-hidden rounded-xl border border-line-strong bg-raised py-3 pr-2 pl-3.5 text-sm text-fg shadow-xl motion-safe:animate-toast-in">
      {/* Vạch màu bên trái nhận diện thành công (xanh) hay lỗi (đỏ) */}
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${error ? "bg-neg" : "bg-pos"}`} />
      <span aria-hidden="true" className={`grid size-6 flex-none place-items-center rounded-full ${error ? "bg-neg/12 text-neg" : "bg-pos/12 text-pos"}`}>
        {error ? <CircleAlert className="size-4" strokeWidth={2} /> : <CheckCircle2 className="size-4" strokeWidth={2} />}
      </span>
      <p className="m-0 min-w-0 flex-1 pt-0.5 leading-snug break-words">{toast.text}</p>
      <button type="button" aria-label="Đóng thông báo" onClick={() => setHidden(toast.id)}
        className="-my-1.5 grid size-10 flex-none cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition-colors hover:bg-fg/10 hover:text-fg">
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>,
    document.body,
  );
}
