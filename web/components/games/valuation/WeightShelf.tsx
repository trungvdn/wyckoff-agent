// Kệ sáu quả cân của Cân Định Giá (#103): quả úp chỉ có tên chỉ số, mở ra mới thấy số và hai thanh doanh nghiệp / ngành. Trên
// kệ có số mầm đang giữ và cây búa để gõ quả đáng ngờ.
import { Hammer, Sprout, Weight } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { metricMeta } from "@/lib/games/valuation";
import { METRIC_KEYS, SPROUTS, type MetricKey, type ValuationCase } from "@/lib/games/valuationCases";

export function WeightShelf({ c, open, broken, solid, sprouts, knocks, knocking, locked, onOpen, onKnock, onHammer }: {
  c: ValuationCase; open: MetricKey[]; broken: MetricKey[]; solid: MetricKey[];
  /** Mầm còn giữ nếu chốt đúng ngay bây giờ */
  sprouts: number;
  knocks: number; knocking: boolean; locked: boolean;
  onOpen: (k: MetricKey) => void; onKnock: (k: MetricKey) => void; onHammer: () => void;
}) {
  return (
    <section aria-label="Kệ quả cân" className="game-card flex flex-1 flex-col justify-between gap-3 rounded-2xl p-3.5 sm:px-5 sm:py-4">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 flex items-center gap-2 text-sm text-fg-2">
          <span className="max-sm:sr-only">Đang giữ</span>
          <span role="img" aria-label={`${sprouts} trên ${SPROUTS} mầm`} className="inline-flex">
            {Array.from({ length: SPROUTS }, (_, i) => (
              <Sprout key={i} aria-hidden className={cx("size-[22px] transition", i < sprouts ? "text-pos" : "scale-75 text-line-strong")} />
            ))}
          </span>
        </p>
        <button type="button" aria-pressed={knocking} disabled={locked || !knocks || !open.length} onClick={onHammer}
          className={cx("inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-[15px] font-semibold text-fg transition-colors disabled:cursor-default disabled:opacity-40",
            knocking ? "border-medal-gold bg-medal-gold/20" : "border-line-strong hover:enabled:border-medal-gold")}>
          <Hammer className="size-5 text-medal-gold" aria-hidden />Búa gõ <span className="font-mono tabular-nums">×{fmtInt(knocks)}</span>
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {METRIC_KEYS.map((k) => {
          const meta = metricMeta(c, k);
          if (!open.includes(k)) {
            return (
              <button key={k} type="button" disabled={locked} onClick={() => onOpen(k)} aria-label={`Mở quả cân ${meta.label}`}
                className="grid h-[136px] cursor-pointer place-content-center justify-items-center gap-2 rounded-xl border border-line-strong bg-game-elev-3 p-2 shadow-[inset_0_-4px_0_var(--color-game-shadow)] transition-transform hover:enabled:-translate-y-0.5 active:enabled:translate-y-0.5 disabled:cursor-default">
                <Weight className="size-8 text-medal-gold" aria-hidden />
                <b className="text-sm leading-tight text-fg sm:text-[15px]">{meta.label}</b>
              </button>
            );
          }
          return <OpenWeight key={k} c={c} k={k} gone={broken.includes(k)} rang={solid.includes(k)} canKnock={knocking && c.metrics[k].w !== 0 && !broken.includes(k) && !solid.includes(k)} onKnock={() => onKnock(k)} />;
        })}
      </div>
    </section>
  );
}

function OpenWeight({ c, k, gone, rang, canKnock, onKnock }: { c: ValuationCase; k: MetricKey; gone: boolean; rang: boolean; canKnock: boolean; onKnock: () => void }) {
  const meta = metricMeta(c, k);
  const { value, industry, w } = c.metrics[k];
  const idle = gone || w === 0;
  const text = idle ? "text-fg-2" : w > 0 ? "text-verdict-cheap" : "text-verdict-rich";
  const bar = idle ? "bg-muted" : w > 0 ? "bg-verdict-cheap" : "bg-verdict-rich";
  const border = idle ? "border-line-strong" : w > 0 ? "border-verdict-cheap" : "border-verdict-rich";
  const top = Math.max(Math.abs(value), Math.abs(industry)) || 1;
  const width = (x: number) => `${(Math.max(0, x) / top) * 100}%`;
  const state = gone ? "rỗng ruột" : rang ? "đặc ruột" : w > 0 ? "kéo về Giá trị" : w < 0 ? "kéo về Giá phải trả" : "ngang ngành";
  return (
    <button type="button" disabled={!canKnock} onClick={onKnock}
      aria-label={`${canKnock ? "Gõ quả " : ""}${meta.label} ${meta.fmt(value)}, ngành ${meta.fmt(industry)}, ${state}`}
      className={cx("flex h-[136px] flex-col items-stretch justify-between rounded-xl border bg-sunken p-2 text-center motion-safe:animate-game-pop sm:p-2.5",
        canKnock ? "cursor-pointer border-dashed border-medal-gold" : cx("cursor-default", border), gone && "opacity-70")}>
      <span className="grid gap-0.5">
        <b className="text-[13px] leading-tight text-fg-2">{meta.label}</b>
        <span className={cx("font-mono text-[17px] leading-tight font-bold whitespace-nowrap tabular-nums sm:text-[21px]", text, gone && "line-through")}>{meta.fmt(value)}</span>
        {(gone || rang) && <span className={cx("text-xs leading-tight font-bold", gone ? "text-neg" : "text-fg")}>{gone ? "Rỗng ruột" : "Đặc ruột"}</span>}
      </span>
      <span className="grid gap-1">
        <span className={cx("h-[7px] min-w-[3px] rounded-full", bar)} style={{ width: width(value) }} />
        <span className="h-[7px] min-w-[3px] rounded-full bg-line-strong" style={{ width: width(industry) }} />
        <span className="text-left text-xs leading-tight text-muted">Ngành <span className="font-mono tabular-nums">{meta.fmt(industry)}</span></span>
      </span>
    </button>
  );
}
