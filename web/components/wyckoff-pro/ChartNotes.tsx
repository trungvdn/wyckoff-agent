"use client";

// Ghi chú dán trên biểu đồ (#113, docs/handoff-dashboard.md#ghi-chú-trên-biểu-đồ): đọc, viết, sửa tại chỗ, kéo tới đâu cũng được. Ghi chú là HTML
// nằm trên canvas; mỗi lần biểu đồ vẽ lại (kéo, phóng, đổi cỡ) thì `NotesLayer` gọi `place` nên ghi chú đi cùng nến trong đúng khung hình đó.
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref, type RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { clampSpot, defaultSpot, edgeToward, NOTE_MAX_CHARS, noteIndex, type ChartNote, type NoteSpot, type Point } from "@/lib/chartNotes";
import { fmtDate, fmtInt } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import type { Logical } from "lightweight-charts";
import type { ProChartHandle } from "./chartEngine";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";
import { isDirty, type ChartNotes as Notes, type NoteDraft } from "./useChartNotes";

const DRAG_SLOP = 4, KEY_STEP = 8, KEY_LEAP = 40;
const DRAFT = "draft";
const ARROWS: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
/** Vẽ một khung hình: đặt mọi ghi chú và kẻ đường nối vào `ctx` */
export type PaintNotes = (c: ProChartHandle, ctx: CanvasRenderingContext2D | null, color: string) => void;
interface Item { key: string; i: number; spot: NoteSpot | undefined; draft: boolean }

export function ChartNotes({ data: d, notes, chart, paint }: { data: Analysis; notes: Notes; chart: RefObject<ProChartHandle | null>; paint: Ref<PaintNotes> }) {
  const tf = d.timeframe;
  const { draft } = notes;
  const layerRef = useRef<HTMLDivElement>(null);
  const placed = useRef(new Map<string, Point>());
  const drag = useRef<{ key: string; at: Point } | null>(null);        // chỗ đang kéo, chưa lưu
  const press = useRef<{ key: string; x: number; y: number; from: Point; moved: boolean } | null>(null);
  const movedRef = useRef(false);                                      // vừa kéo xong: lần bấm theo sau không mở ghi chú

  // Ghi chú cũ trước để ghi chú viết sau nằm trên; ghi chú đang sửa nhường chỗ cho ô viết
  const visible = !notes.shown ? [] : [...notes.list].reverse().filter((n) => n.id !== draft?.id && noteIndex(d.bars, n.day, tf) >= 0);
  const items: Item[] = [];
  const add = (key: string, i: number, spot: NoteSpot | undefined, isDraft: boolean) =>
    items.push({ key, i, spot, draft: isDraft });
  for (const n of visible) add(String(n.id), noteIndex(d.bars, n.day, tf), n.pos[tf], false);
  if (draft && d.bars.length) add(DRAFT, Math.max(noteIndex(d.bars, draft.day, tf), 0), draft.pos[tf], true);
  items.sort((a, b) => Number(!a.spot) - Number(!b.spot));             // đã có chỗ xếp trước, để ghi chú chưa kéo tránh ra

  const latest = useRef({ items, bars: d.bars });
  const place = useCallback<PaintNotes>((c, ctx, color) => {
    const layer = layerRef.current;
    if (!layer) return;
    const time = c.chart.timeScale(), step = time.options().barSpacing;
    const pane = { w: time.width(), h: c.chart.panes()[0].getHeight() }, whole = { w: pane.w, h: layer.clientHeight };
    if (pane.w <= 0 || pane.h <= 0) return;
    // Đọc cỡ hết rồi mới ghi, để trình duyệt không phải tính lại bố cục giữa chừng
    const rows = latest.current.items.flatMap((item) => {
      const el = layer.querySelector<HTMLElement>(`[data-note="${item.key}"]`), bar = latest.current.bars[item.i];
      const x = bar ? time.logicalToCoordinate(item.i as Logical) : null;
      const high = bar && c.candles.priceToCoordinate(bar.h), low = bar && c.candles.priceToCoordinate(bar.l);
      return !el || x === null || high == null || low == null ? [] : [{ item, el, bar, at: { x: x as number, high: high as number, low: low as number }, box: { w: el.offsetWidth, h: el.offsetHeight } }];
    });
    layer.style.setProperty("--pane-w", `${pane.w}px`);
    layer.style.setProperty("--pane-h", `${pane.h}px`);
    const taken: (Point & typeof pane)[] = [];
    for (const { item, el, bar, at, box } of rows) {
      const held = drag.current?.key === item.key ? drag.current.at : null;
      const y = item.spot ? c.candles.priceToCoordinate(item.spot.ratio * bar.c) : null;
      const want = held ?? (item.spot && y !== null ? { x: at.x + item.spot.bars * step, y: y as number } : defaultSpot(at, box, pane, taken));
      // Nến còn trong khung nhìn thì ghi chú nằm trọn trong vùng giá; nến đã trôi ra ngoài thì ghi chú trôi theo
      const seen = at.x >= 0 && at.x <= pane.w;
      const inside = clampSpot(want, box, item.draft ? whole : pane);
      const p = seen || held || item.draft ? inside : { x: want.x, y: inside.y };
      placed.current.set(item.key, p);
      if (!held) taken.push({ ...p, ...box });
      el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      el.style.visibility = p.x + box.w < 0 || p.x > pane.w ? "hidden" : "visible";
      if (!ctx || !seen) continue;
      const above = p.y + box.h / 2 < (at.high + at.low) / 2;
      const tip = { x: at.x, y: above ? at.high - 3 : at.low + 3 }, edge = edgeToward(p, box, tip);
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(edge.x, edge.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);
  useImperativeHandle(paint, () => place, [place]);

  /** Đặt lại ngay, và vẽ lại đường nối ở khung hình tới. */
  function redraw() {
    const c = chart.current;
    if (!c) return;
    place(c, null, "");
    c.notes.refresh();
  }
  useLayoutEffect(() => {
    latest.current = { items, bars: d.bars };
    redraw();
  });

  // Mở ô viết: con trỏ vào ô ngay; đóng thì trả focus về nút đã mở, nút đó không còn thì về biểu đồ
  const opener = useRef<HTMLElement | null>(null);
  const draftKey = draft?.key ?? null;
  useLayoutEffect(() => {
    if (draftKey === null) return;
    const now = document.activeElement;
    if (now instanceof HTMLElement && now !== document.body && !layerRef.current?.contains(now)) opener.current = now;
    layerRef.current?.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: window.matchMedia("(min-width: 860px)").matches });
  }, [draftKey]);
  const wasOpen = useRef(false);
  const editing = useRef<number | null>(null);
  const draftId = draft?.id ?? null;
  useEffect(() => {
    if (draftKey !== null) { wasOpen.current = true; editing.current = draftId; return; }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const back = opener.current, now = document.activeElement;
    opener.current = null;
    if (!now || now === document.body) {
      const pen = editing.current === null ? null : layerRef.current?.querySelector<HTMLElement>(`[data-note="${editing.current}"] [data-edit]`);
      (back?.isConnected && back.checkVisibility() ? back : pen ?? chart.current?.box)?.focus({ preventScroll: true });
    }
  }, [draftKey, draftId, chart]);

  /** Chỗ đang đứng tính theo nến và giá, để lần sau, máy khác, cỡ màn khác vẫn ở đúng chỗ đó so với nến. */
  function spotOf(key: string): NoteSpot | null {
    const c = chart.current, item = items.find((x) => x.key === key);
    if (!c || !item) return null;
    const bar = d.bars[item.i], time = c.chart.timeScale();
    const p = placed.current.get(key), x = time.logicalToCoordinate(item.i as Logical), price = p ? c.candles.coordinateToPrice(p.y) : null;
    if (!p || x === null || price === null) return null;
    const round = (v: number) => Math.round(v * 1e4) / 1e4;
    return { bars: round((p.x - x) / time.options().barSpacing), ratio: round(price / bar.c) };
  }
  function drop(key: string) {
    const spot = drag.current && spotOf(key);
    drag.current = null;
    if (!spot) return redraw();
    if (key === DRAFT) return notes.patchDraft({ pos: { ...draft?.pos, [tf]: spot } });
    const n = notes.list.find((v) => String(v.id) === key);
    if (n) notes.move(n, tf, spot);
  }
  /** Lưu kèm chỗ đang đứng để ghi chú không tự dời khi có thêm ghi chú khác. Điện thoại thì không: chỗ ở màn hẹp không hợp màn rộng. */
  const save = () => void notes.save(!notes.compact && draft && !draft.pos[tf] ? { [tf]: spotOf(DRAFT) ?? undefined } : undefined);

  // Kéo bằng chuột, ngón tay hoặc phím mũi tên (Shift đi xa hơn). Nghe ở lớp phủ, phần cầm được đánh dấu `data-grip`
  function onPointerDown(e: PointerEvent<HTMLElement>) {
    const hit = gripOf(e.target), from = hit && placed.current.get(hit.key);
    movedRef.current = false;
    if (!e.isPrimary || e.button !== 0 || !hit || !from) return;
    hit.el.setPointerCapture(e.pointerId);
    press.current = { key: hit.key, x: e.clientX, y: e.clientY, from, moved: false };
    if (hit.key !== DRAFT) notes.setFront(Number(hit.key));
  }
  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    p.moved = movedRef.current = true;
    drag.current = { key: p.key, at: { x: p.from.x + dx, y: p.from.y + dy } };
    redraw();
  }
  function onPointerUp() {
    const p = press.current;
    press.current = null;
    if (p?.moved) drop(p.key);
  }
  function onPointerCancel() {
    press.current = null;
    drag.current = null;
    redraw();
  }
  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const dir = ARROWS[e.key], hit = dir && gripOf(e.target), from = hit && placed.current.get(hit.key);
    if (!dir || !hit || !from) return;
    e.preventDefault();
    const step = e.shiftKey ? KEY_LEAP : KEY_STEP;
    drag.current = { key: hit.key, at: { x: from.x + dir.x * step, y: from.y + dir.y * step } };
    redraw();
  }
  /** Nhả phím hoặc rời ghi chú thì lưu chỗ mới. */
  function settle() {
    if (drag.current && !press.current) drop(drag.current.key);
  }

  return (
    <div ref={layerRef} role="group" aria-label="Ghi chú trên biểu đồ" className={css.notes}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onKeyDown={onKeyDown} onKeyUp={settle} onBlur={settle}>
      {visible.map((n) => {
        const day = fmtDate(n.day), key = String(n.id), front = notes.front === n.id || undefined;
        return notes.isCollapsed(n) ? (
          <button key={key} type="button" data-grip data-note={key} data-front={front} className={css.noteDot} aria-label={`Mở ghi chú ${day}`} title={`${day}: ${brief(n)}`}
            onClick={() => { if (!movedRef.current) notes.collapse(n, false); movedRef.current = false; }}>
            <ProIcon name="note" size={15} />
          </button>
        ) : (
          <article key={key} data-note={key} data-front={front} className={css.noteCard} aria-label={`Ghi chú ${day}`}>
            <header>
              <Grip day={day}>{day}</Grip>
              <button type="button" aria-label={`Thu gọn ghi chú ${day}`} title="Thu gọn" onClick={() => notes.collapse(n, true)}><ProIcon name="minus" size={15} /></button>
              <button type="button" aria-label={`Sửa ghi chú ${day}`} title="Sửa" data-edit onClick={() => notes.revise(n)}><ProIcon name="pen" size={15} /></button>
              <button type="button" aria-label={`Xóa ghi chú ${day}`} title="Xóa" onClick={() => notes.remove(n)}><ProIcon name="close" size={14} /></button>
            </header>
            <p tabIndex={0}>{n.text}</p>
          </article>
        );
      })}
      {draft && d.bars.length > 0 && <Editor d={d} draft={draft} notes={notes} onSave={save} />}
    </div>
  );
}

const brief = (n: ChartNote) => (n.text.length > 80 ? `${n.text.slice(0, 80)}…` : n.text);

/** Phần cầm để kéo dưới con trỏ và ghi chú của nó */
function gripOf(target: EventTarget): { el: Element; key: string } | null {
  const el = target instanceof Element ? target.closest("[data-grip]") : null;
  const key = el?.closest<HTMLElement>("[data-note]")?.dataset.note;
  return el && key ? { el, key } : null;
}

function Grip({ day, children }: { day: string; children?: ReactNode }) {
  return (
    <button type="button" data-grip className={css.noteGrip} aria-label={`Di chuyển ghi chú ${day}, dùng phím mũi tên`} title="Kéo để di chuyển, hoặc dùng phím mũi tên">
      <ProIcon name="grip" size={14} />{children}
    </button>
  );
}

function Editor({ d, draft, notes, onSave }: { d: Analysis; draft: NoteDraft; notes: Notes; onSave: () => void }) {
  const left = NOTE_MAX_CHARS - draft.text.length;
  function onKey(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onSave();
    } else if (e.key === "Escape") {
      e.preventDefault();                 // không để Esc thoát luôn chế độ tập trung
      if (!isDirty(draft)) notes.cancel();
      else notes.patchDraft({ error: "Chưa lưu. Bấm Lưu, hoặc Hủy để bỏ nội dung vừa viết." });
    }
  }
  return (
    <form data-note={DRAFT} data-front className={cx(css.noteCard, css.noteEdit)} aria-label={draft.id === null ? "Viết ghi chú" : "Sửa ghi chú"} onKeyDown={onKey}
      onSubmit={(e) => { e.preventDefault(); onSave(); }}>
      <header>
        <Grip day={fmtDate(draft.day)} />
        <input type="date" required aria-label="Phiên của ghi chú" value={draft.day} min={draft.from.day < d.bars[0].t ? draft.from.day : d.bars[0].t} max={d.as_of} disabled={draft.busy}
          onChange={(e) => { if (e.target.value) notes.patchDraft({ day: e.target.value, pos: {} }); }} />
      </header>
      <textarea value={draft.text} maxLength={NOTE_MAX_CHARS} readOnly={draft.busy} aria-label={`Nội dung ghi chú ${d.symbol}`} placeholder="Ghi lại nhận định của bạn"
        onChange={(e) => notes.patchDraft({ text: e.target.value, error: null })} />
      {draft.error ? <small role="alert" className="text-neg">{draft.error}</small> : left < 200 ? <small className="tabular-nums">Còn {fmtInt(left)} ký tự</small> : null}
      <footer>
        <button type="button" onClick={notes.cancel} disabled={draft.busy} className={css.outline}>Hủy</button>
        <button type="submit" disabled={draft.busy || !draft.text.trim()} title="Ctrl + Enter" className={css.primary}>{draft.busy ? "Đang lưu" : "Lưu"}</button>
      </footer>
    </form>
  );
}
