"use client";

// Thông báo nổi góc dưới bên phải, tự ẩn sau 5 giây (đặt lệnh giả lập thành công...). Gắn vào document.body để
// không bị khung cha (overflow, transform) cắt. Mỗi thông báo mới có `id` mới để hiện lại và đếm giờ lại từ đầu.
import { CheckCircle2, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

export type ToastMessage = { id: number; text: string };

const HIDE_MS = 5_000;
const noop = () => () => {};

export function Toast({ toast }: { toast: ToastMessage | null }) {
  const [hidden, setHidden] = useState<number | null>(null);
  // Chỉ dựng portal ở trình duyệt (server không có document)
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const id = toast?.id ?? null;

  useEffect(() => {
    if (id == null) return;
    const t = setTimeout(() => setHidden(id), HIDE_MS);
    return () => clearTimeout(t);
  }, [id]);

  if (!mounted || !toast || toast.id === hidden) return null;
  return createPortal(
    // data-floating-bottom: nút Hỗ trợ và góp ý (SupportWidget) dịch lên trên khi có thông báo ở góc này
    <div role="status" aria-live="polite" data-floating-bottom=""
      className="fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] items-start gap-2 rounded-lg border border-line-strong bg-raised px-3 py-2.5 text-sm text-fg shadow-lg">
      <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 flex-none text-pos" strokeWidth={2} />
      <p className="m-0 min-w-0 flex-1 break-words">{toast.text}</p>
      <button type="button" aria-label="Đóng thông báo" onClick={() => setHidden(toast.id)}
        className="flex-none cursor-pointer rounded text-muted hover:text-fg">
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>,
    document.body,
  );
}
