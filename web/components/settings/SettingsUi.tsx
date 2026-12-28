"use client";

// Thành phần chung của khung Cài đặt (/tai-khoan/*, /goi-dang-ky): nhóm có tiêu đề, dòng nhãn và giá trị, nút viên thuốc,
// nhãn trạng thái có dấu tích, hộp thoại. Màu theo bộ riêng của `data-frame="settings"` (globals.css).
import { ChevronRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Vùng chạm 44px quanh nút cao 34px: phần nới không đổi bố cục. */
const HIT = "relative after:absolute after:-inset-y-[5px] after:inset-x-0 after:content-['']";
const PILL = "inline-flex h-[34px] flex-none items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap no-underline transition-colors";
const TONES = {
  ghost: "bg-set-btn text-fg",
  primary: "bg-fg text-bg",
};

/** Nút của khung Cài đặt, cùng tên thuộc tính `variant` với `ui/Button`. */
export function PillButton({ variant = "ghost", className, type = "button", ...rest }: ComponentProps<"button"> & { variant?: keyof typeof TONES }) {
  return (
    <button
      type={type}
      className={cx(
        PILL, HIT, TONES[variant],
        variant === "ghost" ? "hover:enabled:bg-set-btn-hover" : "hover:enabled:bg-fg-2",
        "cursor-pointer disabled:cursor-default disabled:opacity-50",
        className,
      )}
      {...rest}
    />
  );
}

/** Link dáng nút: `chevron` cho link sang mục khác ("Quản lý ›"). */
export function PillLink({ href, chevron = false, external = false, label, children }: {
  href: string; chevron?: boolean;
  /** Đường dẫn của API (chuyển sang Google, Facebook): thẻ `a` thường, không qua router */
  external?: boolean;
  /** Tên trợ năng khi chữ trên nút chưa đủ nghĩa */
  label?: string;
  children: ReactNode;
}) {
  const cls = cx(PILL, HIT, TONES.ghost, "hover:bg-set-btn-hover");
  const body = <>{children}{chevron && <ChevronRight aria-hidden="true" className="size-[15px]" strokeWidth={1.7} />}</>;
  return external ? <a href={href} aria-label={label} className={cls}>{body}</a> : <Link href={href} aria-label={label} className={cls}>{body}</Link>;
}

/** Một nhóm cài đặt: tiêu đề nằm ngoài, các dòng trong khung bo 15px ngăn bằng kẻ mảnh; `hint` là dòng chú thích dưới khung. */
export function SettingsSection({ title, hint, id, children }: { title: string; hint?: ReactNode; id?: string; children: ReactNode }) {
  const auto = useId();
  const heading = `${id ?? auto}-title`;
  return (
    <section id={id} aria-labelledby={heading} className="scroll-mt-6">
      <h2 id={heading} className="mt-[22px] mb-3 text-base font-semibold tracking-[-0.2px] md:mt-[30px]">{title}</h2>
      <div className="divide-y divide-line rounded-[15px] border border-line bg-surface px-3.5 md:px-5">{children}</div>
      {hint && <p className="mx-0.5 mt-2.5 mb-0 text-[13px] text-muted">{hint}</p>}
    </section>
  );
}

/** Một dòng: nhãn (kèm mô tả) bên trái, giá trị hoặc nút bên phải. `children` là phần mở rộng dưới dòng. */
export function SettingRow({ title, note, value, actions, children }: {
  title: ReactNode;
  note?: ReactNode;
  value?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="py-3.5 text-sm md:py-4">
      <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_170px]">
          <div className="break-words text-fg">{title}</div>
          {note && <div className="mt-[3px] text-xs break-words text-muted md:text-[13px]">{note}</div>}
        </div>
        {value != null && <div className="ml-auto min-w-0 max-w-full text-right text-[13px] break-words text-muted tabular-nums md:text-sm">{value}</div>}
        {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-3 flex flex-col gap-3 empty:hidden">{children}</div>}
    </div>
  );
}

/** Trạng thái tốt: dấu tích và chữ xanh ("Đã xác minh", "Đã bật", "Đang dùng"). */
export function StatusOk({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-pos">
      <CircleCheck aria-hidden="true" className="size-4 flex-none" strokeWidth={1.7} />
      {children}
    </span>
  );
}

/** Hộp thoại của khung Cài đặt, mở ngay khi được vẽ; Esc, bấm nền tối hay nút Hủy đều gọi `onClose`. */
export function SettingsDialog({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.scrollTop = 0;   // hộp dài trên điện thoại: trình duyệt chọn nút ở cuối nên cuộn sẵn xuống, đưa về đầu
    return () => d.close();   // trả con trỏ về nút đã mở hộp trước khi gỡ khỏi trang
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      // Sự kiện close tới muộn khi React dựng lại hộp ở chế độ phát triển: hộp đang mở thì bỏ qua
      onClose={() => { if (!ref.current?.open) onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx(
        "m-auto max-h-[calc(100dvh-32px)] w-[92%] overflow-y-auto rounded-[15px] border border-line bg-surface p-0 text-sm text-fg backdrop:bg-black/60",
        wide ? "max-w-[620px]" : "max-w-[410px]",
      )}
    >
      <div className="flex flex-col gap-4 p-[22px]">
        <h2 id={id} className="m-0 text-base font-semibold tracking-[-0.2px]">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/** Hỏi lại trước một thao tác (đăng xuất thiết bị khác, hủy liên kết, ngắt kết nối). */
export function ConfirmDialog({ title, body, confirm, busy, error, onConfirm, onClose }: {
  title: string; body: ReactNode; confirm: string; busy: boolean; error?: string | null; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <SettingsDialog title={title} onClose={onClose}>
      <p className="m-0 text-[13px] text-muted">{body}</p>
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        <PillButton disabled={busy} onClick={onClose}>Giữ lại</PillButton>
        <PillButton variant="primary" disabled={busy} onClick={onConfirm}>{busy ? "Đang xử lý…" : confirm}</PillButton>
      </div>
    </SettingsDialog>
  );
}

export const SETTINGS_INPUT = "h-11 w-full min-w-0 rounded-lg border border-field-line bg-bg px-3 text-sm text-fg outline-none transition-colors focus:border-fg";
