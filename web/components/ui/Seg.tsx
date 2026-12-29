import { cx } from "@/components/ui/Card";

/** Nhóm nút chọn một trong vài lựa chọn, nút đang chọn nổi lên khỏi rãnh. */
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full self-start rounded-lg bg-sunken p-[3px]">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={cx("min-h-10 cursor-pointer rounded-md px-3 text-[13px] transition-colors", o.id === value ? "bg-raised font-semibold text-fg" : "text-fg-2 hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const SECONDARY_BTN = "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold text-fg transition-colors hover:bg-raised";
