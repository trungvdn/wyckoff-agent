// Phần dùng chung của Bắt Nhịp Sóng Wyckoff (#103): số mét, thẻ, nút chính, sổ sóng.
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { FAMILIES, FAMILY_TEXT } from "@/lib/games/replay";
import { WaveShape } from "./art";

/** 170 -> "170 m", -50 -> "−50 m"; `signed` thêm dấu + */
export const meters = (n: number, signed = false) => `${n < 0 ? "−" : signed && n > 0 ? "+" : ""}${fmtInt(Math.abs(n))}\u00a0m`;

export const CARD = "game-card rounded-2xl";
export const PRIMARY = "inline-flex h-[54px] cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-ride-me px-6 text-[17px] font-bold whitespace-nowrap text-on-ride-me shadow-[inset_0_-4px_0_var(--color-game-shadow)] transition-[transform,opacity] active:enabled:translate-y-0.5 disabled:cursor-default disabled:opacity-60 sm:min-w-[180px]";

/** Sổ sóng: bốn dáng, dáng chưa gặp thì tên là dấu hỏi. `book` dạng "sos,spring". */
export function WaveBook({ book }: { book: string }) {
  const met = book ? book.split(",") : [];
  return (
    <section aria-labelledby="wave-book" className={cx(CARD, "grid gap-3 p-4 sm:px-5")}>
      <h2 id="wave-book" className="m-0 text-lg font-bold text-fg">Sổ sóng: <span className="tabular-nums">{met.length}/{FAMILIES.length}</span> dáng đã gặp</h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 lg:grid-cols-4 lg:gap-3">
        {FAMILIES.map((f) => {
          const on = met.includes(f);
          return (
            <li key={f} className="flex flex-col items-start gap-1.5 rounded-xl bg-sunken px-3 py-2.5 text-[15px] text-fg-2 sm:flex-row sm:items-center sm:gap-3">
              <WaveShape family={f} className={cx("h-12 w-[72px]", !on && "opacity-35")} />
              <span><b className="block text-[17px] text-fg">{on ? FAMILY_TEXT[f].name : "?"}</b>{FAMILY_TEXT[f].shape}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
