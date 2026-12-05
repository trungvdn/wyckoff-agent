"use client";

// Bàn phân bổ tài sản của quý (#103): 4 thanh trượt bước 5%, nút ±10%, Chia đều 25%, Giữ nguyên tỷ trọng cũ, vòng tròn
// cơ cấu cập nhật ngay và nút chốt chỉ bật khi tổng đúng 100%. Hàng tổng và nút chốt dính đáy màn hình trên điện thoại.
import { ArrowRight, Equal, History, Loader2, Minus, Plus } from "lucide-react";
import { Donut } from "@/components/fundamental/charts";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtInt, fmtRate } from "@/lib/format";
import {
  ASSET_IDS, ASSET_META, EQUAL_WEIGHTS, NUDGE, WEIGHT_STEP, setWeight, totalOf, type AssetId, type Weights,
} from "@/lib/games/cycle";

export function AllocationStation({ weights, onChange, previous, nav, quarter, busy, error, onConfirm }: {
  weights: Weights;
  onChange: (w: Weights) => void;
  /** Tỷ trọng quý trước (quý 1: chia đều) */
  previous: Weights;
  nav: number;
  quarter: number;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
}) {
  const total = totalOf(weights);
  const ok = total === 100;
  const gap = 100 - total;
  return (
    <section aria-labelledby="cycle-alloc-title" className="flex flex-col rounded-xl border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 id="cycle-alloc-title" className="m-0 text-sm font-semibold text-fg">Phân bổ danh mục quý {quarter}</h2>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="ghost" onClick={() => onChange(EQUAL_WEIGHTS)} className="inline-flex h-9 items-center gap-1.5 px-2.5 text-xs">
            <Equal className="size-3.5" aria-hidden />Chia đều 25%
          </Button>
          <Button variant="ghost" onClick={() => onChange(previous)} disabled={quarter === 1}
            className="inline-flex h-9 items-center gap-1.5 px-2.5 text-xs">
            <History className="size-3.5" aria-hidden />Giữ nguyên tỷ trọng cũ
          </Button>
        </div>
      </header>

      <div className="grid gap-4 p-4 md:grid-cols-[1fr_auto] md:items-center">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {ASSET_IDS.map((k) => (
            <AssetSlider key={k} id={k} value={weights[k]} amount={Math.floor((nav * weights[k]) / 100)}
              onChange={(v) => onChange(setWeight(weights, k, v))} />
          ))}
        </ul>
        {/* Cột hẹp: chú giải nằm dưới vòng tròn thay vì bên cạnh */}
        <div className="mx-auto w-full max-w-[220px] md:w-[190px] [&>div]:!flex-col [&>div]:!gap-3">
          <Donut size={150} label="Cơ cấu danh mục"
            slices={ASSET_IDS.map((k) => ({ key: k, label: ASSET_META[k].short, value: weights[k], color: ASSET_META[k].color }))}
            center={<>
              <span className={cx("font-mono text-xl font-bold tabular-nums", ok ? "text-fg" : "text-neg")}>{fmtInt(total)}%</span>
              <span className="text-[11px] text-muted">tổng tỷ trọng</span>
            </>}
            legend={(s) => <span className="flex justify-between gap-2"><span className="truncate text-fg-2">{s.label}</span>
              <b className="font-mono text-fg tabular-nums">{fmtInt(s.value)}%</b></span>} />
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-xl border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="m-0 text-sm text-fg-2">
            Tổng: <b className={cx("font-mono tabular-nums", ok ? "text-pos" : "text-neg")}>{fmtInt(total)}%</b>
            {!ok && <span className="text-neg"> · {gap > 0 ? `còn thiếu ${fmtInt(gap)}%` : `thừa ${fmtInt(-gap)}%`}</span>}
          </p>
          <p className={cx("m-0 h-4 text-xs text-neg", !error && "invisible")}>{error ?? "—"}</p>
        </div>
        <Button onClick={onConfirm} disabled={!ok || busy} className="inline-flex h-11 w-full items-center justify-center gap-2 px-5 sm:w-auto">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Chốt Danh Mục & Sang Quý Tiếp Theo <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function AssetSlider({ id, value, amount, onChange }: { id: AssetId; value: number; amount: number; onChange: (v: number) => void }) {
  const m = ASSET_META[id];
  const Icon = m.icon;
  const inputId = `cycle-w-${id}`;
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md" style={{ background: `color-mix(in srgb, ${m.color} 18%, transparent)`, color: m.color }}>
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="block text-[13px] leading-tight font-semibold text-fg">{m.label}</label>
          <span className="text-xs text-muted">{m.note}</span>
        </div>
        <div className="text-right leading-tight">
          <span className="block font-mono text-base font-bold text-fg tabular-nums">{fmtRate(value)}</span>
          <span className="font-mono text-xs text-muted tabular-nums">{fmtCompactVnd(amount)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Nudge label={`Giảm ${m.short} ${NUDGE}%`} disabled={value <= 0} onClick={() => onChange(value - NUDGE)}><Minus className="size-3.5" aria-hidden /></Nudge>
        <input id={inputId} type="range" min={0} max={100} step={WEIGHT_STEP} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={`${value}%`}
          className="h-6 min-w-0 flex-1 cursor-pointer"
          style={{ accentColor: m.color }} />
        <Nudge label={`Tăng ${m.short} ${NUDGE}%`} disabled={value >= 100} onClick={() => onChange(value + NUDGE)}><Plus className="size-3.5" aria-hidden /></Nudge>
      </div>
    </li>
  );
}

function Nudge({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className="grid h-10 w-11 shrink-0 cursor-pointer place-items-center rounded-md border border-line bg-raised font-mono text-xs text-fg-2 transition-colors hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40">
      <span className="inline-flex items-center gap-0.5">{children}{NUDGE}</span>
    </button>
  );
}
