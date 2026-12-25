"use client";

// Điều kiện số: biểu đồ phân bố của các mã đang đi vào điều kiện này, kéo hai đầu để chọn khoảng, hoặc gõ số ở ô Từ, Đến.
// Cao cố định: kéo, gõ, đổi số mã không làm thẻ nhảy.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtNum2 } from "@/lib/format";
import { FIELDS, HIST_BINS, histogram, niceValue, parseNumber, scaleOf, type RangeCond } from "@/lib/screener";
import { axisLabels, fieldValue } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";

type Side = "min" | "max";
const SIDE_LABEL: Record<Side, string> = { min: "Từ", max: "Đến" };
/** Kéo sát mép thì bỏ giới hạn phía đó */
const EDGE = 0.004;
/** Chạm vào biểu đồ (không phải núm): kéo ngang quá ngần này px mới tính là kéo, để vuốt dọc vẫn cuộn được trang */
const TOUCH_SLOP = 6;
const H = 52;

/** Sửa điều kiện. `live`: đang kéo hoặc đang gõ tiếp, gộp vào bước hoàn tác đã mở. */
export type EditRange = (c: RangeCond, live: boolean) => void;

/** Ô số giữ chuỗi đang gõ; chỉ cập nhật bộ lọc khi chuỗi hợp lệ, xóa trắng là bỏ giới hạn phía đó. */
function BoundInput({ side, cond, name, onEdit }: { side: Side; cond: RangeCond; name: string; onEdit: EditRange }) {
  const [draft, setDraft] = useState<string | null>(null);
  const typed = useRef(false);
  const value = cond[side];
  const bad = draft != null && parseNumber(draft) === undefined;
  return (
    <label className={cx("flex h-8 min-w-0 items-center gap-1.5 rounded-[7px] border bg-sunken px-2 text-xs text-muted focus-within:border-attn max-wide:h-10",
      bad ? "border-neg" : value != null ? "border-attn/60" : "border-field-line")}>
      {SIDE_LABEL[side]}
      <input
        inputMode="decimal"
        aria-label={`${SIDE_LABEL[side]}, ${name}`}
        aria-invalid={bad || undefined}
        placeholder="bất kỳ"
        value={draft ?? (value == null ? "" : fmtNum2(value))}
        onChange={(e) => {
          setDraft(e.target.value);
          const x = parseNumber(e.target.value);
          if (x === undefined || x === value) return;
          onEdit({ ...cond, [side]: x }, typed.current);
          typed.current = true;
        }}
        onBlur={() => { setDraft(null); typed.current = false; }}
        className="w-full min-w-0 border-0 bg-transparent text-right text-[13px] text-fg tabular-nums outline-none placeholder:text-faint max-wide:text-base"
      />
      {FIELDS[cond.id].unit}
    </label>
  );
}

export function RangeHistogram({ cond, rows, name, onEdit }: { cond: RangeCond; rows: ScanRow[]; name: string; onEdit: EditRange }) {
  const field = FIELDS[cond.id];
  const scale = scaleOf(field);
  const hist = histogram(rows, cond);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ side: Side; moved: boolean; armed: boolean; x: number } | null>(null);
  const at: Record<Side, number> = { min: cond.min == null ? 0 : scale.pos(cond.min), max: cond.max == null ? 1 : scale.pos(cond.max) };
  const crossed = cond.min != null && cond.max != null && cond.min > cond.max;
  const axis = axisLabels(field);

  const bound = (side: Side, p: number) => ((side === "min" ? p <= EDGE : p >= 1 - EDGE) ? null : niceValue(field, scale.value(p)));
  function moveTo(side: Side, clientX: number) {
    const r = box.current?.getBoundingClientRect();
    if (!r?.width || !drag.current) return;
    const p = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const value = bound(side, side === "min" ? Math.min(p, at.max) : Math.max(p, at.min));
    if (value === cond[side]) return;
    onEdit({ ...cond, [side]: value }, drag.current.moved);
    drag.current.moved = true;
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = (e.clientX - r.left) / r.width;
    const grabbed = (e.target as HTMLElement).closest<HTMLElement>("[data-side]")?.dataset.side as Side | undefined;
    // Bấm vào biểu đồ: kéo đầu gần chỗ bấm nhất
    const side = grabbed ?? (Math.abs(p - at.min) <= Math.abs(p - at.max) ? "min" : "max");
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { side, moved: false, armed: grabbed != null || e.pointerType !== "touch", x: e.clientX };
    if (!drag.current.armed) return;
    focusSide(side);
    if (!grabbed) moveTo(side, e.clientX);
  }
  const focusSide = (side: Side) => box.current?.querySelector<HTMLElement>(`[data-side="${side}"]`)?.focus({ preventScroll: true });
  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d || (!d.armed && Math.abs(e.clientX - d.x) < TOUCH_SLOP)) return;
    if (!d.armed) focusSide(d.side);
    d.armed = true;
    moveTo(d.side, e.clientX);
  }
  function up(e: PointerEvent) {
    const d = drag.current;
    if (d && !d.armed) {      // chạm rồi nhả, không vuốt
      focusSide(d.side);
      moveTo(d.side, e.clientX);
    }
    drag.current = null;
  }
  function key(e: KeyboardEvent, side: Side) {
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const edge = (e.key === "Home") === (side === "min");
      onEdit({ ...cond, [side]: edge ? null : side === "min" ? (cond.max ?? field.domain[1]) : (cond.min ?? field.domain[0]) }, false);
      return;
    }
    if (!dir) return;
    e.preventDefault();
    const p = Math.min(1, Math.max(0, at[side] + dir * (e.shiftKey ? 0.1 : 0.02)));
    onEdit({ ...cond, [side]: bound(side, side === "min" ? Math.min(p, at.max) : Math.max(p, at.min)) }, e.repeat);
  }

  const w = 100 / HIST_BINS;
  // Luôn một dòng: số mã thiếu dữ liệu ghi ở dòng "loại N" của thẻ, nên thẻ không đổi chiều cao
  const note = crossed ? "Ô Từ đang lớn hơn ô Đến." : hist.median != null ? `Một nửa số mã ở dưới ${fieldValue(cond.id, Number(hist.median.toPrecision(3)))}.` : "Chưa có mã nào có số này.";
  return (
    <>
      <div ref={box} onPointerDown={down} onPointerMove={move}
        onPointerUp={up} onPointerCancel={() => { drag.current = null; }}
        className="relative mt-1.5 h-[52px] cursor-crosshair touch-pan-y select-none">
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full">
          {hist.bins.map((b, i) => {
            if (!b.n) return null;
            const h = Math.max(3, (b.n / hist.max) * (H - 2));
            const inner = (b.inside / b.n) * h;
            return (
              <g key={i}>
                <rect x={i * w + 0.3} y={H - h} width={w - 0.6} height={h} className="fill-line-strong" />
                {b.inside > 0 && <rect x={i * w + 0.3} y={H - inner} width={w - 0.6} height={inner} className="fill-attn" />}
              </g>
            );
          })}
        </svg>
        {field.zero && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0 border-l-[1.5px] border-dashed border-muted/60" style={{ left: `${scale.pos(0) * 100}%` }} />}
        {(["min", "max"] as const).map((side) => (
          <span key={side} data-side={side} role="slider" tabIndex={0} aria-label={`${SIDE_LABEL[side]}, ${name}`}
            aria-valuemin={field.domain[0]} aria-valuemax={field.domain[1]} aria-valuenow={cond[side] ?? field.domain[side === "min" ? 0 : 1]}
            aria-valuetext={cond[side] == null ? "không giới hạn" : fieldValue(cond.id, cond[side])}
            onKeyDown={(e) => key(e, side)}
            style={{ left: `${at[side] * 100}%` }}
            className={cx("group/h absolute -top-0.5 -bottom-1 -ml-3 w-6 cursor-ew-resize touch-none rounded outline-none", side === "max" && "z-[1]")}>
            <span aria-hidden="true" className="absolute top-0 bottom-1 left-[11px] w-0.5 bg-attn" />
            <span aria-hidden="true" className="absolute -bottom-1 left-[5px] size-3.5 rounded-full border-[2.5px] border-attn bg-surface group-focus-visible/h:ring-2 group-focus-visible/h:ring-attn/50" />
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-2xs text-faint tabular-nums">{axis.map((t, i) => <span key={i}>{t}</span>)}</div>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        <BoundInput side="min" cond={cond} name={name} onEdit={onEdit} />
        <BoundInput side="max" cond={cond} name={name} onEdit={onEdit} />
      </div>
      <p className={cx("mt-1.5 mb-0 h-4 truncate text-xs leading-4 tabular-nums", crossed ? "text-notice-warn" : "text-faint")}>{note}</p>
    </>
  );
}
