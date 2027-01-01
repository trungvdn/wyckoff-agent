// Công cụ Vẽ Trading Range: vẽ bằng hai lần bấm hoặc kéo thả, bấm vào khung để chọn, kéo cạnh hoặc góc để chỉnh, xóa. Khung là nét vẽ của
// người dùng, không đổi vùng giá, sự kiện hay pha của hệ thống. Đang kéo thì vẽ thẳng lên biểu đồ, thả tay mới lưu.
import type { Logical } from "lightweight-charts";
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { newDrawingId, type Drawing, type DrawPoint } from "@/lib/drawings";
import { dragRange, gripAt, gripCursor, onEdge, rangeBox, removeSpot, snapPrice, type Grip, type RangeBox, type RangePoint, type Rect } from "@/lib/drawRange";
import type { Analysis } from "@/lib/types";
import { barIndexOf } from "@/lib/wyckoffPro";
import { setDrawings, type ProChartHandle } from "./chartEngine";
import type { Tool } from "./DrawRail";

const SLOP = 6;                            // px: rê quá chừng này mới là kéo
const REACH = { mouse: 7, touch: 18 };     // px: cầm cạnh, góc
const SNAP = { mouse: 8, touch: 16 };      // px: bám đỉnh, đáy nến

type Drag = { x: number; y: number; moved: boolean } & (
  | { kind: "draw"; a: DrawPoint; second: boolean }
  | { kind: "edge"; item: Drawing; box: RangeBox; grip: Grip; next: Drawing }
  | { kind: "tap" }
  | { kind: "void" }              // đã bấm Esc, chờ nhả tay: biểu đồ vẫn đứng yên
);

export function useRangeTool({ chart, toolsRef, data: d, tool, start, drawings, onDrawings, onBegin, onDone, top, labelReach }: {
  chart: RefObject<ProChartHandle | null>;
  /** Hai nút của khung đang chọn: nhãn số liệu, xóa */
  toolsRef: RefObject<HTMLDivElement | null>;
  data: Analysis;
  tool: Tool;
  /** Góc đầu đã đặt của khung đang vẽ */
  start: DrawPoint | null;
  drawings: Drawing[];
  onDrawings: (next: Drawing[]) => void;
  onBegin: (at: DrawPoint) => void;
  /** Vẽ xong một khung: về con trỏ */
  onDone: () => void;
  /** Mép trên của vùng vẽ: dưới dải pha khi đang hiện */
  top: number;
  /** Chạm gần nhãn sự kiện chừng này là mở chú thích, không chọn khung */
  labelReach: number;
}) {
  const [picked, setPicked] = useState<string | null>(null);      // mã của khung đang chọn
  const selected = (picked !== null && tool === "cross" && drawings.find((x) => x.id === picked)) || null;
  const drag = useRef<Drag | null>(null);

  const pointOf = (at: RangePoint): DrawPoint => ({ t: d.bars[at.i].t, price: at.price });
  const boxOf = (x: Drawing): RangeBox | null => {
    const a = barIndexOf(d.bars, x.a.t), b = x.b ? barIndexOf(d.bars, x.b.t) : -1;
    return x.kind !== "range" || !x.b || a < 0 || b < 0 ? null : rangeBox({ i: a, price: x.a.price }, { i: b, price: x.b.price });
  };
  const fromBox = (b: RangeBox, id: string, plain?: true): Drawing => ({ id, kind: "range", a: pointOf({ i: b.from, price: b.high }), b: pointOf({ i: b.to, price: b.low }), ...(plain && { plain }) });

  /** Tọa độ trong biểu đồ; `inside` là nằm trên vùng nến. */
  function spot(c: ProChartHandle, e: PointerEvent) {
    const r = c.box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return { x, y, inside: x >= 0 && x <= c.chart.timeScale().width() && y >= top && y <= c.chart.panes()[0].getHeight() };
  }
  /** Nến và giá dưới con trỏ, kẹp trong vùng nến. */
  function pointAt(c: ProChartHandle, x: number, y: number, touch: boolean): DrawPoint | null {
    const time = c.chart.timeScale(), yIn = Math.min(Math.max(y, top), c.chart.panes()[0].getHeight() - 1);
    const at = time.coordinateToLogical(Math.min(Math.max(x, 0), time.width())), raw = c.candles.coordinateToPrice(yIn);
    if (at === null || raw === null) return null;
    const i = Math.min(Math.max(Math.round(at), 0), d.bars.length - 1);
    const price = snapPrice(raw, yIn, d.bars[i], (p) => c.candles.priceToCoordinate(p), touch ? SNAP.touch : SNAP.mouse);
    return price > 0 ? pointOf({ i, price }) : null;
  }
  const indexed = (p: DrawPoint): RangePoint => ({ i: barIndexOf(d.bars, p.t), price: p.price });
  /** Khung dưới con trỏ: cạnh của khung đang chọn, rồi cạnh, rồi phần trong; cùng bậc thì khung nhỏ hơn, để khung nằm trong khung khác vẫn chọn được. */
  function hit(c: ProChartHandle, x: number, y: number, reach: number): { item: Drawing; box: RangeBox; grip: Grip } | null {
    const time = c.chart.timeScale(), half = time.options().barSpacing / 2;
    const found: { item: Drawing; box: RangeBox; grip: Grip; rank: number; area: number }[] = [];
    for (const item of drawings.toReversed()) {
      const box = boxOf(item);
      const l = box && time.logicalToCoordinate(box.from as Logical), r = box && time.logicalToCoordinate(box.to as Logical);
      const t = box && c.candles.priceToCoordinate(box.high), b = box && c.candles.priceToCoordinate(box.low);
      if (!box || l === null || r === null || t === null || b === null) continue;
      const grip = gripAt({ l: l - half, r: r + half, t, b }, x, y, reach);
      if (grip) found.push({ item, box, grip, rank: !onEdge(grip) ? 2 : item === selected ? 0 : 1, area: (r - l) * (b - t) });
    }
    return found.sort((p, q) => p.rank - q.rank || p.area - q.area)[0] ?? null;
  }
  /** Đang vẽ hoặc đang kéo cạnh thì biểu đồ đứng yên. */
  const hold = (c: ProChartHandle, on: boolean) => c.chart.applyOptions({ handleScroll: { pressedMouseMove: !on, horzTouchDrag: !on } });
  const cursor = (c: ProChartHandle, g: Grip | null) => {
    const look = g && gripCursor(g), host = c.box.parentElement;
    if (!host) return;
    if (look) host.dataset.grip = look;
    else delete host.dataset.grip;
  };

  /** Góc thứ hai: đủ thành khung thì lưu và chọn luôn để chỉnh tiếp. */
  function finish(a: DrawPoint, b: DrawPoint): boolean {
    const box = rangeBox(indexed(a), indexed(b));
    if (!box) return false;
    const item = fromBox(box, newDrawingId(), drawings.findLast((x) => x.kind === "range")?.plain);      // nhãn bật hay tắt như khung gần nhất
    onDrawings([...drawings, item]);
    setPicked(item.id);
    onDone();
    return true;
  }
  /** Bật, tắt nhãn số liệu của khung đang chọn. */
  function toggleLabel() {
    if (!selected) return;
    const next: Drawing = { ...selected, plain: selected.plain ? undefined : true };
    onDrawings(drawings.map((x) => (x === selected ? next : x)));
  }
  function remove() {
    if (!selected) return;
    onDrawings(drawings.filter((x) => x !== selected));
    setPicked(null);
  }

  function down(e: PointerEvent<HTMLElement>): boolean {
    const c = chart.current;
    if (!e.isPrimary) cancel(selected);          // thêm ngón thứ hai: bỏ thao tác đang dở, trả biểu đồ về cuộn được
    drag.current = null;
    if (!c || !e.isPrimary || e.button !== 0 || (tool !== "range" && tool !== "cross")) return false;
    const { x, y, inside } = spot(c, e), touch = e.pointerType === "touch";
    const at = { x: e.clientX, y: e.clientY, moved: false };
    if (!inside) {
      if (tool === "cross") drag.current = { ...at, kind: "tap" };
      return false;
    }
    if (tool === "range") {
      const p = pointAt(c, x, y, touch);
      if (!p) return false;
      drag.current = { ...at, kind: "draw", a: start ?? p, second: start !== null };
      if (!start) setDrawings(c, d, drawings, { kind: "range", a: p }, null);
      c.drawings.setPreview(indexed(p));
    } else {
      const on = selected && hit(c, x, y, touch ? REACH.touch : REACH.mouse);
      if (!on || on.item !== selected || !onEdge(on.grip)) {
        drag.current = { ...at, kind: "tap" };
        return false;
      }
      drag.current = { ...at, kind: "edge", ...on, next: on.item };
    }
    hold(c, true);
    e.currentTarget.setPointerCapture(e.pointerId);
    return true;
  }
  function move(e: PointerEvent<HTMLElement>) {
    const c = chart.current, now = drag.current;
    if (!c || !e.isPrimary) return;
    const { x, y, inside } = spot(c, e), touch = e.pointerType === "touch";
    if (now && !now.moved && Math.hypot(e.clientX - now.x, e.clientY - now.y) > SLOP) now.moved = true;
    if (tool === "range") {
      const p = now || inside ? pointAt(c, x, y, touch) : null;
      c.drawings.setPreview(p && indexed(p));
    } else if (now?.kind === "edge") {
      const p = now.moved ? pointAt(c, x, y, touch) : null;
      if (!p) return;
      now.next = fromBox(dragRange(now.box, now.grip, indexed(p)), now.item.id, now.item.plain);
      setDrawings(c, d, drawings.map((v) => (v.id === now.item.id ? now.next : v)), null, now.next);
    } else if (!now && !touch) {
      const on = selected && inside ? hit(c, x, y, REACH.mouse) : null;
      cursor(c, on && on.item === selected ? on.grip : null);
    }
  }
  /** Trả về true khi lần nhả này thuộc về công cụ khung. */
  function up(e: PointerEvent<HTMLElement>): boolean {
    const c = chart.current, now = drag.current;
    drag.current = null;
    if (!c || !now) return false;
    const { x, y, inside } = spot(c, e), touch = e.pointerType === "touch";
    if (now.kind === "tap") {
      if (tool !== "cross" || now.moved || (inside && c.labels.nearest(x, y, touch ? labelReach : 0) !== null)) return false;
      setPicked(!inside ? null : hit(c, x, y, touch ? REACH.touch : REACH.mouse)?.item.id ?? null);
      return false;
    }
    hold(c, false);
    if (now.kind === "void") return true;
    if (now.kind === "edge") {
      if (now.moved && now.next !== now.item && selected) {
        onDrawings(drawings.map((v) => (v.id === now.item.id ? now.next : v)));
      }
      return true;
    }
    if (tool !== "range") return true;       // bấm Esc giữa lúc kéo
    const p = pointAt(c, x, y, touch);
    if (now.second || now.moved) {
      if (p && finish(now.a, p)) return true;
      if (!now.second) setDrawings(c, d, drawings, null, null);
    } else onBegin(now.a);
    return true;
  }
  /** Bỏ thao tác đang kéo, vẽ lại đúng những gì đã lưu. */
  function cancel(keep: Drawing | null) {
    const c = chart.current, now = drag.current;
    drag.current = null;
    if (!c || !now || now.kind === "tap") return;
    hold(c, false);
    setDrawings(c, d, drawings, tool === "range" && start ? { kind: "range", a: start } : null, keep);
  }
  function clear() {
    const c = chart.current, now = drag.current;
    cancel(null);
    if (c && now && now.kind !== "tap") {
      hold(c, true);
      drag.current = { x: now.x, y: now.y, moved: true, kind: "void" };
    }
    setPicked(null);
  }
  function leave() {
    const c = chart.current;
    if (!c || drag.current) return;
    if (tool === "range") c.drawings.setPreview(null);
    cursor(c, null);
  }
  /** Bàn phím: Enter tại một nến thì chọn khung chứa nến đó. */
  function pickAt(i: number): boolean {
    const item = drawings.findLast((x) => { const b = boxOf(x); return b !== null && b.from <= i && i <= b.to; });
    if (item) setPicked(item.id);
    return item !== undefined;
  }

  // Hai nút là HTML, đi theo góc trên bên phải của khung đang chọn ở mỗi lần biểu đồ vẽ
  useEffect(() => {
    const c = chart.current;
    if (!c || !selected) return;
    c.labels.onTools(() => ({ w: toolsRef.current?.offsetWidth ?? 0, h: toolsRef.current?.offsetHeight ?? 0 }));
    c.drawings.onFollow((r: Rect | null, size) => {
      const el = toolsRef.current;
      if (!el) return;
      const w = el.offsetWidth, h = el.offsetHeight, seen = r !== null && r.r > 0 && r.l < size.width && r.b > 0 && r.t < size.height;
      el.style.visibility = seen ? "visible" : "hidden";
      if (!seen) return;
      const at = removeSpot(r, size, w, h, top);
      el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    });
    return () => {
      c.drawings.onFollow(null);
      c.labels.onTools(null);
    };
  }, [chart, toolsRef, top, selected]);
  useEffect(() => {
    if (!selected && chart.current) cursor(chart.current, null);
  }, [chart, selected]);

  return { selected, finish, remove, toggleLabel, pickAt, clear, down, move, up, cancel: () => cancel(selected), leave, boxes: drawings.flatMap((x) => boxOf(x) ?? []) };
}
