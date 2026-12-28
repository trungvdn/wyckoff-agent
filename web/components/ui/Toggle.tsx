"use client";

// Nút gạt bật/tắt (Toggle Switch) dùng chung cho các trang cài đặt: rãnh 44×24px, nút tròn trắng trượt 200ms
// (tôn trọng giảm chuyển động), Bật màu `toggle-on` (mặc định là `pos`), Tắt màu `toggle-off`. Là `button role="switch"` nên trình đọc màn hình
// đọc "đang bật/tắt"; tên lấy từ `label`, mô tả từ `note`. Cả dòng bấm được (vùng chạm tối thiểu 44px).
import { useId, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export function Toggle({ label, note, checked, disabled, onChange, className }: {
  label: ReactNode;
  note?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div
      className={cx("flex min-h-11 items-center justify-between gap-4", disabled ? "cursor-default" : "cursor-pointer", className)}
      onClick={(e) => {
        // Bấm vào chữ cũng gạt; bấm thẳng vào nút thì nút tự xử lý
        if (disabled || (e.target as HTMLElement).closest("button,a")) return;
        onChange(!checked);
      }}
    >
      <span className="flex min-w-0 flex-col">
        <span id={`${id}-label`} className={disabled ? "text-muted" : "text-fg"}>{label}</span>
        {note && <span id={`${id}-note`} className="text-xs text-muted">{note}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={note ? `${id}-note` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative inline-flex h-6 w-11 flex-none cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 motion-reduce:transition-none",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-50",
          checked ? "bg-toggle-on" : "bg-toggle-off",
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "size-5 rounded-full bg-toggle-thumb shadow-sm transition-transform duration-200 motion-reduce:transition-none",
            checked ? "translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}
