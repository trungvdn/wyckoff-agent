"use client";

// Chữ người dùng đặt trên biểu đồ (nút Text, docs/handoff-dashboard.md#công-cụ-vẽ). Là HTML nằm trên canvas như ghi chú: mỗi lần biểu đồ vẽ lại thì
// `place` đặt chữ theo nến và giá. Bấm để chọn, kéo để dời, bấm đúp để sửa; bàn phím: mũi tên dời, Enter sửa, Delete xóa.
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref, type RefObject } from "react";
import type { Logical } from "lightweight-charts";
import { clampSpot, type Point } from "@/lib/chartNotes";
import { TEXT_COLORS, TEXT_MAX, TEXT_SIZES, textSpot, type Drawing, type TextStyle } from "@/lib/drawings";
import type { Analysis } from "@/lib/types";
import { barIndexOf } from "@/lib/wyckoffPro";
import type { ProChartHandle } from "./chartEngine";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";
import type { TextDraft, Texts } from "./useTexts";

const DRAG_SLOP = 4, KEY_STEP = 4, KEY_LEAP = 24, GAP = 6;
const DRAFT = "draft";
const ARROWS: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
const PX = { s: 12, m: 15, l: 21 };
const INK = { fg: "var(--color-fg)", gold: "var(--color-pro)", blue: "var(--color-pro-blue)", green: "var(--color-pos)", red: "var(--color-neg)" };
const SIZE_NAME = { s: "nhỏ", m: "vừa", l: "lớn" };
const COLOR_NAME = { fg: "mặc định", gold: "vàng", blue: "xanh dương", green: "xanh lá", red: "đỏ" };
const look = (x: TextStyle): CSSProperties => ({ "--text-px": `${PX[x.size ?? "m"]}px`, color: INK[x.color ?? "fg"] }) as CSSProperties;

export type PlaceTexts = (c: ProChartHandle) => void;

export function ChartTexts({ data: d, texts, chart, toolsRef, paint, idle, top }: {
  data: Analysis;
  texts: Texts;
  chart: RefObject<ProChartHandle | null>;
  /** Hàng nút của chữ đang chọn */
  toolsRef: RefObject<HTMLDivElement | null>;
  paint: Ref<PlaceTexts>;
  /** Đang là con trỏ; đang vẽ nét khác thì chữ không nhận chuột */
  idle: boolean;
  /** Mép dưới của dải pha khi đang hiện */
  top: number;
}) {
  const { list, selected, draft } = texts;
  const layerRef = useRef<HTMLDivElement>(null);
  const placed = useRef(new Map<string, Point>());
  const drag = useRef<{ id: string; at: Point } | null>(null);          // chỗ đang kéo, chưa lưu
  const press = useRef<{ id: string; x: number; y: number; from: Point; moved: boolean } | null>(null);
  const focusOn = useRef<string | null>(null);                          // chữ cần nhận bàn phím sau khi gõ xong

  const shown = list.filter((x) => x.id !== draft?.id);
  const items = [...shown.map((x) => ({ key: x.id, a: x.a, dx: x.dx ?? 0 })), ...(draft ? [{ key: DRAFT, a: draft.a, dx: draft.dx }] : [])];
  const latest = useRef({ items, bars: d.bars, picked: selected?.id, top });

  const place = useCallback<PlaceTexts>((c) => {
    const layer = layerRef.current, cur = latest.current;
    if (!layer) return;
    const time = c.chart.timeScale(), step = time.options().barSpacing, pane = { w: time.width(), h: c.chart.panes()[0].getHeight() };
    if (pane.w <= 0 || pane.h <= 0) return;
    const tools = toolsRef.current, toolBox = tools && { w: tools.offsetWidth, h: tools.offsetHeight };
    const rows = cur.items.flatMap(({ key, a, dx }) => {
      const el = layer.querySelector<HTMLElement>(`[data-text="${key}"]`), i = barIndexOf(cur.bars, a.t);
      const x = i < 0 ? null : time.logicalToCoordinate(i as Logical), y = c.candles.priceToCoordinate(a.price);
      return el && x !== null && y !== null ? [{ key, el, at: { x: x + dx * step, y: y as number }, box: { w: el.offsetWidth, h: el.offsetHeight } }] : [];
    });
    layer.style.setProperty("--text-pane-w", `${pane.w}px`);
    layer.style.height = `${pane.h}px`;
    layer.style.clipPath = `inset(${cur.top}px 0 0 0)`;
    // Chữ nhỏ nằm trên chữ lớn để không bị che mất chỗ bấm
    const bySize = rows.map((r) => r.box.w * r.box.h).sort((a, b) => b - a);
    let seat: (Point & { w: number; h: number }) | null = null;
    for (const { key, el, at, box } of rows) {
      const held = drag.current?.id === key;
      // Góc đặt chữ còn trong khung nhìn thì chữ nằm trọn trong vùng nến (màn hẹp, chữ dài sát mép); đã trôi ra ngoài thì trôi theo
      const near = held || key === DRAFT || (at.x >= 0 && at.x <= pane.w && at.y >= cur.top && at.y <= pane.h);
      const want = held ? drag.current!.at : at, fit = near ? clampSpot(want, box, pane) : at;
      const p = near ? { x: fit.x, y: Math.max(fit.y, cur.top) } : fit;
      const seen = p.x + box.w > 0 && p.x < pane.w && p.y + box.h > cur.top && p.y < pane.h;
      placed.current.set(key, p);
      if (key !== DRAFT) el.style.zIndex = String(bySize.indexOf(box.w * box.h) + 1);
      el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      el.style.visibility = seen || key === DRAFT ? "visible" : "hidden";
      if (key === cur.picked && seen) seat = { ...p, ...box };
    }
    if (!tools || !toolBox) return;
    tools.style.visibility = seat ? "visible" : "hidden";
    if (!seat) return;
    const above = seat.y - toolBox.h - GAP;
    const t = clampSpot({ x: seat.x, y: above >= cur.top ? above : seat.y + seat.h + GAP }, toolBox, pane);
    tools.style.transform = `translate(${Math.round(t.x)}px, ${Math.round(t.y)}px)`;
  }, [toolsRef]);
  useImperativeHandle(paint, () => place, [place]);
  const redraw = () => { if (chart.current) place(chart.current); };
  useLayoutEffect(() => {
    latest.current = { items, bars: d.bars, picked: selected?.id, top };
    redraw();
  });
  // Lăn chuột trên chữ vẫn phóng, cuộn biểu đồ nằm dưới; React gắn wheel kiểu passive nên phải tự nghe
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const pass = (e: WheelEvent) => {
      e.preventDefault();
      chart.current?.box.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", e));
    };
    layer.addEventListener("wheel", pass, { passive: false });
    return () => layer.removeEventListener("wheel", pass);
  }, [chart]);
  useEffect(() => {
    if (!focusOn.current) return;
    const el = layerRef.current?.querySelector<HTMLElement>(`[data-text="${focusOn.current}"]`);
    focusOn.current = null;
    (el ?? chart.current?.box)?.focus({ preventScroll: true });
  });

  /** Thả chữ: chỗ mới tính theo nến gần nhất và giá, để lần sau và máy khác vẫn đúng chỗ. */
  function drop() {
    const c = chart.current, now = drag.current, item = now && list.find((x) => x.id === now.id), p = now && placed.current.get(now.id);
    drag.current = null;
    const last = d.bars.length - 1, xLast = c?.chart.timeScale().logicalToCoordinate(last as Logical) ?? null, price = c && p ? c.candles.coordinateToPrice(p.y) : null;
    if (!c || !item || !p || xLast === null || price === null || price < 0.01) return redraw();
    const spot = textSpot(last + (p.x - xLast) / c.chart.timeScale().options().barSpacing, last);
    texts.move(item, { t: d.bars[spot.i].t, price: Math.round(price * 100) / 100 }, spot.dx);
  }
  function onPointerDown(e: PointerEvent<HTMLElement>) {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>("button[data-text]") : null, id = el?.dataset.text;
    const from = id && placed.current.get(id);
    if (!e.isPrimary || e.button !== 0 || !el || !id || !from) return;
    // Ngón tay: chạm để chọn trước, rồi mới kéo; chưa chọn thì vuốt vẫn cuộn trang
    if (e.pointerType === "touch" && selected?.id !== id) return;
    el.setPointerCapture(e.pointerId);
    press.current = { id, x: e.clientX, y: e.clientY, from, moved: false };
  }
  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const p = press.current;
    if (!p || !e.isPrimary) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    p.moved = true;
    drag.current = { id: p.id, at: { x: p.from.x + dx, y: p.from.y + dy } };
    redraw();
  }
  function onPointerUp() {
    const p = press.current;
    press.current = null;
    if (p?.moved && drag.current) drop();
  }
  function onPointerCancel() {
    press.current = drag.current = null;
    redraw();
  }
  function onKeyDown(e: KeyboardEvent<HTMLElement>, x: Drawing) {
    const dir = ARROWS[e.key], from = placed.current.get(x.id);
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      texts.edit(x);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      texts.remove();
      chart.current?.box.focus({ preventScroll: true });
    } else if (e.key === "Escape" && press.current) {
      e.preventDefault();
      onPointerCancel();
    } else if (dir && from) {
      e.preventDefault();
      const step = e.shiftKey ? KEY_LEAP : KEY_STEP;
      drag.current = { id: x.id, at: { x: from.x + dir.x * step, y: from.y + dir.y * step } };
      redraw();
    }
  }
  /** Nhả phím mũi tên hoặc rời chữ thì lưu chỗ mới. */
  const settle = () => { if (drag.current && !press.current) drop(); };

  return (
    <div ref={layerRef} role="group" aria-label="Chữ trên biểu đồ" className={css.texts} data-idle={idle || undefined}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onKeyUp={settle} onBlur={settle}>
      {shown.map((x) => (
        <button key={x.id} type="button" data-text={x.id} data-on={x === selected || undefined} data-box={x.box} className={css.chartText} style={look(x)}
          aria-label={`Chữ bạn viết: ${x.text}`} title="Kéo để di chuyển, bấm đúp để sửa" onFocus={() => texts.select(x.id)} onClick={() => texts.select(x.id)} onDoubleClick={() => texts.edit(x)} onKeyDown={(e) => onKeyDown(e, x)}>
          {x.text}
        </button>
      ))}
      {draft && <Editor key={draft.id ?? `${draft.a.t}${draft.a.price}`} draft={draft} onCancel={() => { texts.cancel(); focusOn.current = draft.id ?? DRAFT; }}
        onDone={(text, keys) => { const id = texts.commit(text, keys); if (keys) focusOn.current = id ?? DRAFT; }} />}
    </div>
  );
}

/** Ô gõ nằm đúng chỗ của chữ và tự giãn theo nội dung. Enter hoặc bấm ra ngoài là xong, Shift+Enter xuống dòng, Esc bỏ. */
function Editor({ draft, onDone, onCancel }: { draft: TextDraft; onDone: (text: string, keys: boolean) => void; onCancel: () => void }) {
  const [text, setText] = useState(draft.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const closed = useRef(false), opened = useRef(0);
  useEffect(() => {
    opened.current = performance.now();
    ref.current?.focus({ preventScroll: window.matchMedia("(min-width: 860px)").matches });
    ref.current?.select();
  }, []);
  const close = (run: () => void) => { if (!closed.current) { closed.current = true; run(); } };
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      close(() => onDone(text, true));
    } else if (e.key === "Escape") {
      e.preventDefault();                 // không để Esc thoát luôn chế độ tập trung
      close(onCancel);
    }
  }
  function onBlur() {
    // Trên điện thoại, lần chạm vừa mở ô còn bắn thêm sự kiện chuột vào biểu đồ làm ô mất con trỏ
    if (performance.now() - opened.current < 500 && !text) requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    else close(() => onDone(text, false));
  }
  return (
    <div data-text={DRAFT} data-box={draft.box} className={`${css.chartText} ${css.textEdit}`} style={look(draft)}>
      <span aria-hidden="true">{`${text || "Nhập chữ"} `}</span>
      <textarea ref={ref} value={text} rows={1} maxLength={TEXT_MAX} aria-label="Nội dung chữ trên biểu đồ" placeholder="Nhập chữ" enterKeyHint="done" onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={onBlur} />
    </div>
  );
}

/** Nút của chữ đang chọn: cỡ, màu, khung nền, sửa, xóa. Bấm Màu thì hàng nút đổi thành năm ô màu. */
export function TextTools({ texts, onRemoved }: { texts: Texts; onRemoved: () => void }) {
  const [colors, setColors] = useState(false);
  const x = texts.selected;
  if (!x) return null;
  const size = x.size ?? "m", color = x.color ?? "fg";
  if (colors) {
    return TEXT_COLORS.map((k) => (
      <button key={k} type="button" aria-pressed={k === color} aria-label={`Màu ${COLOR_NAME[k]}`} title={`Màu ${COLOR_NAME[k]}`} onClick={() => { texts.restyle({ color: k === "fg" ? undefined : k }); setColors(false); }}>
        <span aria-hidden="true" className={css.inkDot} style={{ background: INK[k] }} />
      </button>
    ));
  }
  const next = TEXT_SIZES[(TEXT_SIZES.indexOf(size) + 1) % TEXT_SIZES.length];
  return (
    <>
      <button type="button" aria-label={`Cỡ chữ ${SIZE_NAME[size]}, đổi sang ${SIZE_NAME[next]}`} title={`Cỡ chữ: ${SIZE_NAME[size]}`} onClick={() => texts.restyle({ size: next === "m" ? undefined : next })}>
        <span aria-hidden="true" style={{ fontSize: PX[size], lineHeight: 1, fontWeight: 600 }}>A</span>
      </button>
      <button type="button" aria-label={`Màu chữ: ${COLOR_NAME[color]}`} title="Màu chữ" onClick={() => setColors(true)}><span aria-hidden="true" className={css.inkDot} style={{ background: INK[color] }} /></button>
      <button type="button" aria-pressed={x.box === true} aria-label="Khung nền của chữ" title={x.box ? "Bỏ khung nền" : "Thêm khung nền"} onClick={() => texts.restyle({ box: x.box ? undefined : true })}><ProIcon name="label" size={16} /></button>
      <button type="button" aria-label="Sửa chữ" title="Sửa chữ" onClick={() => texts.edit(x)}><ProIcon name="pen" size={15} /></button>
      <button type="button" aria-label="Xóa chữ" title="Xóa chữ" onClick={() => { texts.remove(); onRemoved(); }}><ProIcon name="trash" size={16} /></button>
    </>
  );
}
