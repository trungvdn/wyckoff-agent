import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { lessonHref } from "@/lib/market";

/** Dấu đạt / chưa đạt: hình khác nhau (đặc, rỗng) nên không chỉ dựa vào màu */
export function Mark({ on, tone = "text-pos" }: { on: boolean; tone?: string }) {
  return <span role="img" aria-label={on ? "Đạt" : "Chưa đạt"} className={cx("text-[11px] leading-5", on ? tone : "text-muted")}>{on ? "●" : "○"}</span>;
}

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

export function LessonLink({ id, children }: { id: string; children: ReactNode }) {
  return <Link href={lessonHref("wyckoff", id)} className="inline-flex min-h-10 items-center text-[13px] font-medium text-attn hover:underline">{children}</Link>;
}

/** Hai cách hiểu cùng một dữ kiện */
export function TwoReads({ demand, supply }: { demand: string; supply: string }) {
  return (
    <div className="grid gap-2.5 text-[13.5px] text-fg-2">
      <p className="m-0 border-l-[3px] border-pos pl-3"><b className="block font-semibold text-fg">Nếu cầu đang thắng</b>{demand}</p>
      <p className="m-0 border-l-[3px] border-neg pl-3"><b className="block font-semibold text-fg">Nếu cung đang thắng</b>{supply}</p>
    </div>
  );
}

export const SECONDARY_BTN = "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold text-fg transition-colors hover:bg-raised";
export const PRIMARY_BTN = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover disabled:cursor-not-allowed disabled:opacity-60";
