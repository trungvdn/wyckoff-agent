"use client";

import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";

/** Tiêu đề thẻ của tab Tài sản, kèm dấu giải thích khi có. */
export function Title({ id, children, help }: { id: string; children: string; help?: string }) {
  return (
    <span className="flex items-center gap-1">
      <h2 id={id} className="m-0 text-base font-semibold text-fg">{children}</h2>
      {help && <HelpTip term={children} icon>{help}</HelpTip>}
    </span>
  );
}

/** Nhóm nút chọn một; vùng chạm 40px trên điện thoại. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: {
  label: string; options: { id: T; label: string; title?: string }[]; value: T; onChange: (v: T) => void; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx("inline-flex gap-0.5 rounded-lg border border-line bg-sunken p-0.5 max-sm:w-full", className)}>
      {options.map((o) => (
        <button key={o.id} type="button" title={o.title} aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={cx("h-10 cursor-pointer rounded-md px-3 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-pos max-sm:flex-1 max-sm:px-1 sm:h-[30px]",
            value === o.id ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
