"use client";

// Đường EMA trên biểu đồ: nút mở hai cặp, bên cạnh là tên và số các đường đang bật tại nến dưới con trỏ. Chỉ vẽ lại phần này khi rê chuột.
import { useSyncExternalStore, type RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { fmtPrice } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import type { LayerKey, ProLayers } from "@/lib/wyckoffPro";
import { EMA_PERIODS, emaShown } from "./chartEngine";
import type { CursorStore } from "./chartStore";
import css from "./Pro.module.css";

const PAIRS: { id: Extract<LayerKey, "ema1020" | "ema2050">; label: string; periods: string[] }[] = [
  { id: "ema1020", label: "EMA 10/20", periods: ["10", "20"] },
  { id: "ema2050", label: "EMA 20/50", periods: ["20", "50"] },
];

export function EmaKey({ d, layers, store, at, top, open, buttonRef, onOpen, onToggle }: {
  d: Analysis;
  layers: ProLayers;
  /** Nến dưới con trỏ; "forecast" là vùng Dự đoán, không có số */
  store: CursorStore<{ index: number } | "forecast" | null>;
  /** Nến đọc số khi con trỏ không ở trên biểu đồ */
  at: number;
  top: number;
  open: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onOpen: () => void;
  onToggle: (k: LayerKey) => void;
}) {
  const hover = useSyncExternalStore(store.subscribe, store.get, () => null);
  const ema = d.momentum?.ema;
  const shown = emaShown(layers);
  const i = hover && hover !== "forecast" ? hover.index : at;
  return (
    <div className={css.emaKey} style={{ top }} data-ema-key>
      <button ref={buttonRef} type="button" data-on={layers.ema1020 || layers.ema2050 || undefined} aria-expanded={open} disabled={!ema}
        title="Đường EMA 10/20 và 20/50 trên nến, chỉ để đối chiếu" onClick={onOpen}>EMA</button>
      {ema && hover !== "forecast" && EMA_PERIODS.filter((p) => shown[p]).map((p) => (
        <span key={p} style={{ color: `var(--color-ema${p})` }}>EMA{p} <b className="tabular-nums">{fmtPrice(ema[p][i])}</b></span>
      ))}
      {open && (
        <div role="group" aria-label="Đường EMA" className={cx(css.popover, css.notesMenu)}>
          {PAIRS.map((p) => (
            <button key={p.id} type="button" aria-pressed={layers[p.id]} onClick={() => onToggle(p.id)}>
              {p.periods.map((n) => <i key={n} aria-hidden="true" style={{ borderColor: `var(--color-ema${n})` }} />)}
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
