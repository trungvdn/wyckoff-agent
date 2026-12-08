"use client";

// Bàn phân bổ tài sản của quý (#103): thanh phân bổ ngang 4 màu (tỷ trọng và số tiền từng lớp), preset nhanh, khóa từng lớp
// để các lớp còn lại tự điều tiết, Tự động cân bằng khi tổng khác 100% và nút chốt (phím Enter) chỉ bật khi tổng đúng 100%.
import { motion } from "framer-motion";
import { ArrowRight, Check, Loader2, Lock, LockOpen, Minus, Plus, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtInt, fmtRate } from "@/lib/format";
import {
  ASSET_IDS, ASSET_META, NUDGE, PRESETS, WEIGHT_STEP, autoBalance, setWeightLocked, totalOf, type AssetId, type Weights,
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
  const [locked, setLocked] = useState<ReadonlySet<AssetId>>(new Set());
  const total = totalOf(weights);
  const ok = total === 100;
  const gap = 100 - total;
  const canBalance = !ok && locked.size < ASSET_IDS.length;

  // Enter chốt danh mục khi đủ 100% (bỏ qua khi đang bấm nút/liên kết để không chốt trùng)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.isComposing) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("button, a, textarea, select, [role=button]") || t.isContentEditable)) return;
      if (ok && !busy) {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ok, busy, onConfirm]);

  const toggle = (k: AssetId) => setLocked((cur) => {
    const next = new Set(cur);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    return next;
  });
  const preset = (w: Weights) => {
    setLocked(new Set());
    onChange(w);
  };
  const prevSame = ASSET_IDS.every((k) => previous[k] === weights[k]);

  return (
    <section aria-labelledby="cycle-alloc-title" className="game-card flex flex-col rounded-xl">
      <header className="flex flex-col gap-2.5 border-b border-line px-4 py-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="cycle-alloc-title" className="m-0 text-sm font-semibold text-fg">Bàn phân bổ · Quý {quarter}</h2>
          <span className="font-mono text-xs text-muted tabular-nums">Vốn quỹ {fmtCompactVnd(nav)}</span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset tỷ trọng">
          {PRESETS.map((p) => {
            const on = ASSET_IDS.every((k) => p.weights[k] === weights[k]);
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => preset(p.weights)}
                className={cx("inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                  on ? "border-game-accent/60 bg-game-accent/15 text-game-accent" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
                {on && <Check className="size-3" aria-hidden />}{p.label}
              </button>
            );
          })}
          <button type="button" aria-pressed={prevSame && quarter > 1} disabled={quarter === 1} onClick={() => preset(previous)}
            className={cx("inline-flex h-9 cursor-pointer items-center rounded-full border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              prevSame && quarter > 1 ? "border-game-accent/60 bg-game-accent/15 text-game-accent" : "border-line-strong text-fg-2 hover:enabled:border-muted hover:enabled:text-fg")}>
            Giữ nguyên quý trước
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-4 p-4">
        <StackedBar weights={weights} nav={nav} ok={ok} />
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {ASSET_IDS.map((k) => (
            <AssetSlider key={k} id={k} value={weights[k]} amount={Math.floor((nav * weights[k]) / 100)} locked={locked.has(k)}
              onToggle={() => toggle(k)} onChange={(v) => onChange(setWeightLocked(weights, k, v, locked))} />
          ))}
        </ul>
        {locked.size > 0 && (
          <p className="m-0 text-xs text-muted">Lớp đã khóa giữ nguyên tỷ trọng; kéo lớp khác thì phần dư tự dồn sang các lớp còn mở.</p>
        )}
      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-xl border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-sm text-fg-2">
            <span>Tổng: <b className={cx("font-mono tabular-nums", ok ? "text-pos" : "text-neg")}>{fmtInt(total)}%</b></span>
            {!ok && <span className="text-neg">{gap > 0 ? `còn thiếu ${fmtInt(gap)}%` : `thừa ${fmtInt(-gap)}%`}</span>}
            {canBalance && (
              <button type="button" onClick={() => onChange(autoBalance(weights, locked))}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-neg/50 px-2 text-xs font-semibold text-neg hover:bg-neg/10">
                <Scale className="size-3.5" aria-hidden />Tự động cân bằng 100%
              </button>
            )}
          </p>
          <p className={cx("m-0 h-4 text-xs text-neg", !error && "invisible")}>{error ?? "—"}</p>
        </div>
        <Button onClick={onConfirm} disabled={!ok || busy}
          className={cx("inline-flex h-11 w-full items-center justify-center gap-2 px-5 sm:w-auto", ok && !busy && "shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-pos)_25%,transparent)]")}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Chốt danh mục & sang quý tiếp theo <ArrowRight className="size-4" aria-hidden />
          <kbd className="hidden rounded border border-current/30 px-1 font-mono text-[11px] opacity-80 lg:inline">Enter</kbd>
        </Button>
      </div>
    </section>
  );
}

/** Một thanh 4 màu liền mạch; mỗi đoạn ghi tỷ trọng, chú giải bên dưới ghi số tiền của từng lớp. */
function StackedBar({ weights, nav, ok }: { weights: Weights; nav: number; ok: boolean }) {
  const total = totalOf(weights);
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={ASSET_IDS.map((k) => `${ASSET_META[k].short} ${weights[k]}%`).join(", ")}
        className={cx("flex h-9 w-full overflow-hidden rounded-lg bg-sunken ring-1", ok ? "ring-line" : "ring-neg/60")}>
        {ASSET_IDS.map((k) => (
          <motion.div key={k} initial={false} animate={{ width: `${total > 0 ? (weights[k] / Math.max(total, 100)) * 100 : 0}%` }}
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
            className="grid min-w-0 place-items-center overflow-hidden border-r border-surface/70 last:border-r-0"
            style={{ background: ASSET_META[k].color }}>
            {weights[k] >= 10 && <span className="font-mono text-xs font-bold text-on-game-accent tabular-nums">{fmtInt(weights[k])}%</span>}
          </motion.div>
        ))}
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1.5 p-0 sm:grid-cols-4">
        {ASSET_IDS.map((k) => (
          <li key={k} className="flex min-w-0 flex-col leading-tight">
            <span className="inline-flex items-center gap-1.5 text-xs text-fg-2">
              <span aria-hidden className="size-2 shrink-0 rounded-sm" style={{ background: ASSET_META[k].color }} />
              <span className="truncate">{ASSET_META[k].short}</span>
            </span>
            <span className="font-mono text-[13px] font-semibold text-fg tabular-nums">{fmtCompactVnd(Math.floor((nav * weights[k]) / 100))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AssetSlider({ id, value, amount, locked, onToggle, onChange }: {
  id: AssetId; value: number; amount: number; locked: boolean; onToggle: () => void; onChange: (v: number) => void;
}) {
  const m = ASSET_META[id];
  const Icon = m.icon;
  const inputId = `cycle-w-${id}`;
  return (
    <li className={cx("flex flex-col gap-1.5 rounded-lg transition-opacity", locked && "opacity-90")}>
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
        <button type="button" onClick={onToggle} aria-pressed={locked} aria-label={`${locked ? "Mở khóa" : "Khóa"} ${m.short}`}
          title={locked ? "Đang khóa tỷ trọng" : "Khóa tỷ trọng lớp này"}
          className={cx("grid size-9 shrink-0 cursor-pointer place-items-center rounded-md border transition-colors",
            locked ? "border-medal-gold/60 bg-medal-gold/15 text-medal-gold" : "border-line text-muted hover:border-line-strong hover:text-fg")}>
          {locked ? <Lock className="size-4" aria-hidden /> : <LockOpen className="size-4" aria-hidden />}
        </button>
      </div>
      <div className="flex items-center gap-2">
        <Nudge label={`Giảm ${m.short} ${NUDGE}%`} disabled={locked || value <= 0} onClick={() => onChange(value - NUDGE)}><Minus className="size-3.5" aria-hidden /></Nudge>
        <input id={inputId} type="range" min={0} max={100} step={WEIGHT_STEP} value={value} disabled={locked}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={`${value}%`}
          className="h-6 min-w-0 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          style={{ accentColor: m.color }} />
        <Nudge label={`Tăng ${m.short} ${NUDGE}%`} disabled={locked || value >= 100} onClick={() => onChange(value + NUDGE)}><Plus className="size-3.5" aria-hidden /></Nudge>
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
