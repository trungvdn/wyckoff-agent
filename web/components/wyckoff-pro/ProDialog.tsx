"use client";

// Khung hộp thoại của trang Phương pháp Wyckoff: `<dialog>` gốc nên Esc, giữ focus, nền mờ do trình duyệt lo. Chỉ gắn vào
// trang khi đang mở; phần tử có `data-autofocus` nhận focus đầu tiên. Tiêu đề (kèm nút Đóng) và hàng nút `foot` đứng yên, chỉ phần
// giữa cuộn; màn điện thoại là tấm trượt từ mép dưới, nằm trên bàn phím ảo.
import { useEffect, useId, useRef, type MouseEvent, type ReactNode, type RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { ProIcon, type ProIconName } from "./ProIcon";
import css from "./Pro.module.css";

/** Bấm vào nền mờ ngoài hộp (phần đệm bên trong hộp không tính). */
export function clickedBackdrop(e: MouseEvent<HTMLDialogElement>): boolean {
  if (e.target !== e.currentTarget) return false;
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}

/** Bàn phím ảo che một phần cửa sổ mà `dvh` không đổi: ghi chiều cao còn thấy (`--seen`) và phần bị che ở dưới (`--covered`) để hộp co
 *  lại, nút chính vẫn bấm được. */
export function useSeenArea(ref: RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    const el = ref.current, view = window.visualViewport;
    if (!open || !el || !view) return;
    const fit = () => {
      if (view.scale > 1.01) return;                // đang phóng to bằng hai ngón: giữ nguyên cỡ hộp
      el.style.setProperty("--seen", `${Math.round(view.height)}px`);
      el.style.setProperty("--covered", `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [ref, open]);
}

export const CloseButton = () => (
  <button type="button" aria-label="Đóng" className={cx(css.close, "text-[25px] leading-none")} onClick={(e) => e.currentTarget.closest("dialog")?.close()}>×</button>
);

export const DialogBody = ({ foot, children }: { foot?: ReactNode; children: ReactNode }) => (
  <>
    <div className={css.entry}>{children}</div>
    {foot && <div className={css.dialogFoot}>{foot}</div>}
  </>
);

/** `panel`: hộp có biểu tượng và dải tiêu đề như hộp Wyckoff AI (Đánh giá kịch bản, Tạo cảnh báo giá); `narrow` là bản 610px. */
export function ProDialog({ title, sub, badge, icon, variant, foot, raw = false, short = false, onClose, children }: {
  title: string; sub?: ReactNode; badge?: string; icon?: ProIconName; variant?: "wide" | "table" | "panel" | "narrow";
  /** Hàng nút chính, luôn thấy khi phần giữa cuộn */
  foot?: ReactNode;
  /** `children` tự dựng phần cuộn (`DialogBody`), dùng khi hàng nút cần trạng thái của phần giữa */
  raw?: boolean;
  /** Hộp `narrow` cao theo nội dung thay vì cao cố định: chỉ có một câu thông báo */
  short?: boolean;
  onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<Element | null>(null);
  const id = useId();
  useSeenArea(ref, true);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) {
      openerRef.current = document.activeElement;
      d.showModal();
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    // Hộp bị gỡ mà không qua close() (mở hộp khác, Vẽ lên biểu đồ) thì trình duyệt không trả focus: tự trả về nút đã mở hộp
    return () => {
      const opener = openerRef.current;
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  const banded = variant === "panel" || variant === "narrow";
  return (
    <dialog ref={ref} data-short={short || undefined} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (clickedBackdrop(e)) e.currentTarget.close(); }}
      className={cx(css.dialog, banded && css.ai, variant === "narrow" && css.narrow, (variant === "wide" || variant === "table") && css.wide, variant === "table" && css.filled)}>
      <div className={banded ? css.aiHead : css.dialogHead}>
        {icon && <span className={css.mark}><ProIcon name={icon} size={24} /></span>}
        <div className="min-w-0"><h2 id={id}>{title}</h2>{sub && <span className={css.small}>{sub}</span>}</div>
        {badge && <span className={cx(css.badge, css.climax, css.push)}>{badge}</span>}
        <span className={badge ? undefined : css.push}><CloseButton /></span>
      </div>
      {raw ? children : <DialogBody foot={foot}>{children}</DialogBody>}
    </dialog>
  );
}
