"use client";

// Thẻ biểu đồ của trang Phương pháp Wyckoff (mockup Wyckoff Pro V4): hàng nút lớp vẽ, thanh công cụ vẽ (DrawRail), dòng OHLC, nến và khối
// lượng (chartEngine), ô chú thích sự kiện, dòng chú thích của đường minh họa. Biểu đồ dựng một lần; đổi mã, lớp, kịch bản chỉ cập nhật.
import type { Logical, MouseEventParams, Time } from "lightweight-charts";
import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { cx } from "@/components/ui/Card";
import type { Box } from "@/lib/chartLabels";
import { noteIndex } from "@/lib/chartNotes";
import { newDrawingId, textSpot, type Drawing, type DrawPoint } from "@/lib/drawings";
import { useSavedIndicators } from "@/lib/chartIndicators";
import { fmtDate, fmtInt, fmtPctInt, fmtPrice, fmtVolume } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { Analysis, LtsrPattern, ProScenario } from "@/lib/types";
import { type Lane, readLanes, saveLanes } from "@/lib/proLayout";
import { useTheme } from "@/lib/useTheme";
import { barIndexOf, type DataStatus, type LayerKey, type Live, patternMarks, type PatternMark, type ProLayers, VOLUME_MARK_COLOR } from "@/lib/wyckoffPro";
import {
  applyData, applyIndicators, applyLayers, applyVolume, createProChart, exitText, forecastBars, homeBars, laneShareOf, resetPriceScale, resizeChart, resizeLane, RIGHT_GAP, setBands, setDrawings, setFocus, setForecast, setLaneCursor, setNotes, setNow, setPattern, spanOf,
  watchCanvas, type ProChartHandle,
} from "./chartEngine";
import { ChartNotes, type PaintNotes } from "./ChartNotes";
import { ChartTexts, TextTools, type PlaceTexts } from "./ChartTexts";
import { RIBBON_BOTTOM } from "./chartLayers";
import { createCursorStore, type CursorStore } from "./chartStore";
import { IndicatorDialog } from "./IndicatorDialog";
import { IndicatorKey } from "./IndicatorKey";
import { useIndicators } from "./useIndicators";
import { DrawRail, toolLabel, type Tool } from "./DrawRail";
import { NotesMenu } from "./NotesPanel";
import { ProIcon, type ProIconName } from "./ProIcon";
import { useRangeTool } from "./useRangeTool";
import { useTexts } from "./useTexts";
import css from "./Pro.module.css";
import type { ChartNotes as Notes } from "./useChartNotes";

const LAYERS: { id: LayerKey; label: string; icon: ProIconName; hint: string }[] = [
  { id: "range", label: "Vùng giá", icon: "box", hint: "Vùng giao dịch: kháng cự và hỗ trợ. Giá đã thoát thì khung dừng ở phiên thoát" },
  { id: "events", label: "Sự kiện", icon: "flag", hint: "Nhãn SC, AR, ST, Spring, SOW… trên nến" },
  { id: "volume", label: "Khối lượng", icon: "chart", hint: "Cột khối lượng, đường trung bình 20 nến và ký hiệu ở nến có khối lượng đáng chú ý" },
  { id: "pattern", label: "Mẫu hình", icon: "scan", hint: "Mẫu hình LTSR: mốc T, SO, R, ST, C, F và các mức giá" },
  { id: "phase", label: "Pha", icon: "layers", hint: "Dải pha A–E ở đỉnh biểu đồ" },
];
const MIN_BARS = 10;
const ZOOM_STEP = 1.25;
const SHADE = { max: 48, start: 10 };      // độ đậm vùng giá, %
const TIP_GAP = 8;
const TOUCH_REACH = 22;                   // px: chạm cách nhãn sự kiện chừng này vẫn mở được chú thích
const EDGE_PAD = 24;                      // px: cuộn tới một nến ngoài khung nhìn thì nến đó cách mép chừng này
const PRESS_SLOP = 6;                     // px: nhấn rồi rê quá chừng này là kéo biểu đồ, không phải đặt điểm
const LIVE_NOTE = "Nến viền là nến đang hình thành, chưa dùng để phân tích.";

/** Nến dưới con trỏ */
type Hover = { index: number } | "forecast" | null;
const createHover = () => createCursorStore<Hover>(null, (a, b) => a === b || (typeof a === "object" && typeof b === "object" && a?.index === b?.index));

/** Nhãn sự kiện (`id` là vị trí trong `chart_events`) hoặc ký hiệu khối lượng (`id` là vị trí nến) */
interface Mark { on: "event" | "volume"; id: number }
/** Nhãn đang trỏ: `at` là chỗ của nhãn, `box` là cỡ khung để đặt ô chú thích */
type Tip = Mark & { at: Box; box: { w: number; h: number } } | null;
const createTip = () => createCursorStore<Tip>(null, (a, b) => a === b || (a !== null && b !== null && a.on === b.on && a.id === b.id && a.at.l === b.at.l && a.at.t === b.at.t));

function EventTip({ d, marks, volumeOn, store }: { d: Analysis; marks: PatternMark[]; volumeOn: boolean; store: CursorStore<Tip> }) {
  const tip = useSyncExternalStore(store.subscribe, store.get, () => null);
  const ref = useRef<HTMLDivElement>(null);
  const onVolume = tip?.on === "volume";
  const m = tip && !onVolume && marks.find((x) => x.id === tip.id) || null;
  const e = tip && !onVolume ? d.chart_events[tip.id] : null;
  const i = onVolume ? tip.id : (m ?? e)?.i ?? -1;
  const bar = d.bars[i];
  const mark = volumeOn ? d.volume_marks?.marks.find((x) => x.i === i) : undefined;
  const volume = mark && d.volume_marks?.kinds[mark.kind];
  // Đặt theo cỡ thật của ô: trên nhãn, không đủ chỗ thì dưới, rồi bên cạnh; luôn nằm trọn trong khung biểu đồ
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip) return;
    const { at, box } = tip;
    const w = el.offsetWidth, h = el.offsetHeight;
    const clamp = (v: number, max: number) => Math.max(4, Math.min(v, max - 4));
    let left = clamp((at.l + at.r - w) / 2, box.w - w), top = at.t - h - TIP_GAP;
    if (top < 4) top = at.b + TIP_GAP;
    if (top + h > box.h - 4) {
      top = clamp((at.t + at.b - h) / 2, box.h - h);
      left = clamp(at.r + TIP_GAP + w <= box.w - 4 ? at.r + TIP_GAP : at.l - TIP_GAP - w, box.w - w);
    }
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  });
  if (tip && onVolume) {
    if (!bar || !mark || !volume) return null;
    return (
      <div ref={ref} role="status" className={css.tip} data-wide={tip.box.w > 520 && tip.box.h < 260 || undefined}>
        <b className="text-fg"><span aria-hidden="true" className={css.tipDot} style={{ background: `var(--color-${VOLUME_MARK_COLOR[mark.kind]})` }} />{volume.name}</b>
        <p>{volume.text}</p>
        <small className="tabular-nums">{fmtDate(bar.t)} · KL {fmtVolume(bar.v)}, {mark.facts}</small>
        <small>{d.volume_marks?.note}</small>
      </div>
    );
  }
  // Nến vừa có sự kiện vừa có ký hiệu khối lượng: bàn phím chỉ mở được một ô nên ghi kèm tên ký hiệu
  const also = volume && <small>Khối lượng: {volume.name}</small>;
  if (tip && m && bar) {
    return (
      <div ref={ref} role="status" className={css.tip} data-wide={tip.box.w > 520 && tip.box.h < 260 || undefined}>
        <b className="text-fg">{m.mark} · LTSR · {m.event.label}</b>
        <small>{fmtDate(bar.t)} · {fmtPrice(bar.c)} · KL {fmtVolume(bar.v)}{m.event.detected !== m.event.date ? ` · nhận biết ${fmtDate(m.event.detected)}` : ""}</small>
        <p>{m.event.reason}</p>
        {also}
      </div>
    );
  }
  if (!tip || !e || !bar) return null;
  const kind = d.pro.kinds[e.kind];
  return (
    <div ref={ref} role="status" className={css.tip} data-wide={tip.box.w > 520 && tip.box.h < 260 || undefined}>
      <b className="text-fg">{e.kind.replace(" nội bộ", "")} · {kind?.name ?? e.kind}</b>
      <small>{fmtDate(bar.t)} · {fmtPrice(e.price)} · KL {fmtVolume(bar.v)}{e.status === "confirmed" ? "" : " · chờ xác nhận"}</small>
      {kind?.text && <p>{kind.text}</p>}
      {also}
    </div>
  );
}

function Ohlc({ d, live, store, focus }: { d: Analysis; live: Live | null; store: CursorStore<Hover>; focus: number }) {
  const hover = useSyncExternalStore(store.subscribe, store.get, () => null);
  if (hover === "forecast") return <div className={css.ohlc}><span className={css.gold}>Dự đoán minh họa · Không có dữ liệu giao dịch</span></div>;
  const n = d.bars.length;
  const i = hover ? hover.index : focus >= 0 ? focus : live ? live.index : n - 1;
  const onLive = live !== null && i === live.index;
  const b = onLive ? live.bar : d.bars[Math.min(i, n - 1)];
  return (
    <div className={css.ohlc}>
      <b><span className={css.hideSm}>{d.symbol} · </span>{fmtDate(b.t)}{onLive && <span className="ml-1.5 text-xs font-medium text-muted">đang khớp</span>}</b>
      {([["O", b.o], ["H", b.h], ["L", b.l], ["C", b.c]] as const).map(([k, v]) => <span key={k}>{k} <b>{fmtPrice(v)}</b></span>)}
      <span className={css.volume}>KL <b>{fmtVolume(b.v)}</b></span>
    </div>
  );
}

/** `seq` đổi mỗi lần chọn, kể cả chọn lại cùng phiên */
export interface FocusTarget { date: string; seq: string }
/** Đường minh họa vừa bật từ thẻ kịch bản hoặc hộp AI: đưa vùng Dự đoán vào khung nhìn. `n` đổi mỗi lần bật */
export interface Reveal { n: number; text: string }
/** Hai cột hai bên biểu đồ */
export interface Columns { list: boolean; analysis: boolean; toggle: (which: "list" | "analysis") => void; openList: () => void }

export function ProChart({ data: d, live, realtime, status, refresh, scenarios, drawings, onDrawings, notes, focus, reveal, columns, compact, expanded, onExpanded, casesOpen, onForecast, pattern, patternOn, onPattern }: {
  data: Analysis;
  live: Live | null;
  realtime: { enabled: boolean; on: boolean; toggle: () => void };
  status: DataStatus;
  refresh: { busy: boolean; run: () => void };
  /** Kịch bản đang bật */
  scenarios: ProScenario[];
  /** Nét vẽ đã lưu của mã và khung này */
  drawings: Drawing[];
  onDrawings: (next: Drawing[]) => void;
  /** Ghi chú của người dùng về mã này (#113) */
  notes: Notes;
  focus: FocusTarget | null;
  reveal: Reveal | null;
  columns: Columns;
  /** Màn điện thoại: thanh vẽ thu gọn sẵn */
  compact: boolean;
  expanded: boolean;
  onExpanded: (on: boolean) => void;
  /** Vẽ hoặc ẩn đường của cả hai kịch bản */
  /** Hai thẻ kịch bản dưới biểu đồ đang hiện */
  casesOpen: boolean;
  onForecast: (on: boolean) => void;
  /** Mẫu hình LTSR đang chọn ở tab Mẫu hình; null khi chưa có mốc nào để vẽ */
  pattern: LtsrPattern | null;
  patternOn: boolean;
  onPattern: (on: boolean) => void;
}) {
  const id = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const railBtnRef = useRef<HTMLButtonElement>(null);
  const focusBtnRef = useRef<HTMLButtonElement>(null);
  const notesBtnRef = useRef<HTMLButtonElement>(null);
  const paintRef = useRef<PaintNotes>(null);
  const placeTextsRef = useRef<PlaceTexts>(null);
  const textToolsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ProChartHandle | null>(null);
  const shownRef = useRef("");              // mã-khung đang vẽ
  const homeRef = useRef(true);             // đang ở khung nhìn ban đầu (chưa zoom, kéo)
  const gestureRef = useRef(false);
  const cursorRef = useRef<number | null>(null);   // con trỏ điều khiển bằng bàn phím
  const pressRef = useRef<{ x: number; y: number } | null>(null);   // chỗ vừa nhấn xuống khi đang vẽ
  const touchRef = useRef(false);           // lần nhấn gần nhất là chạm ngón tay
  const pinnedRef = useRef(false);          // ô chú thích sự kiện mở bằng bấm, giữ tới lần bấm sau
  const [store] = useState(createHover);
  const [tips] = useState(createTip);
  const [railPick, setRail] = useState<boolean | null>(null);     // null: chưa chọn, theo cỡ màn hình
  const rail = railPick ?? !compact;
  const [tool, setTool] = useState<Tool>("cross");
  const [begun, setBegun] = useState<{ page: string; at: DrawPoint } | null>(null);
  const [zones, setZones] = useState(true);
  const [shade, setShade] = useState(SHADE.start);
  const [shadeOpen, setShadeOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);      // lựa chọn hiện ghi chú
  const [picking, setPicking] = useState(false);          // hộp Chỉ báo
  const [indicators, setIndicators] = useSavedIndicators();
  const [atHome, setAtHome] = useState(true);
  const [own, setLayers] = useState<Omit<ProLayers, "pattern">>({ range: true, events: true, volume: true, phase: true });
  const patternDrawn = patternOn && pattern !== null;
  const layers = useMemo<ProLayers>(() => ({ ...own, pattern: patternDrawn }), [own, patternDrawn]);
  // Điện thoại: mỗi lúc một làn RSI hoặc MACD (làn thêm sau), không thì vùng nến quá thấp
  const drawnIndicators = useMemo(() => {
    if (!compact) return indicators;
    const lane = indicators.findLast((x) => x.kind === "rsi" || x.kind === "macd");
    return indicators.filter((x) => (x.kind !== "rsi" && x.kind !== "macd") || x === lane);
  }, [indicators, compact]);
  const indicatorData = useIndicators(d, drawnIndicators);
  const lanes = (["rsi", "macd"] as const).filter((k) => drawnIndicators.some((x) => x.kind === k));
  const marks = useMemo(() => patternMarks(d, patternDrawn ? pattern : null), [d, pattern, patternDrawn]);
  const theme = useTheme();
  const n = d.bars.length;
  const lastIndex = live ? live.index : n - 1;
  const drawn = scenarios.length > 0;
  const focusIndex = focus ? barIndexOf(d.bars, focus.date) : -1;
  const page = `${d.symbol}-${d.timeframe}`;
  const start = begun?.page === page ? begun.at : null;     // điểm đầu của nét đang vẽ; đổi mã thì bỏ
  // Kịch bản mà vùng xác nhận, bác bỏ nói tới: kịch bản ưu tiên nếu đang vẽ, không thì kịch bản đang vẽ
  const main = scenarios.find((s) => s.id === d.pro.lead.id) ?? scenarios[0] ?? null;

  // Hàm gọi từ sự kiện của biểu đồ đọc dữ liệu mới nhất qua ref
  const latest = useRef({ d, live, lastIndex, scenarios, tool, start, phase: layers.phase });
  useEffect(() => { latest.current = { d, live, lastIndex, scenarios, tool, start, phase: layers.phase }; });

  const toolsRef = useRef<HTMLDivElement>(null);
  const quietRef = useRef(0);          // ms: lần chạm vừa đặt góc cuối của khung không mở chú thích sự kiện
  const { selected, clear: clearRange, remove: dropRange, toggleLabel, finish: finishRange, pickAt: pickRange, boxes: ranges, down: rangeDown, move: rangeMove, up: rangeUp, cancel: rangeCancel, leave: rangeLeave } = useRangeTool({
    chart: chartRef, toolsRef, data: d, tool, start, drawings, onDrawings, top: layers.phase ? RIBBON_BOTTOM : 0, labelReach: TOUCH_REACH,
    onBegin: (at) => setBegun({ page, at }), onDone: () => { setTool("cross"); setBegun(null); quietRef.current = performance.now() + 700; },
  });
  const texts = useTexts({ page, drawings, onDrawings, onPick: clearRange });
  const textOn = texts.selected !== null, clearText = texts.clear;
  const toChart = () => boxRef.current?.focus({ preventScroll: true });
  function removeRange() {
    dropRange();
    boxRef.current?.focus({ preventScroll: true });
  }

  // Màn hình rộng: cạnh khung; màn hình hẹp: dòng dưới biểu đồ, vì cạnh khung không đủ chỗ
  const rangeButtons = selected && (
    <>
      <button type="button" aria-pressed={!selected.plain} aria-label="Nhãn số liệu của khung" title={selected.plain ? "Hiện nhãn số liệu" : "Ẩn nhãn số liệu"} onClick={toggleLabel}><ProIcon name="label" size={16} /></button>
      <button type="button" aria-label="Xóa khung Trading Range" title="Xóa khung" onClick={removeRange}><ProIcon name="trash" size={16} /></button>
    </>
  );

  function toggleLayer(k: LayerKey) {
    if (k === "pattern") onPattern(!patternOn);
    else setLayers((v) => ({ ...v, [k]: !v[k] }));
  }
  function pickTool(next: Tool) {
    setTool(next);
    setBegun(null);
    clearRange();
    texts.clear();
    pinnedRef.current = false;
    tips.set(null);
  }
  /** Đặt một điểm của nét đang vẽ tại nến `i` (nến trực tiếp tính vào phiên đã đóng gần nhất). */
  function place(i: number, price: number) {
    if (tool === "cross") return;
    const at = { t: d.bars[Math.min(Math.max(i, 0), n - 1)].t, price: Math.round(price * 100) / 100 };
    if (at.price <= 0) return;
    if (tool === "note") {
      // Mép trên bên trái của ô viết ở đúng chỗ vừa bấm; bấm bên phải nến cuối thì ghi cho phiên cuối
      const k = Math.min(Math.max(i, 0), n - 1);
      notes.begin(at.t, { [d.timeframe]: { bars: i - k, ratio: at.price / d.bars[k].c } });
      return pickTool("cross");
    }
    if (tool === "text") {
      const spot = textSpot(i, n - 1);
      pickTool("cross");
      return texts.begin(at, spot.dx);
    }
    if (tool === "hline") onDrawings([...drawings, { id: newDrawingId(), kind: tool, a: at }]);
    else if (!start) setBegun({ page, at });
    else if (tool === "range") finishRange(start, at);
    else if (start.t !== at.t || start.price !== at.price) {
      onDrawings([...drawings, { id: newDrawingId(), kind: tool, a: start, b: at }]);
      setBegun(null);
    }
  }
  function undo() {
    if (start) setBegun(null);
    else onDrawings(drawings.slice(0, -1));
  }
  /** Nến `i` nằm ngoài khung nhìn (hoặc cách mép chưa tới `pad` nến) thì đưa vào giữa. */
  function bringIn(i: number, pad: number) {
    const time = chartRef.current?.chart.timeScale(), r = time?.getVisibleLogicalRange();
    if (!time || !r || i < 0 || (i >= r.from + pad && i <= r.to - pad)) return;
    const half = Math.min((r.to - r.from) / 2, 90);
    homeRef.current = false;
    setAtHome(false);
    time.setVisibleLogicalRange({ from: Math.max(i - half, -0.5), to: i + half });
  }
  /** Mở ô chú thích của nhãn sự kiện hoặc ký hiệu khối lượng; null hoặc nhãn không nằm trên khung nhìn thì đóng. */
  function showTip(mark: Mark | null) {
    const c = chartRef.current;
    const hit = c && mark ? (mark.on === "volume" ? c.volumeMarks?.hits : c.labels.hits)?.find((h) => h.id === mark.id) : undefined;
    if (!c || !mark || !hit) return tips.set(null);
    const price = c.chart.panes()[0].getHeight();
    const down = mark.on === "volume" ? price + 1 : 0;      // pane khối lượng nằm ngay dưới vùng giá, cách một vạch 1px
    tips.set({ ...mark, at: { l: hit.l, r: hit.r, t: hit.t + down, b: hit.b + down }, box: { w: c.box.clientWidth, h: down ? c.box.clientHeight : price } });
  }
  function onChartClick(p: MouseEventParams<Time>) {
    const c = chartRef.current;
    if (!c || !p.point || tool !== "cross" || performance.now() < quietRef.current) return;
    let mark = markOf(p);
    if (!mark && touchRef.current) {
      const onVolume = p.paneIndex === 1 && c.volume !== null;
      const id = onVolume ? c.volumeMarks?.nearest(p.point.x, p.point.y, TOUCH_REACH - 7) : p.paneIndex === 0 ? c.labels.nearest(p.point.x, p.point.y, TOUCH_REACH) : null;
      if (typeof id === "number") mark = { on: onVolume ? "volume" : "event", id };
    }
    pinnedRef.current = mark !== null;
    showTip(mark);
  }
  /** Bấm (không kéo) trên vùng giá khi đang vẽ. Không dùng `subscribeClick`: thư viện gộp hai lần bấm trong 500ms thành bấm đúp. */
  function onDrawEnd(e: ReactPointerEvent<HTMLDivElement>) {
    const from = pressRef.current;
    pressRef.current = null;
    const c = chartRef.current;
    if (!c || tool === "cross" || !from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > PRESS_SLOP) return;
    const box = c.box.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    const price = c.candles.coordinateToPrice(y), i = c.chart.timeScale().coordinateToLogical(x);
    // Ngoài vùng giá, trên dải pha thì bỏ qua; bên phải nến cuối thì `place` đặt vào nến cuối, như nét xem trước
    if (price === null || i === null || x > c.chart.timeScale().width() || y > c.chart.panes()[0].getHeight() || (layers.phase && y < RIBBON_BOTTOM)) return;
    place(Math.round(i), price);
  }

  /** Đặt khung nhìn: `bars` nến gần nhất, cộng vùng Dự đoán khi đang vẽ kịch bản. */
  function show(c: ProChartHandle, bars: number) {
    const cur = latest.current;
    const extra = cur.scenarios.length ? forecastBars(c, bars) : 0;
    setForecast(c, cur.d, cur.scenarios, extra, cur.live);
    gestureRef.current = false;
    c.chart.timeScale().setVisibleLogicalRange(spanOf(cur.lastIndex, bars, cur.scenarios.length ? extra + 0.9 : RIGHT_GAP));
  }
  /** Nút vừa bấm được thay bằng nút khác ở cùng chỗ: chuyển focus sang nút đó cho người dùng bàn phím. */
  function showForecast(on: boolean) {
    onForecast(on);
    requestAnimationFrame(() => legendRef.current?.querySelector("button")?.focus({ preventScroll: true }));
  }
  function goHome() {
    const c = chartRef.current;
    if (!c) return;
    homeRef.current = true;
    setAtHome(true);
    resetPriceScale(c);
    show(c, homeBars(c, latest.current.d));
  }
  const legendRef = useRef<HTMLDivElement>(null);
  const showRef = useRef(show);
  const clickRef = useRef(onChartClick);
  const tipRef = useRef(showTip);
  useEffect(() => { showRef.current = show; clickRef.current = onChartClick; tipRef.current = showTip; });

  // Dựng biểu đồ đúng một lần, gỡ khi rời trang; mọi thay đổi khác đi qua các effect cập nhật bên dưới
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const c = createProChart(box);
    c.laneShare = readLanes();
    chartRef.current = c;
    const time = c.chart.timeScale();
    time.subscribeVisibleLogicalRangeChange(() => {
      pinnedRef.current = false;
      tips.set(null);
      if (!gestureRef.current || !homeRef.current) return;
      homeRef.current = false;
      setAtHome(false);
    });
    c.chart.subscribeCrosshairMove((param) => {
      if (param.sourceEvent) cursorRef.current = null;       // chuột, chạm giành lại con trỏ từ bàn phím
      else if (cursorRef.current !== null) return;
      const cur = latest.current;
      if (!pinnedRef.current) tipRef.current(cur.tool === "cross" && performance.now() >= quietRef.current ? markOf(param) : null);
      if (!param.point || param.logical === undefined) {
        if (cur.tool !== "range") c.drawings.setPreview(null);
        return store.set(null);
      }
      const i = Math.round(param.logical);
      if (cur.start && cur.tool !== "range") {       // khung Trading Range bám nến, tự đặt ở useRangeTool
        const price = param.paneIndex === 0 ? c.candles.coordinateToPrice(param.point.y) : null;
        c.drawings.setPreview(price === null ? null : { i: Math.min(Math.max(i, 0), cur.d.bars.length - 1), price });
      }
      store.set(i < 0 ? null : i <= cur.lastIndex ? { index: i } : cur.scenarios.length ? "forecast" : null);
    });
    c.chart.subscribeClick((param) => clickRef.current(param));
    const ro = new ResizeObserver(() => {
      if (!resizeChart(c)) return;
      if (homeRef.current && latest.current.d.bars.length) showRef.current(c, homeBars(c, latest.current.d));
    });
    ro.observe(box);
    const unwatch = watchCanvas(c);
    const mark = () => { gestureRef.current = true; };
    // Bấm xuống mà không kéo thì không tính là đổi khung nhìn
    const release = () => { window.setTimeout(() => { gestureRef.current = false; }, 400); };
    for (const g of ["wheel", "pointerdown", "touchstart"] as const) box.addEventListener(g, mark, { capture: true, passive: true });
    window.addEventListener("pointerup", release);
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) c.chart.applyOptions({});      // vẽ lại khi font đã về
    });
    return () => {
      alive = false;
      for (const g of ["wheel", "pointerdown", "touchstart"] as const) box.removeEventListener(g, mark, { capture: true });
      window.removeEventListener("pointerup", release);
      ro.disconnect();
      unwatch();
      chartRef.current = null;
      c.chart.remove();
    };
  }, [store, tips]);

  // Dữ liệu và màu. Đổi mã, khung thì về khung nhìn ban đầu; cùng mã (phân tích lại, đổi giao diện) thì giữ nguyên
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    const key = `${d.symbol}-${d.timeframe}`;
    const fresh = shownRef.current !== key;
    const kept = fresh ? null : c.chart.timeScale().getVisibleLogicalRange();
    applyData(c, d);
    if (fresh) {
      shownRef.current = key;
      homeRef.current = true;
      setAtHome(true);
      cursorRef.current = null;
      pinnedRef.current = false;
      store.set(null);
      tips.set(null);
      resetPriceScale(c);
    }
    if (homeRef.current) showRef.current(c, homeBars(c, d));
    else if (kept) c.chart.timeScale().setVisibleLogicalRange(kept);
    // Bề rộng trục giá của mã mới có thể khác: đặt lại sau lần vẽ đầu
    const settle = requestAnimationFrame(() => { if (homeRef.current) showRef.current(c, homeBars(c, d)); });
    return () => cancelAnimationFrame(settle);
  }, [d, theme, store, tips]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) applyVolume(c, d, layers.volume);
  }, [d, theme, layers.volume]);

  // Đường trên giá, làn RSI, MACD; tên làn hiện số của nến dưới con trỏ
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    applyIndicators(c, d, drawnIndicators, indicatorData.series);
    const sync = () => { const at = store.get(); setLaneCursor(c, d, typeof at === "object" && at ? at.index : null); };
    sync();
    return store.subscribe(sync);
  }, [d, theme, drawnIndicators, indicatorData.series, compact, store]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) applyLayers(c, d, layers, shade / 100);
  }, [d, theme, layers, shade]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) setPattern(c, d, patternDrawn ? pattern : null);
  }, [d, theme, pattern, patternDrawn]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) setBands(c, zones ? main : null, d.pro.scenarios.find((s) => s.id !== main?.id) ?? null);
  }, [d, theme, zones, main]);

  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    c.labels.interactive = tool === "cross";
    setDrawings(c, d, drawings, tool !== "cross" && tool !== "note" && start ? { kind: tool, a: start } : null, selected);
  }, [d, theme, drawings, tool, start, selected]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) setNotes(c, (ctx, color) => { paintRef.current?.(c, ctx, color); placeTextsRef.current?.(c); });
  }, [theme]);
  // Mở ô viết cho một phiên đang nằm ngoài khung nhìn: đưa nến đó vào
  const draftKey = notes.draft?.key;
  useEffect(() => {
    if (notes.draft) bringIn(noteIndex(d.bars, notes.draft.day, d.timeframe), 0);
  }, [draftKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bật, tắt kịch bản: chừa chỗ vùng Dự đoán bên phải nến cuối, giữ số nến đang xem
  const drawnRef = useRef(drawn);
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    const toggled = drawnRef.current !== drawn;
    drawnRef.current = drawn;
    const r = c.chart.timeScale().getVisibleLogicalRange();
    const bars = homeRef.current || !r ? homeBars(c, d) : Math.max(MIN_BARS, Math.min(r.to, lastIndex + 1) - r.from);
    if (toggled) showRef.current(c, bars);
    else setForecast(c, d, scenarios, forecastBars(c, bars), live);
  }, [scenarios, drawn, d, theme, layers.volume, live?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nến trực tiếp vẽ đè lên dữ liệu đã đóng, không có nhãn sự kiện hay pha; tắt thì trả lại dữ liệu gốc
  const lb = live?.bar;
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    c.volumeMarks?.hide(live?.index ?? null);
    if (!live || !lb) {
      if (c.applied) {
        c.candles.setData(c.base.candles);
        c.volume?.setData(c.base.volume);
        c.applied = false;
        setNow(c, d, null);
      }
      return;
    }
    const time = live.time as Time;
    c.candles.update({ time, open: lb.o, high: lb.h, low: lb.l, close: lb.c, color: c.hollow, borderColor: c.liveColor, wickColor: c.liveColor });
    c.volume?.update({ time, value: lb.v, color: c.liveColor });
    c.applied = true;
    setNow(c, d, live);
  }, [live?.time, lb?.o, lb?.h, lb?.l, lb?.c, lb?.v, d, layers.volume, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phiên chọn từ Bản đồ sự kiện hoặc Kiểm chứng lịch sử: tô sáng, đưa vào khung nhìn
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    setFocus(c, focusIndex >= 0 ? focusIndex : null);
  }, [focusIndex, theme, layers.phase, d]);
  useEffect(() => {
    if (!focus || focusIndex < 0) return;
    bringIn(focusIndex, 3);
    const box = boxRef.current?.getBoundingClientRect();
    if (box && (box.bottom < 120 || box.top > window.innerHeight - 160)) boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đường vừa bật từ chỗ khác: vùng Dự đoán đang nằm ngoài khung nhìn thì kéo về, giữ số nến đang xem
  useEffect(() => {
    const c = chartRef.current;
    if (!c || !reveal) return;
    const r = c.chart.timeScale().getVisibleLogicalRange();
    if (!r) return;
    const bars = homeRef.current ? homeBars(c, d) : Math.max(MIN_BARS, Math.min(r.to - r.from, r.to > lastIndex ? lastIndex + 1 - r.from : Infinity));
    if (r.to < lastIndex + forecastBars(c, bars) * 0.8) showRef.current(c, bars);
  }, [reveal?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Đóng ô Độ đậm vùng giá; focus đang ở trong ô thì trả về nút giọt nước. */
  const closeShade = useCallback(() => {
    if (popRef.current?.contains(document.activeElement)) document.getElementById(`${id}-rail`)?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    setShadeOpen(false);
  }, [id]);
  const noteCount = notes.status === "ready" ? `${fmtInt(notes.list.length)} ghi chú` : notes.status === "error" ? "chưa tải được" : "đang tải";
  const closeNotes = useCallback(() => { setNotesOpen(false); notesBtnRef.current?.focus(); }, []);
  // F: bật, tắt chế độ tập trung. Esc: đóng ô độ đậm, bỏ công cụ vẽ, rồi mới thoát tập trung
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        pinnedRef.current = false;
        tips.set(null);
        if (shadeOpen) closeShade();
        else if (notesOpen) closeNotes();
        else if (tool !== "cross") { setTool("cross"); setBegun(null); }
        else if (textOn) {
          boxRef.current?.focus({ preventScroll: true });
          clearText();
        } else if (selected) {
          if (document.activeElement?.closest("[data-range-tools]")) boxRef.current?.focus({ preventScroll: true });   // nút đang focus sắp mất
          clearRange();
        }
        else if (expanded) onExpanded(false);
      } else if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as Element).closest?.("input, textarea, select, [contenteditable]")) {
        onExpanded(!expanded);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded, onExpanded, shadeOpen, closeShade, notesOpen, closeNotes, tool, tips, selected, clearRange, textOn, clearText]);
  // Tập trung: phần trang nằm dưới lớp phủ không cuộn, không nhận focus (`inert`); hộp thoại mở từ thẻ kịch bản thì vẫn dùng được
  useEffect(() => {
    if (!expanded) return;
    const main = boxRef.current?.closest("main");
    const covered: HTMLElement[] = [];
    for (let el: HTMLElement | null = main ?? null; el && el !== document.body; el = el.parentElement) {
      for (const other of el.parentElement?.children ?? []) {
        if (other !== el && other instanceof HTMLElement && !other.inert && other.tagName !== "DIALOG") { other.inert = true; covered.push(other); }
      }
    }
    if (!main?.contains(document.activeElement)) focusBtnRef.current?.focus({ preventScroll: true });
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
      for (const el of covered) el.inert = false;
    };
  }, [expanded]);

  function custom(from: number, to: number) {
    homeRef.current = false;
    setAtHome(false);
    chartRef.current?.chart.timeScale().setVisibleLogicalRange({ from, to });
  }

  function moveCursor(i: number) {
    const c = chartRef.current;
    if (!c) return;
    const onLive = live !== null && i === live.index;
    cursorRef.current = i;
    store.set({ index: i });
    c.chart.setCrosshairPosition(onLive ? live.bar.c : d.bars[i].c, (onLive ? live.time : d.bars[i].t) as Time, c.candles);
    const time = c.chart.timeScale();
    const r = time.getVisibleLogicalRange();
    const event = tool !== "cross" || onLive ? -1 : marks.find((m) => m.i === i)?.id ?? (layers.events ? d.chart_events.findIndex((x) => x.i === i && x.status !== "rejected") : -1);
    const mark: Mark | null = event >= 0 ? { on: "event", id: event } : tool === "cross" && !onLive && layers.volume && d.volume_marks?.marks.some((x) => x.i === i) ? { on: "volume", id: i } : null;
    if (r && time.logicalToCoordinate(i as Logical) !== null && (i < r.from || i > r.to)) {
      const pad = Math.max(1, Math.ceil(EDGE_PAD / time.options().barSpacing));        // sự kiện không nằm dính mép biểu đồ
      const shift = i < r.from ? i - r.from - pad : i - r.to + pad;
      custom(r.from + shift, r.to + shift);
      // Nhãn của khung nhìn mới chỉ có chỗ sau lần vẽ tới; đổi khung nhìn cũng đóng ô chú thích đang mở
      requestAnimationFrame(() => { if (cursorRef.current === i && mark) tipRef.current(mark); });
    } else showTip(mark);
    if (start) c.drawings.setPreview({ i: Math.min(i, n - 1), price: d.bars[Math.min(i, n - 1)].c });
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const cur = cursorRef.current ?? lastIndex;
    // Shift + mũi tên: sang sự kiện liền trước, liền sau
    if (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const at = [...d.chart_events.filter((x) => x.status !== "rejected"), ...marks].map((x) => x.i).sort((a, b) => a - b);
      const next = e.key === "ArrowLeft" ? at.findLast((i) => i < cur) : at.find((i) => i > cur);
      if (next !== undefined) moveCursor(next);
      return;
    }
    const moves: Record<string, number> = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: lastIndex, PageUp: cur - 20, PageDown: cur + 20 };
    if (e.key === "+" || e.key === "=" || e.key === "-") {
      const r = chartRef.current?.chart.timeScale().getVisibleLogicalRange();
      if (r) custom(Math.max(r.to - Math.max((r.to - r.from) * (e.key === "-" ? ZOOM_STEP : 1 / ZOOM_STEP), MIN_BARS), -0.5), r.to);
    } else if (e.key in moves) {
      e.preventDefault();
      moveCursor(Math.min(lastIndex, Math.max(0, moves[e.key])));
    } else if (e.key === "Enter" && tool !== "cross") {
      // Vẽ bằng bàn phím: điểm nằm ở giá đóng cửa của nến đang chọn
      e.preventDefault();
      place(cur, d.bars[Math.min(cur, n - 1)].c);
    } else if (e.key === "Enter") {
      if (pickRange(Math.min(cur, n - 1))) e.preventDefault();
    } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
      e.preventDefault();
      removeRange();
    }
  }

  function clearCursor() {
    cursorRef.current = null;
    store.set(null);
    if (!pinnedRef.current) tips.set(null);
    chartRef.current?.chart.clearCrosshairPosition();
  }

  const rng = d.pro.range;
  const label = [
    `Biểu đồ nến ${d.symbol}, ${n} nến khung ${d.timeframe === "1W" ? "tuần" : "ngày"}`, d.pro.phase_title,
    rng ? `hỗ trợ ${fmtPrice(rng.support)}, kháng cự ${fmtPrice(rng.resistance)}` : null,
    d.pro.box_exit ? `${exitText(d.pro.box_exit.direction)} khỏi vùng giao dịch ngày ${fmtDate(d.pro.box_exit.date)}` : null,
    ranges.length ? `${fmtInt(ranges.length)} khung Trading Range bạn vẽ: ${ranges.map((b) => `${fmtPrice(b.low)} đến ${fmtPrice(b.high)}, từ ${fmtDate(d.bars[b.from].t)} tới ${fmtDate(d.bars[b.to].t)}`).join("; ")}` : null,
    "Phím mũi tên trái phải để xem từng nến, giữ Shift để nhảy tới sự kiện, phím cộng trừ để phóng to thu nhỏ, Enter để đặt điểm khi đang vẽ hoặc chọn khung tại nến đó",
  ].filter(Boolean).join(". ");

  return (
    <section aria-labelledby="pro-chart-h" className={`${css.panel} ${css.chart}`}>
      <h2 id="pro-chart-h" className="sr-only">Biểu đồ giá và khối lượng {d.symbol}</h2>
      <div className={css.tools}>
        <button type="button" data-side="list" className={cx(css.toolIcon, css.column)} aria-expanded={columns.list} aria-label={columns.list ? "Ẩn Watchlist" : "Hiện Watchlist"} title={columns.list ? "Ẩn Watchlist" : "Hiện Watchlist"} onClick={() => columns.toggle("list")}>
          <ProIcon name="panelLeft" size={18} />{!columns.list && <span>Watchlist</span>}
        </button>
        <button type="button" data-side="dialog" className={cx(css.toolIcon, css.column)} aria-haspopup="dialog" aria-label="Mở Watchlist" title="Mở Watchlist" onClick={columns.openList}>
          <ProIcon name="panelLeft" size={18} />
        </button>
        <button ref={railBtnRef} type="button" className={cx(css.toolIcon, css.railBtn)} aria-label={rail ? "Ẩn thanh vẽ" : "Mở thanh vẽ"} title={rail ? "Ẩn thanh vẽ" : "Mở thanh vẽ"} aria-expanded={rail} aria-controls={`${id}-rail`} onClick={() => setRail(!rail)}>
          <ProIcon name="draw" size={17} />
        </button>
        <div className={css.name}>
          <span className={css.hideSm}>{d.symbol}</span>
          <nav aria-label="Khung thời gian" className={css.frames}>
            {(["1D", "1W"] as const).map((tf) => (
              <Link key={tf} href={symbolHref(d.symbol, tf)} scroll={false} aria-current={d.timeframe === tf ? "page" : undefined} title={tf === "1D" ? "Khung ngày" : "Khung tuần"}>{tf}</Link>
            ))}
          </nav>
        </div>
        <span aria-hidden="true" className={css.divider} style={{ height: 22 }} />
        {LAYERS.map((l) => (
          <button key={l.id} type="button" className={css.layer} aria-pressed={layers[l.id]} disabled={l.id === "pattern" && !pattern} title={l.id === "pattern" && !pattern ? "Chưa có mẫu hình LTSR đang diễn ra để vẽ. Các lần đã xác nhận xem ở tab Mẫu hình" : l.hint}
            onClick={() => toggleLayer(l.id)}>
            <ProIcon name={l.icon} />{l.label}
          </button>
        ))}
        <button type="button" data-lane className={css.layer} data-on={indicators.length > 0 || undefined} aria-haspopup="dialog" title="EMA, SMA, Bollinger, RSI, MACD"
          onClick={() => { setShadeOpen(false); setNotesOpen(false); setPicking(true); }}>
          <ProIcon name="chart" />Chỉ báo{indicators.length > 0 && <span className="tabular-nums">{fmtInt(indicators.length)}</span>}
        </button>
        <span className={css.push} />
        {realtime.enabled && (
          <button type="button" aria-pressed={realtime.on} aria-label="Giá trực tiếp" title={`${realtime.on ? "Tắt" : "Bật"} giá trực tiếp. ${LIVE_NOTE}`} onClick={realtime.toggle}>
            <ProIcon name="live" />
          </button>
        )}
        <button ref={notesBtnRef} type="button" data-notes className={css.layer} aria-expanded={notesOpen} aria-label={`Hiện ghi chú, ${noteCount}`}
          title={notes.status === "error" ? "Chưa tải được ghi chú" : notes.shown ? "Mở, thu gọn hoặc ẩn các ghi chú trên biểu đồ" : "Ghi chú đang ẩn"} onClick={() => { setShadeOpen(false); setNotesOpen(!notesOpen); }}>
          <ProIcon name="note" /><span aria-hidden="true" className={cx("min-w-2 tabular-nums", notes.status === "error" && "text-neg")}>{notes.status === "ready" ? fmtInt(notes.list.length) : notes.status === "error" ? "!" : ""}</span>
        </button>
        <button ref={focusBtnRef} type="button" className={css.focusBtn} aria-pressed={expanded} aria-label={expanded ? "Thoát chế độ tập trung" : "Tập trung vào biểu đồ"} title={expanded ? "Thoát chế độ tập trung (Esc)" : "Tập trung vào biểu đồ (F)"} onClick={() => onExpanded(!expanded)}>
          <ProIcon name={expanded ? "exit" : "full"} size={16} />{expanded && <span className={css.optional}>Thoát</span>}
        </button>
        <button type="button" data-side="analysis" className={cx(css.toolIcon, css.column)} aria-expanded={columns.analysis} aria-label={columns.analysis ? "Ẩn cột phân tích" : "Hiện cột phân tích"} title={columns.analysis ? "Ẩn cột phân tích" : "Hiện cột phân tích"} onClick={() => columns.toggle("analysis")}>
          {!columns.analysis && <span>Phân tích</span>}<ProIcon name="panelRight" size={18} />
        </button>
      </div>
      <div className={css.workarea}>
        {rail && (
          <DrawRail id={`${id}-rail`} tool={tool} onTool={pickTool} shadeOpen={shadeOpen} onShade={() => { setNotesOpen(false); setShadeOpen(!shadeOpen); }} zones={zones} onZones={() => setZones(!zones)}
            canUndo={start !== null || drawings.length > 0} onUndo={undo} onFold={() => { railBtnRef.current?.focus(); setRail(false); setShadeOpen(false); pickTool("cross"); }} />
        )}
        <div className={css.canvas}>
          <div className={css.readout}>
            <Ohlc d={d} live={live} store={store} focus={focusIndex} />
            <span className={css.status} data-calm={status.tone === "text-pos" || undefined} title={status.title}>
              <span aria-hidden="true" className={cx(css.dot, status.tone)} /><span className={css.statusText}>{status.text}</span>
              <button type="button" onClick={refresh.run} disabled={refresh.busy} aria-label={refresh.busy ? "Đang phân tích lại" : "Phân tích lại"} title="Phân tích lại với dữ liệu mới nhất">
                <ProIcon name="reset" size={14} className={refresh.busy ? "motion-safe:animate-spin" : undefined} />
              </button>
            </span>
          </div>
          <div className={css.chartbox} data-drawing={tool !== "cross" || undefined} data-hold={tool === "range" || selected !== null || undefined}>
            <div ref={boxRef} data-chart-box tabIndex={0} role="img" aria-label={label} onKeyDown={onKey} onBlur={clearCursor}
              onPointerDown={(e) => { touchRef.current = e.pointerType === "touch"; pressRef.current = !rangeDown(e) && e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; }} onPointerMove={rangeMove} onPointerUp={(e) => { if (!rangeUp(e)) onDrawEnd(e); }} onPointerCancel={() => { pressRef.current = null; rangeCancel(); }} onPointerLeave={rangeLeave} />
            {selected && (
              <div ref={toolsRef} role="group" aria-label="Khung Trading Range đang chọn" data-range-tools className={css.rangeTools}>{rangeButtons}</div>
            )}
            {texts.selected && (
              <div ref={textToolsRef} role="group" aria-label="Chữ đang chọn" data-text-tools className={css.rangeTools}><TextTools key={texts.selected.id} texts={texts} onRemoved={toChart} /></div>
            )}
            {lanes.map((k) => <LaneEdge key={k} lane={k} chart={chartRef} />)}
            <IndicatorKey items={drawnIndicators} data={indicatorData} store={store} at={focusIndex >= 0 ? focusIndex : live ? live.index : n - 1} top={layers.phase ? RIBBON_BOTTOM + 2 : 4} />
            <EventTip d={d} marks={marks} volumeOn={layers.volume} store={tips} />
            <ChartTexts data={d} texts={texts} chart={chartRef} toolsRef={textToolsRef} paint={placeTextsRef} idle={tool === "cross"} top={layers.phase ? RIBBON_BOTTOM : 0} />
            <ChartNotes data={d} notes={notes} chart={chartRef} paint={paintRef} />
            {!atHome && (
              <button type="button" className={css.home} aria-label="Về khung nhìn ban đầu" title="Về khung nhìn ban đầu" onClick={goHome}>
                <ProIcon name="reset" size={16} />
              </button>
            )}
          </div>
          {notesOpen && <NotesMenu notes={notes} onClose={closeNotes} />}
          {shadeOpen && (
            <div ref={popRef} role="group" aria-labelledby={`${id}-shade`} className={css.popover}>
              <div className={css.between}>
                <b id={`${id}-shade`}>Độ đậm vùng giá</b>
                <button type="button" aria-label="Đóng" onClick={closeShade}>×</button>
              </div>
              <input type="range" min={0} max={SHADE.max} value={shade} aria-labelledby={`${id}-shade`} aria-valuetext={fmtPctInt(shade)}
                onChange={(e) => { setShade(Number(e.target.value)); setLayers((v) => (v.range ? v : { ...v, range: true })); }} />
              {!d.pro.range && <span className={css.small}>{d.symbol} chưa có vùng giao dịch hiện tại để tô.</span>}
            </div>
          )}
        </div>
      </div>
      <div ref={legendRef} className={css.legend}>
        {tool !== "cross" ? (
          <>
            <span aria-live="polite" className="text-fg">{toolLabel(tool)} · {tool === "note" ? "Bấm vào nến muốn ghi" : tool === "text" ? "Bấm vào chỗ muốn viết" : tool === "hline" ? "Chọn mức giá" : tool === "range" ? (start ? "Chọn góc đối diện" : "Chọn một góc") : start ? "Chọn điểm cuối" : "Chọn điểm đầu"}</span>
            <button type="button" onClick={() => pickTool("cross")} className={css.link}>Xong</button>
          </>
        ) : texts.draft ? (
          <span aria-live="polite" className="text-fg">Enter để xong, Shift+Enter xuống dòng, Esc để bỏ</span>
        ) : texts.selected ? (
          <>
            <span aria-live="polite" className={cx("text-fg", css.wideOnly)}>Kéo chữ để di chuyển, bấm đúp để sửa</span>
            <div role="group" aria-label="Chữ đang chọn" data-text-tools className={css.rangeToolsLow}><TextTools key={texts.selected.id} texts={texts} onRemoved={toChart} /></div>
            <button type="button" data-text-tools onClick={() => { texts.clear(); toChart(); }} className={css.link}>Xong</button>
          </>
        ) : selected ? (
          <>
            <span aria-live="polite" className="text-fg"><span className={css.wideOnly}>Khung bạn vẽ · </span>Kéo cạnh hoặc góc để chỉnh</span>
            <div role="group" aria-label="Khung Trading Range đang chọn" data-range-tools className={css.rangeToolsLow}>{rangeButtons}</div>
            <button type="button" onClick={() => { clearRange(); boxRef.current?.focus({ preventScroll: true }); }} className={css.link}>Xong</button>
          </>
        ) : drawn ? (
          <>
            <span><span aria-hidden="true" className="mr-2 inline-block w-5 border-t-2 border-dashed border-pro align-middle" /><span className={css.hideSm}>Dự đoán minh họa</span><span className={css.onlySm}>Minh họa</span></span>
            {zones && main && (
              <span><span aria-hidden="true" className={cx(css.swatch, main.id === "up" ? "text-pos" : "text-neg")} /><span className={css.hideSm}>Vùng xác nhận, bác bỏ: </span><span className={css.onlySm}>Vùng giá: </span>hướng {main.id === "up" ? "tăng" : "giảm"}</span>
            )}
            <button type="button" aria-expanded={true} onClick={() => showForecast(false)} className={css.link}>Ẩn tất cả ×</button>
          </>
        ) : casesOpen ? <button type="button" aria-expanded={true} onClick={() => showForecast(false)} className={css.link}>Ẩn hai kịch bản</button>
          : <button type="button" aria-expanded={false} onClick={() => showForecast(true)} className={css.link}>Hiện hai kịch bản</button>}
        <span role="status" className="sr-only">{reveal?.text}</span>
      </div>
      {picking && <IndicatorDialog items={indicators} onChange={setIndicators} onClose={() => setPicking(false)} />}
    </section>
  );
}

const LANE_STEP = 12;

/** Mép trên của làn RSI, MACD: kéo lên để mở rộng, kéo xuống để thu hẹp; bàn phím dùng mũi tên lên, xuống. */
function LaneEdge({ lane, chart }: { lane: Lane; chart: RefObject<ProChartHandle | null> }) {
  const name = lane.toUpperCase();
  const [grab, setGrab] = useState<{ y: number; h: number } | null>(null);
  const [share, setShare] = useState<number | null>(null);
  // Chờ biểu đồ xếp xong các làn rồi mới đọc chiều cao đang dùng (mặc định hoặc đã nhớ)
  useEffect(() => {
    const frame = requestAnimationFrame(() => { if (chart.current) setShare(laneShareOf(chart.current, lane)); });
    return () => cancelAnimationFrame(frame);
  }, [chart, lane]);
  const resize = (px: number) => { if (chart.current) setShare(resizeLane(chart.current, lane, px)); };
  const save = () => { if (chart.current) saveLanes(chart.current.laneShare); };
  const height = () => chart.current?.laneHeights[lane] ?? 0;
  const drop = () => { if (grab) { setGrab(null); save(); } };
  return (
    <div role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={`Chiều cao làn ${name}`} title={`Kéo lên hoặc xuống để đổi chiều cao làn ${name}`}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((share ?? 0) * 100)} aria-valuetext={`${fmtPctInt((share ?? 0) * 100)} chiều cao biểu đồ`}
      data-dragging={grab ? "" : undefined} className={css.laneEdge} style={{ bottom: `var(--edge-${lane})` }}
      onPointerDown={(e) => { if (!e.isPrimary || e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setGrab({ y: e.clientY, h: height() }); }}
      onPointerMove={(e) => { if (grab) resize(grab.h + grab.y - e.clientY); }} onPointerUp={drop} onPointerCancel={drop}
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        resize(height() + (e.key === "ArrowUp" ? LANE_STEP : -LANE_STEP));
        save();
      }} />
  );
}

/** Nhãn dưới con trỏ (`event:<id>` do PaneLabels.hitTest báo, `volume:<nến>` do VolumeMarks.hitTest) */
function markOf(p: MouseEventParams<Time>): Mark | null {
  const id = p.hoveredInfo?.objectId ?? p.hoveredObjectId;
  const [on, at] = typeof id === "string" ? id.split(":") : [];
  return on === "event" || on === "volume" ? { on, id: Number(at) } : null;
}
