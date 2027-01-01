"use client";

// Xem nhanh một mã ngay trong trang Lọc cổ phiếu: nến 90 phiên, từng điều kiện của bộ lọc đạt hay không, trạng thái, đường sang các trang chi
// tiết. Từ 1081px là ngăn bên phải khung kết quả (không chặn trang); nhỏ hơn thì là hộp thoại. Phím ↑ ↓ qua mã khác, Escape đóng.
// Chỉ mô tả trạng thái: không có vùng mua hay cắt lỗ của hệ thống ở đây.
import { ChevronDown, ChevronUp, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPct, fmtPrice, fmtVolume } from "@/lib/format";
import { fundamentalHref, holdingHref, paperOrderHref, patternHref, symbolHref } from "@/lib/market";
import { isActive, passes, type Cond, type FilterContext } from "@/lib/screener";
import { condText, condValue, eventLabel, type TextContext } from "@/lib/screenerText";
import type { ScanCandles, ScanRow } from "@/lib/types";
import { CandlePaths, candleShape } from "./Candles";
import { phaseLine, sessionTone, tone } from "./ResultsTable";
import { STAGE_DOT } from "./stageDot";
import { useSize } from "./useSize";

export const QUICK_CANDLES = 90;
const PLOT = 200, GAP = 12, VOL = 38, AXIS = 18, GUTTER = 48;
const CHART_H = PLOT + GAP + VOL + AXIS;
/** Mức xác nhận, vô hiệu cách giá xa hơn chừng này thì không kéo giãn biểu đồ để vẽ */
const LEVEL_MAX = 0.22;
/** Sự kiện ghi dưới nến (ở đáy cú xuống), còn lại ghi trên nến */
const BELOW = new Set(["PS", "SC", "SC failed", "ST", "Spring", "Test", "LPS", "SOW", "SOW nội bộ", "LPSY"]);

function QuickChart({ r, c }: { r: ScanRow; c: ScanCandles }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const plot = Math.max(1, w - GUTTER);
  const drawn = useMemo(() => {
    const close = c.c[c.c.length - 1];
    // Mức tính theo % so với giá đóng cửa của phiên quét, nên vẫn đúng khi giá cũ đã được điều chỉnh lại
    const level = (pct: number | null) => (pct == null ? null : close * (1 + pct / 100));
    const levels = [{ v: level(r.confirm_pct), label: "Xác nhận", cls: "stroke-attn", text: "fill-attn" }, { v: level(r.invalidate_pct), label: "Vô hiệu", cls: "stroke-event", text: "fill-event" }]
      .filter((l): l is typeof l & { v: number } => l.v != null && Math.abs(l.v / close - 1) < LEVEL_MAX);
    const shape = candleShape(c, QUICK_CANDLES, plot, PLOT, 20, levels.map((l) => l.v));
    const vmax = Math.max(1, ...c.v.slice(shape.from));
    let volume = "";
    for (let i = 0; i < shape.n; i++) {
      const h = (c.v[shape.from + i] / vmax) * VOL;
      volume += `M${(i * shape.step + shape.step * 0.17).toFixed(1)} ${(PLOT + GAP + VOL - h).toFixed(1)}h${(shape.step * 0.66).toFixed(1)}v${h.toFixed(1)}h${(-shape.step * 0.66).toFixed(1)}z`;
    }
    const used: { x: number; y: number }[] = [];
    const marks: { key: string; text: string; x: number; y: number; sure: boolean }[] = [];
    for (const e of r.events) {
      const i = c.t.indexOf(e.date);
      if (i < shape.from) continue;
      const below = BELOW.has(e.kind), text = eventLabel(e.kind).replace(" phân phối", "");
      const half = text.length * 3.4 + 2;
      const x = Math.min(plot - half, Math.max(half, (i - shape.from + 0.5) * shape.step));
      let y = below ? shape.y(c.l[i]) + 14 : shape.y(c.h[i]) - 6;
      while (used.some((u) => Math.abs(u.x - x) < 30 && Math.abs(u.y - y) < 12)) y += below ? 12 : -12;
      if (y < 9 || y > PLOT + 4 || marks.length >= 8) continue;
      used.push({ x, y });
      marks.push({ key: `${e.kind}${e.date}`, text, x, y, sure: e.status === "confirmed" });
    }
    return { close, levels, shape, volume, marks };
  }, [c, r, plot]);
  const { shape, levels, close } = drawn;
  const hover = at == null || at >= shape.n ? null : shape.from + at;
  const last = c.t.length - 1;
  const grid = [0.125, 0.375, 0.625, 0.875].map((p) => shape.lo + (shape.hi - shape.lo) * p);
  const taken = [...levels.map((l) => shape.y(l.v)), shape.y(close)];
  const dates = shape.n < 8 ? [last] : [shape.from, shape.from + Math.floor(shape.n / 3), shape.from + Math.floor((2 * shape.n) / 3), last];
  return (
    <figure className="m-0">
      <figcaption className="flex h-5 items-center gap-x-2.5 overflow-hidden text-xs whitespace-nowrap text-muted tabular-nums">
        {hover == null ? <>{fmtInt(shape.n)} phiên, tới {fmtDate(c.t[last])}</> : (
          <>
            <span>{fmtDateShort(c.t[hover])}</span><span>Mở {fmtPrice(c.o[hover])}</span><span>Cao {fmtPrice(c.h[hover])}</span><span>Thấp {fmtPrice(c.l[hover])}</span>
            <span>Đóng <b className="font-semibold text-fg">{fmtPrice(c.c[hover])}</b></span><span>KL {fmtVolume(c.v[hover])}</span>
          </>
        )}
      </figcaption>
      <div ref={ref} style={{ height: CHART_H }}>
        {w > 0 && (
          <svg width={w} height={CHART_H} role="img" className="block touch-pan-y text-[11px] tabular-nums"
            aria-label={`Nến ngày ${r.symbol}, ${shape.n} phiên tới ${fmtDate(c.t[last])}, đóng cửa ${fmtPrice(close)}. ${levels.map((l) => `Mức ${l.label.toLowerCase()} ${fmtPrice(l.v)}.`).join(" ")}`}
            onPointerMove={(e) => {
              const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / shape.step);
              setAt(i >= 0 && i < shape.n ? i : null);
            }} onPointerLeave={() => setAt(null)}>
            {grid.map((v) => (
              <g key={v}>
                <line x1="0" x2={plot} y1={shape.y(v)} y2={shape.y(v)} className="stroke-grid" />
                {!taken.some((y) => Math.abs(y - shape.y(v)) < 13) && <text x={w} y={shape.y(v) + 4} textAnchor="end" className="fill-muted">{fmtPrice(v)}</text>}
              </g>
            ))}
            <CandlePaths shape={shape} />
            <path d={drawn.volume} className="fill-faint/55" />
            {levels.map((l) => (
              <g key={l.label}>
                <line x1="0" x2={plot} y1={shape.y(l.v)} y2={shape.y(l.v)} className={l.cls} strokeWidth="1.5" strokeDasharray="6 4" />
                <text x="2" y={shape.y(l.v) - 5} className={cx(l.text, "stroke-surface font-semibold [paint-order:stroke]")} strokeWidth="3">{l.label}</text>
                <text x={w} y={shape.y(l.v) + 4} textAnchor="end" className={cx(l.text, "font-semibold")}>{fmtPrice(l.v)}</text>
              </g>
            ))}
            {!levels.some((l) => Math.abs(shape.y(l.v) - shape.y(close)) < 12) && <text x={w} y={shape.y(close) + 4} textAnchor="end" className="fill-fg font-semibold">{fmtPrice(close)}</text>}
            {drawn.marks.map((m) => (
              <text key={m.key} x={m.x} y={m.y} textAnchor="middle" strokeWidth="3" className={cx("stroke-surface font-semibold [paint-order:stroke]", m.sure ? "fill-fg" : "fill-muted")}>{m.text}{m.sure ? "" : "?"}</text>
            ))}
            {hover != null && at != null && <line x1={(at + 0.5) * shape.step} x2={(at + 0.5) * shape.step} y1="0" y2={PLOT + GAP + VOL} className="stroke-muted" />}
            {dates.map((i, k) => (
              <text key={i} x={k === dates.length - 1 && dates.length > 1 ? plot : (i - shape.from) * shape.step} y={CHART_H - 4} textAnchor={k === dates.length - 1 && dates.length > 1 ? "end" : "start"} className="fill-muted">{fmtDateShort(c.t[i])}</text>
            ))}
          </svg>
        )}
      </div>
    </figure>
  );
}

function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[34px] items-center justify-between gap-4 border-b border-line py-1.5 last:border-b-0">
      <dt className="min-w-0">{label}</dt>
      <dd className="m-0 min-w-0 text-right">{children}</dd>
    </div>
  );
}

const GO = "inline-flex h-10 flex-1 items-center justify-center rounded-lg border border-line-strong px-2 text-[13px] font-semibold whitespace-nowrap text-fg transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-attn max-wide:h-11";
const ICON = "grid size-8 flex-none cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent max-wide:size-11";

export interface QuickViewProps {
  r: ScanRow;
  /** Phiên của danh sách đang xem */
  asOf: string;
  candles: ScanCandles | null;
  failed: boolean;
  onRetry: () => void;
  conds: Cond[];
  ctx: FilterContext;
  text: TextContext;
  star: ReactNode;
  /** Mở bằng bàn phím: đưa focus vào khung */
  focus: boolean;
  /** Mã trước, mã sau trong danh sách; null khi hết */
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
}

function Body({ r, asOf, candles, failed, onRetry, conds, ctx, text, star, onPrev, onNext, onClose, modal, titleRef }: QuickViewProps & { modal: boolean; titleRef: React.Ref<HTMLHeadingElement> }) {
  const active = conds.filter(isActive);
  return (
    <>
      <div className="flex flex-none items-start gap-1 border-b border-line py-3 pr-3 pl-2">
        {star}
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 ref={titleRef} tabIndex={-1} id="quick-title" className="m-0 flex items-baseline gap-2 text-xl leading-6 font-bold outline-none">
            {r.symbol}<span className="text-xs font-medium text-muted">{r.exchange}</span>
            {r.held && <span className="rounded bg-raised px-1.5 text-2xs leading-4 font-medium text-fg-2">đang giữ</span>}
          </h2>
          <p className="m-0 truncate text-[12.5px] text-muted" title={r.name ?? undefined}>{r.name ?? "Chưa có tên công ty"}</p>
        </div>
        <div className="flex-none pt-0.5 text-right tabular-nums">
          <b className="block text-xl leading-6 font-bold">{fmtPrice(r.close)}</b>
          <span className={cx("text-[13px]", sessionTone(r))}>{fmtPct(r.day_pct)}</span>
          {r.as_of < asOf && <span className="ml-1.5 text-2xs text-event">đến {fmtDateShort(r.as_of)}</span>}
        </div>
        <div className="ml-1 flex flex-none max-wide:-mt-1">
          {modal && (
            <>
              <button type="button" aria-label="Mã trước trong danh sách" disabled={!onPrev} onClick={onPrev ?? undefined} className={cx(ICON, "max-[359px]:hidden")}><ChevronUp aria-hidden="true" className="size-5" /></button>
              <button type="button" aria-label="Mã sau trong danh sách" disabled={!onNext} onClick={onNext ?? undefined} className={cx(ICON, "max-[359px]:hidden")}><ChevronDown aria-hidden="true" className="size-5" /></button>
            </>
          )}
          <button type="button" data-close aria-label="Đóng xem nhanh" title="Đóng (Esc)" onClick={onClose} className={ICON}><X aria-hidden="true" className="size-[18px]" /></button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-3 text-[13px] scroll-thin">
        {candles?.t.length ? <QuickChart r={r} c={candles} /> : (
          <div><div className="h-5" /><div style={{ height: CHART_H }}>
            {candles ? <p className="m-0 flex h-full items-center justify-center text-muted">Chưa có nến ngày của {r.symbol}.</p>
              : failed ? (
                <div role="alert" className="flex h-full flex-col items-center justify-center gap-2.5 text-muted">Không tải được biểu đồ {r.symbol}.<Button variant="ghost" onClick={onRetry} className="h-9! text-[13px]">Thử lại</Button></div>
              ) : <Skeleton className="h-full w-full" />}
          </div></div>
        )}
        {active.length > 0 && (
          <>
            <h3 className="m-0 mt-4 mb-1 text-[13px] font-semibold">So với bộ lọc</h3>
            <dl className="m-0 tabular-nums">
              {active.map((c) => {
                const ok = passes(r, c, ctx);
                return (
                  <Line key={c.id} label={<span className="flex gap-2"><span aria-hidden="true" className={cx("w-3 flex-none font-bold", ok ? "text-attn" : "text-faint")}>{ok ? "✓" : "✕"}</span><span className="sr-only">{ok ? "Đạt:" : "Không đạt:"}</span><span className="text-fg-2">{condText(c, text)}</span></span>}>
                    <span className={ok ? "font-semibold" : "text-muted"}>{condValue(r, c, text, ctx)}</span>
                  </Line>
                );
              })}
            </dl>
          </>
        )}
        <h3 className="m-0 mt-4 mb-1 text-[13px] font-semibold">Trạng thái</h3>
        <dl className="m-0 tabular-nums [&_dt]:text-muted">
          <Line label="Giai đoạn"><span className="inline-flex items-center gap-[7px]"><span aria-hidden="true" className={cx("size-[7px] flex-none rounded-full", STAGE_DOT[r.stage_group] ?? STAGE_DOT.unclear)} />{r.stage}</span></Line>
          <Line label="Pha">{phaseLine(r)}</Line>
          <Line label="So với VN-Index, 60 phiên"><span className={tone(r.rs60)}>{fmtPct(r.rs60)}</span></Line>
          <Line label="Cách đỉnh 52 tuần">{fmtPct(r.high52_pct)}</Line>
          <Line label="GTGD trung bình 20 phiên">{fmtDec1(r.value20)} tỷ</Line>
          <Line label="Vốn hóa">{r.cap == null ? <span className="text-faint">chưa có</span> : `${fmtInt(r.cap)} tỷ`}</Line>
          <Line label="Ngành">{text.sectors.get(r.sector) ?? "Khác"}</Line>
        </dl>
      </div>
      <div className="flex flex-none gap-2 border-t border-line p-3 max-sm:grid max-sm:grid-cols-2">
        <Link href={r.ltsr_state ? patternHref(r.symbol) : symbolHref(r.symbol)} className={GO}>Phương pháp Wyckoff</Link>
        <Link href={fundamentalHref(r.symbol)} className={GO}>Cơ bản</Link>
        <Link href={holdingHref(r.symbol)} className={GO}>Thử nắm giữ</Link>
        <Link href={paperOrderHref(r.symbol)} className={GO}>Đặt lệnh</Link>
      </div>
    </>
  );
}

/** Đang gõ, kéo khoảng số hoặc có hộp thoại khác đang mở thì phím mũi tên, Escape không thuộc về khung này. */
const busy = (t: EventTarget | null) =>
  (t instanceof Element && t.closest("input, textarea, select, [role=slider], [contenteditable=true]") != null) || document.querySelector("dialog[open]:not([data-quick-view])") != null;

/** `modal`: hộp thoại (dưới 1081px). Chuyển mã giữ nguyên khung và vị trí cuộn, chỉ đổi nội dung. */
export function QuickView({ modal, ...props }: QuickViewProps & { modal: boolean }) {
  const { onPrev, onNext, onClose, focus } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    if (d || focus) title.current?.focus({ preventScroll: true });
    // Chỉ lúc mở; qua mã khác không giành lại focus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);
  const keys = useRef({ onPrev, onNext, onClose });
  useEffect(() => { keys.current = { onPrev, onNext, onClose }; });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || busy(e.target)) return;
      const k = keys.current;
      const act = e.key === "ArrowUp" ? (k.onPrev ?? (() => {})) : e.key === "ArrowDown" ? (k.onNext ?? (() => {})) : e.key === "Escape" ? k.onClose : null;
      if (!act) return;
      e.preventDefault();
      act();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const body = <Body {...props} modal={modal} titleRef={title} />;
  if (modal) {
    return (
      <dialog ref={dialog} id="quick-view" data-quick-view aria-labelledby="quick-title" onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-sm text-fg backdrop:bg-black/60 sm:ml-auto sm:w-[480px] sm:border-l sm:border-line sm:motion-safe:animate-drawer-in">
        <div className="flex h-full flex-col">{body}</div>
      </dialog>
    );
  }
  return (
    <aside id="quick-view" aria-labelledby="quick-title" className="absolute inset-y-0 right-0 z-20 flex w-[480px] max-w-full flex-col border-l border-line-strong bg-surface shadow-lg motion-safe:animate-drawer-in">{body}</aside>
  );
}
