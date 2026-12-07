import { Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Ô lọc (ngày, chọn) cao 36px của khu Đầu tư giả lập. */
export const FIELD = "h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-fg outline-none transition-colors hover:border-muted focus:border-brand [color-scheme:dark]";

export type SegOption<T extends string> = { id: T; label: string; count?: number;
  /** Số đếm nổi bật (vàng) khi lớn hơn 0: mục cần chú ý, như quy tắc bán Đạt / Gần đạt */
  hot?: boolean;
  /** Màu chữ của số đếm (token màu), để khớp với thẻ chỉ số cùng loại phía trên */
  tone?: string };

/**
 * Nhóm nút chọn một (segmented control): nền chìm, nút đang chọn nổi lên. `aria-pressed` cho từng nút để trình đọc màn
 * hình đọc được trạng thái; `count` là số dòng của lựa chọn (đếm trên dữ liệu đã tải, không gọi API).
 */
export function Segmented<T extends string>({ value, options, onChange, label, size = "md" }: {
  value: T; options: readonly SegOption<T>[]; onChange: (v: T) => void; label: string; size?: "sm" | "md";
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-lg border border-line bg-sunken p-0.5">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(o.id)}
            className={cx("inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 whitespace-nowrap transition-colors",
              size === "sm" ? "h-7 text-xs" : "h-8 text-[13px]",
              on ? "bg-raised font-semibold text-fg shadow-sm" : "text-muted hover:text-fg")}>
            {o.label}
            {o.count != null && (
              <span className={cx("rounded px-1 font-mono text-[11px] tabular-nums",
                o.tone ? cx("bg-surface", o.tone)
                  : o.hot && o.count > 0 ? "bg-event-soft text-event" : on ? "bg-pos-soft text-pos" : "bg-surface text-faint")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Ô tìm có biểu tượng kính lúp và nút xóa. */
export function SearchInput({ value, onChange, label, placeholder, className, mono }: {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; className?: string; mono?: boolean;
}) {
  return (
    <div className={cx("relative flex items-center", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-faint" />
      <input type="search" aria-label={label} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        autoComplete="off" spellCheck={false}
        className={cx(FIELD, "w-full pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden", mono && "font-mono uppercase placeholder:font-sans placeholder:normal-case")} />
      {value && (
        <button type="button" aria-label="Xóa ô tìm" onClick={() => onChange("")}
          className="absolute right-1.5 grid size-6 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg">
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** Hàng công cụ lọc: tự xuống dòng khi hẹp. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex flex-wrap items-end gap-2", className)}>{children}</div>;
}

/** Ô lọc có nhãn nhỏ phía trên. */
export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="flex flex-col gap-1 text-xs text-muted">
      {label}
      {children}
    </label>
  );
}
