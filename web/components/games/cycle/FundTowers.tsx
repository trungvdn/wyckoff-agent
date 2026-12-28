"use client";

// Bàn chia vốn (#103): bốn cột, mỗi vạch 10% vốn. Bấm + lấy tiền mặt bỏ vào cột, − trả về tiền mặt; Tiền mặt là phần còn
// lại nên tổng luôn đủ 100%. Chốt xong mỗi cột hiện lợi suất thật của quý.
import { Loader2, Minus, Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct } from "@/lib/format";
import { ASSET_IDS, ASSET_META, NUDGE, PRESETS, sameWeights, shiftWeight, toneOf, type AssetId, type CycleQuarter, type Weights } from "@/lib/games/cycle";

export function FundTowers({ weights, onChange, locked, busy, result, label, error, onNext }: {
  weights: Weights;
  onChange: (w: Weights) => void;
  /** Đã chốt: không đổi tỷ trọng được nữa */
  locked: boolean;
  busy: boolean;
  /** Kết quả quý vừa chốt, hiện sau khi kim dừng */
  result: CycleQuarter | null;
  label: string;
  error: string | null;
  onNext: () => void;
}) {
  const main = useRef<HTMLButtonElement>(null);
  // Nút bị khóa trong lúc quay nên mất focus: trả lại để bấm Enter đi tiếp được
  useEffect(() => {
    if (result && document.activeElement === document.body) main.current?.focus({ preventScroll: true });
  }, [result]);

  return (
    <section aria-label="Bàn chia vốn" className="game-card flex flex-1 flex-col justify-between gap-3 rounded-2xl p-3.5 sm:px-5 sm:py-4">
      <div role="group" aria-label="Tỷ trọng mẫu" className="flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const on = sameWeights(p.weights, weights);
          return (
            <button key={p.id} type="button" disabled={locked} aria-pressed={on} onClick={() => onChange(p.weights)}
              className={cx("h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold text-fg transition-colors disabled:cursor-default disabled:opacity-45",
                on ? "border-game-cycle bg-game-cycle/20" : "border-line-strong hover:enabled:border-game-cycle")}>
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {ASSET_IDS.map((k, i) => (
          <Tower key={k} id={k} value={weights[k]} cash={weights.cash} locked={locked} ret={result ? result.returns[k] : null} delay={i * 110}
            onShift={(d) => k !== "cash" && onChange(shiftWeight(weights, k, d))} />
        ))}
      </div>
      {/* pr-support khi dính đáy trên điện thoại: chừa chỗ cho nút Hỗ trợ nổi (SupportWidget) */}
      <div className="sticky bottom-3 z-10 pr-support lg:static lg:pr-0">
        {error && <p role="alert" className="m-0 mb-2 rounded-md bg-surface px-2 py-1 text-sm text-neg">{error}</p>}
        <Button ref={main} onClick={onNext} disabled={busy}
          className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-xl text-base font-bold shadow-[0_8px_20px_-8px_var(--color-game-shadow)]">
          {busy && <Loader2 className="size-5 animate-spin" aria-hidden />}{label}
        </Button>
      </div>
    </section>
  );
}

function Tower({ id, value, cash, locked, ret, delay, onShift }: {
  id: AssetId; value: number; cash: number; locked: boolean; ret: number | null; delay: number; onShift: (d: number) => void;
}) {
  const m = ASSET_META[id];
  const Icon = m.icon;
  const rest = id === "cash";
  return (
    <div role="group" aria-label={m.short} className="flex min-w-0 flex-col gap-1.5 text-center">
      <p title={m.note} className="m-0 flex flex-col items-center justify-center gap-x-1.5 gap-y-0.5 text-[13px] leading-tight font-semibold whitespace-nowrap text-fg sm:flex-row sm:text-sm">
        <Icon className="size-[18px] shrink-0" style={{ color: m.color }} aria-hidden />{m.short}
      </p>
      {rest ? <span className="grid h-11 place-items-center text-xs leading-tight text-muted">phần còn lại</span>
        : <Step label={`Thêm ${m.short}`} disabled={locked || cash <= 0} onClick={() => onShift(NUDGE)}><Plus className="size-5" aria-hidden /></Step>}
      <div className="relative flex h-[112px] flex-col-reverse gap-[3px] rounded-[10px] bg-sunken p-[5px] lg:h-[132px]">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} aria-hidden className="flex-1 rounded-[3px] transition-colors duration-200" style={{ background: value >= i * 10 + 5 ? m.color : "var(--color-line)" }} />
        ))}
        {ret != null && (
          <b className={cx("absolute inset-0 grid animate-game-pop place-items-center rounded-[10px] bg-game-elev-2/85 font-mono text-sm font-bold tabular-nums sm:text-xl", toneOf(ret))}
            style={{ animationDelay: `${delay}ms`, animationFillMode: "backwards" }}>{fmtPct(ret)}</b>
        )}
      </div>
      {rest ? <span className="h-11" /> : <Step label={`Bớt ${m.short}`} disabled={locked || value <= 0} onClick={() => onShift(-NUDGE)}><Minus className="size-5" aria-hidden /></Step>}
      <b className="font-mono text-lg leading-tight font-bold text-fg tabular-nums sm:text-xl" aria-live="polite">{fmtInt(value)}%</b>
    </div>
  );
}

function Step({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
      className="grid h-11 cursor-pointer place-items-center rounded-[10px] bg-game-elev-3 text-fg shadow-[inset_0_-3px_0_var(--color-game-shadow)] transition-transform active:enabled:translate-y-0.5 active:enabled:shadow-none disabled:cursor-default disabled:opacity-35">
      {children}
    </button>
  );
}
