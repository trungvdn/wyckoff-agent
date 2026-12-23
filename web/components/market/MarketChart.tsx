"use client";

// Biểu đồ kỹ thuật VN-Index, vẽ bằng canvas (techChart.ts), rộng hết trang:
// - Trên: khung thời gian, kiểu vẽ (nến hoặc đường), Đo, thang log, toàn màn hình; hàng lớp hiển thị; dòng số của nến đang trỏ.
// - Giữa: giá, rồi ô khối lượng, RSI, MACD dùng chung trục thời gian. Cột bên phải xếp mốc giá theo đúng độ cao trên trục (bấm
//   EMA, SMA để bật tắt) và số của từng ô; màn hẹp thì mốc giá thành danh sách dưới biểu đồ.
// - Đáy: dải toàn lịch sử, kéo hai đầu hoặc cả vùng để chọn khoảng đang xem.
// Khung 1D là nến 5 phút của thẻ chỉ số (`/api/market/indices-intraday`), 5D là nến 15 phút (`/api/market/intraday-5d`), còn
// lại là nến ngày của `/api/market` cộng nến tạm của phiên đang chạy. Khối lượng theo vùng điểm lấy theo khoảng đang xem
// (`/api/market/profile`). Chỉ báo do API tính. Số mới về không đổi khoảng đang xem.
import { Maximize2, Minimize2, Ruler } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMarketIntraday5D, getMarketProfile } from "@/lib/api";
import { fmtChange, fmtChangePct, fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import type { MarketIndexCard, MarketIntraday5D, MarketOverview, MarketProfile } from "@/lib/types";
import { tone, useSize } from "./parts";
import { layout, MA_IDS, MIN_SPAN, paint, RAIL, spread, TAIL, type Candle, type ChartKind, type LaneId, type LayerId, type MaId, type Measure, type View } from "./techChart";
import { TREND } from "./trend";

const STORE_KEY = "p2p.market.chart.v2";
const PROFILE_WAIT_MS = 200;

export type RangeId = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "ALL";
const RANGES: { id: RangeId; title: string; months?: number }[] = [
  { id: "1D", title: "Trong phiên, nến 5 phút" }, { id: "5D", title: "5 phiên, nến 15 phút" },
  { id: "1M", title: "1 tháng", months: 1 }, { id: "3M", title: "3 tháng", months: 3 }, { id: "6M", title: "6 tháng", months: 6 },
  { id: "YTD", title: "Từ đầu năm" }, { id: "1Y", title: "1 năm", months: 12 }, { id: "3Y", title: "3 năm", months: 36 }, { id: "ALL", title: "Toàn bộ dữ liệu" },
];
const LAYERS: { id: LayerId; label: string }[] = [
  { id: "trend", label: "Nền xu hướng" }, { id: "profile", label: "Khối lượng theo vùng điểm" }, { id: "bb", label: "Dải Bollinger" },
  { id: "volume", label: "Khối lượng" }, { id: "rsi", label: "RSI" }, { id: "macd", label: "MACD" },
];
const DEFAULT_ON: LayerId[] = ["trend", "profile", "volume", "rsi", "macd", "sma_fast", "sma_slow"];
const MA_COLOR: Record<MaId, { dot: string; text: string }> = {
  ema_fast: { dot: "bg-market-ema-fast", text: "text-market-ema-fast" }, ema_slow: { dot: "bg-market-ema-slow", text: "text-market-ema-slow" },
  sma_fast: { dot: "bg-ema-fast", text: "text-ema-fast" }, sma_slow: { dot: "bg-ema-slow", text: "text-ema-slow" },
};

/** Mốc 5 phút của một phiên HOSE (09:15 tới 11:25, 13:00 tới 14:30, ATC 14:45): trục 1D luôn đủ một phiên. */
const SESSION_SLOTS: string[] = (() => {
  const out: string[] = [];
  const add = (from: number, to: number) => { for (let m = from; m <= to; m += 5) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`); };
  add(9 * 60 + 15, 11 * 60 + 25);
  add(13 * 60, 14 * 60 + 30);
  out.push("14:45");
  return out;
})();

/** Phần của dải lịch sử tại `p`: tay nắm mở rộng ra ngoài cửa sổ 22px; trong cửa sổ thì phần giữa luôn để dời cả vùng. */
function navPart(p: number, na: number, nb: number): "left" | "right" | "nav" {
  const inner = Math.min(14, (nb - na) / 4);
  return p > na - 22 && p < na + inner ? "left" : p > nb - inner && p < nb + 22 ? "right" : "nav";
}

/** Nến tạm của phiên đang giao dịch (chưa có trong phân tích cuối ngày). */
export type LiveBar = { t: string; o: number; h: number; l: number; c: number; v: number | null };

type Saved = { range: RangeId; on: LayerId[]; line: boolean; log: boolean };
function loadSaved(): Saved | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "null") as Saved | null;
    return s && RANGES.some((r) => r.id === s.range) && Array.isArray(s.on) ? s : null;
  } catch { return null; }
}
export const hasSavedChart = () => loadSaved() !== null;

function rangeView(id: RangeId, d: MarketOverview, n: number): View {
  const r = RANGES.find((x) => x.id === id);
  const end = d.bars[d.bars.length - 1].t;
  let a = 0;
  if (id === "YTD") a = d.bars.findIndex((b) => b.t >= `${end.slice(0, 4)}-01-01`);
  else if (r?.months) {
    const cut = new Date(`${end}T00:00:00Z`);
    cut.setUTCMonth(cut.getUTCMonth() - r.months);
    const iso = cut.toISOString().slice(0, 10);
    a = d.bars.findIndex((b) => b.t >= iso);
  }
  // Đầu năm mới có vài phiên: vẫn giữ khoảng tối thiểu
  a = Math.max(0, Math.min(a, n - MIN_SPAN));
  return { a, b: n - 1 + Math.max(1, Math.min(TAIL, Math.round((n - a) * 0.028))) };
}

function clampView(a: number, b: number, n: number): View {
  const max = n - 1 + TAIL;
  const span = Math.max(MIN_SPAN, Math.min(max, b - a));
  let from = a;
  if (from + span > max) from = max - span;
  from = Math.max(0, from);
  return { a: from, b: from + span };
}

type Level = { id: string; label: string; value: number; dot: string; ma?: MaId };

function LevelRow({ l, now, change, shown, onToggle, top }: { l: Level; now: number; change: number | null; shown: boolean; onToggle: () => void; top?: number }) {
  const cur = l.id === "now";
  const cls = cx("grid w-full items-center gap-2 text-left whitespace-nowrap tabular-nums",
    top != null ? "absolute inset-x-0 h-[22px] grid-cols-[9px_1fr_auto_60px] rounded text-[13px]" : "min-h-11 grid-cols-[9px_1fr_auto_76px] border-b border-line text-[15px]",
    cur ? cx("font-semibold", tone(change)) : shown ? "text-fg-2" : "text-muted");
  const body = (
    <>
      <span aria-hidden="true" className={cx("h-[3px] w-[9px] rounded-full", cur ? "bg-current" : shown ? l.dot : "bg-line-strong")} />
      <span>{l.label}</span>
      <span className={shown ? "text-fg" : undefined}>{fmtPrice(l.value)}</span>
      <span className={cx("text-right", !cur && "text-muted")}>{cur ? "" : fmtChangePct((l.value / now - 1) * 100)}</span>
    </>
  );
  const style = top != null ? { top: top - 11 } : undefined;
  return l.ma ? (
    <button type="button" aria-pressed={shown} onClick={onToggle} title={`${shown ? "Ẩn" : "Hiện"} ${l.label} trên biểu đồ`} style={style}
      className={cx(cls, "pointer-events-auto cursor-pointer transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos")}>{body}</button>
  ) : <div style={style} className={cls}>{body}</div>;
}

export function MarketChart({ data: d, intraday, live, loading, onRetry, range, onRange, title, tag, aside }: {
  data: MarketOverview; intraday: MarketIndexCard | null; live: LiveBar | null;
  /** Số trong phiên đang tải lần đầu; `onRetry` tải lại khi lỗi */
  loading: boolean; onRetry: () => void;
  range: RangeId; onRange: (r: RangeId) => void; title: ReactNode; tag: ReactNode; aside: ReactNode;
}) {
  const theme = useTheme();
  const { ref: boxRef, w: W, h: boxH } = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState<ReadonlySet<LayerId>>(() => new Set(DEFAULT_ON));
  const [line, setLine] = useState(false);
  const [log, setLog] = useState(false);
  const [full, setFull] = useState(false);
  const [custom, setCustom] = useState<View | null>(null);      // khoảng người dùng tự kéo, hoặc khung đang trượt tới
  const [picked, setPicked] = useState(true);                   // khoảng đang xem đúng bằng một nút khung
  const [hover, setHover] = useState<{ i: number; y: number | null } | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [fontReady, setFontReady] = useState(false);

  // Cấu hình đã lưu: đọc một lần sau khi gắn, ghi khi người dùng đổi
  const ready = useRef(false);
  useEffect(() => {
    const s = loadSaved();
    if (s) {
      setOn(new Set(s.on)); // eslint-disable-line react-hooks/set-state-in-effect -- đọc cấu hình đã lưu một lần sau khi gắn
      setLine(!!s.line);
      setLog(!!s.log);
      if (s.range !== range) onRange(s.range);
    }
    void document.fonts?.ready.then(() => setFontReady(true));
    // chỉ chạy lúc gắn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!ready.current) return;
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify({ range, on: [...on], line, log } satisfies Saved)); } catch { /* bỏ qua */ }
  }, [range, on, line, log]);

  // 5D: tải khi chọn, tải lại theo nhịp của thẻ chỉ số trong phiên
  const [five, setFive] = useState<{ data: MarketIntraday5D | null; error: boolean }>({ data: null, error: false });
  const [retry, setRetry] = useState(0);
  const want5 = range === "5D";
  const beat = intraday?.updated ?? null;
  useEffect(() => {
    if (!want5) return;
    const ac = new AbortController();
    getMarketIntraday5D(ac.signal).then(
      (v) => setFive({ data: v, error: false }),
      () => { if (!ac.signal.aborted) setFive((x) => ({ data: x.data, error: true })); },
    );
    return () => ac.abort();
  }, [want5, beat, retry]);

  const kind: ChartKind = range === "1D" || range === "5D" ? range : "daily";
  const daily = kind === "daily";
  const dailyCandles = useMemo<Candle[]>(() => {
    const out: Candle[] = d.bars.map((b, i) => ({ day: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, x: i, src: b }));
    if (live) out.push({ day: live.t, o: live.o, h: live.h, l: live.l, c: live.c, v: live.v ?? 0, x: out.length });
    return out;
  }, [d.bars, live]);
  const slots = useMemo(() => [...new Set([...SESSION_SLOTS, ...(intraday?.points ?? []).map((p) => p.t)])].sort(), [intraday]);
  const candles = useMemo<Candle[]>(() => {
    if (kind === "1D") return (intraday?.points ?? []).map((p) => ({ day: intraday!.points_day, time: p.t, o: p.open ?? p.index, h: p.high ?? p.index, l: p.low ?? p.index, c: p.index, v: p.volume, x: slots.indexOf(p.t) }));
    if (kind === "5D") return (five.data?.sessions ?? []).flatMap((s) => s.points.map((p) => ({ day: s.day, time: p.t, o: p.open, h: p.high, l: p.low, c: p.close, v: p.volume }))).map((k, i) => ({ ...k, x: i }));
    return dailyCandles;
  }, [kind, intraday, slots, five.data, dailyCandles]);

  const n = dailyCandles.length;
  const base = useMemo<View>(() => kind === "1D" ? { a: 0, b: slots.length - 1 } : kind === "5D" ? { a: 0, b: Math.max(1, candles.length) } : rangeView(range, d, n), [kind, slots.length, candles.length, range, d, n]);
  const view = daily && custom ? custom : base;

  // Số hiện tại và tham chiếu: của phiên đang chạy khi có, không thì phiên đã đóng gần nhất
  const refLevel = d.levels?.find((l) => l.id === "ref")?.value ?? null;
  const ownDay = !daily && intraday?.current_index != null;
  const now = live?.c ?? (ownDay ? intraday!.current_index! : d.close);
  const refIndex = live || ownDay ? intraday?.ref_index ?? d.close : refLevel;
  const day = kind === "1D" ? intraday?.day_ohlc ?? null : null;

  const narrow = W > 0 && W < 760;
  const minH = narrow ? 670 : full ? 700 : 760;
  const H = full ? Math.max(minH, boxH) : minH;
  const g = useMemo(() => layout({ W: Math.max(W, 320), H, kind, view, candles, d, on, log, now, refIndex, dayHigh: day?.high ?? null, dayLow: day?.low ?? null }),
    [W, H, kind, view, candles, d, on, log, now, refIndex, day]);

  // Khối lượng theo vùng điểm của khoảng đang xem; trong lúc kéo giữ bản cũ
  const [profile, setProfile] = useState<MarketProfile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const last = d.bars.length - 1;
  const from = daily ? d.bars[Math.max(0, Math.min(last, Math.ceil(view.a)))].t : null;
  const to = daily ? d.bars[Math.max(0, Math.min(last, Math.floor(view.b)))].t : null;
  const wantProfile = daily && on.has("profile");
  useEffect(() => {
    if (!wantProfile || !from || !to) return;
    const ac = new AbortController();
    const id = window.setTimeout(() => {
      getMarketProfile(from, to, ac.signal).then((p) => { setProfile(p); setProfileError(false); }, () => { if (!ac.signal.aborted) { setProfile(null); setProfileError(true); } });
    }, PROFILE_WAIT_MS);
    return () => { window.clearTimeout(id); ac.abort(); };
  }, [wantProfile, from, to]);

  const hovered = hover && candles[hover.i] ? candles[hover.i] : null;
  useLayoutEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || W === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const [pw, ph] = [Math.round(g.W * dpr), Math.round(g.H * dpr)];
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(el);
    paint(ctx, {
      g, d, on, line, profile, now, refIndex, measure, slots: kind === "1D" ? slots : null, font: css.fontFamily,
      hover: hovered ? { k: hovered, y: hover!.y } : null, color: (name) => css.getPropertyValue(`--color-${name}`).trim(),
    });
  }, [g, d, on, line, profile, now, refIndex, measure, kind, slots, hovered, hover, theme, fontReady, W]);

  // Đổi khung giữa các nến ngày thì trượt tới khoảng mới
  const anim = useRef(0);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);
  const goRange = useCallback((r: RangeId) => {
    ready.current = true;
    cancelAnimationFrame(anim.current);
    setHover(null); setMeasure(null); setPicked(true);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !daily || r === "1D" || r === "5D") { setCustom(null); onRange(r); return; }
    const start = view;
    const end = rangeView(r, d, n);
    const t0 = performance.now();
    setCustom(start);
    onRange(r);
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 320));
      const e = 1 - (1 - k) ** 3;
      setCustom(k < 1 ? { a: start.a + (end.a - start.a) * e, b: start.b + (end.b - start.b) * e } : null);
      if (k < 1) anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
  }, [daily, view, d, n, onRange]);

  const move = useCallback((a: number, b: number) => {
    cancelAnimationFrame(anim.current);
    setCustom(clampView(a, b, n));
    setPicked(false);
  }, [n]);

  const toggle = (id: LayerId) => {
    ready.current = true;
    setOn((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  // Chuột, chạm: kéo để xem khoảng khác, kéo dải lịch sử, đo
  const drag = useRef<{ mode: "pan" | "left" | "right" | "nav" | "measure"; p: number; v: View } | null>(null);
  const nearest = (p: number) => {
    const at = g.XI(p);
    let best = -1;
    for (let i = 0; i < candles.length; i++) if (best < 0 || Math.abs(candles[i].x - at) < Math.abs(candles[best].x - at)) best = i;
    return best;
  };
  const point = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !candles.length && daily) return;
    const [p, y] = point(e);
    if (y > g.navY - 4 && p <= g.navW + 6) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setHover(null); setMeasure(null);
      const mode = navPart(p, g.na, g.nb);
      let v = daily ? view : rangeView("3M", d, n);
      if (!daily) onRange("3M");
      if (mode === "nav" && (p < g.na || p > g.nb)) {
        const half = (v.b - v.a) / 2;
        const mid = (p / g.navW) * (g.total + TAIL);
        v = clampView(mid - half, mid + half, n);
      }
      cancelAnimationFrame(anim.current);
      setCustom(v); setPicked(false);
      drag.current = { mode, p, v };
    } else if (p < g.PW && y < g.PH && (measuring || e.shiftKey) && candles.length) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const i = candles[nearest(p)].x;
      setMeasure({ i, j: i, from: g.YI(y), to: g.YI(y) });
      drag.current = { mode: "measure", p, v: view };
    } else {
      setMeasure(null);
      // Chạm một lần: hiện số của nến và giữ lại sau khi nhấc tay
      if (e.pointerType !== "mouse" && p <= g.PW && y < g.navY - 4 && candles.length) setHover({ i: nearest(p), y });
      if (daily && p < g.PW && e.pointerType === "mouse") { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { mode: "pan", p, v: view }; }
    }
  };
  const moved = (e: PointerEvent<HTMLCanvasElement>) => {
    const [p, y] = point(e);
    const s = drag.current;
    if (s) {
      if (s.mode === "measure") {
        const j = candles[nearest(p)].x;
        const to2 = g.YI(Math.max(0, Math.min(g.PH, y)));
        setMeasure((m) => (m ? { ...m, j, to: to2 } : m));
        return;
      }
      if (s.mode === "pan") { if (Math.abs(p - s.p) > 3) { setHover(null); const k = (s.p - p) / g.cw; move(s.v.a + k, s.v.b + k); } return; }
      const k = ((p - s.p) / g.navW) * (g.total + TAIL);
      if (s.mode === "left") move(Math.max(0, Math.min(s.v.a + k, s.v.b - MIN_SPAN)), s.v.b);
      else if (s.mode === "right") move(s.v.a, Math.max(s.v.a + MIN_SPAN, Math.min(n - 1 + TAIL, s.v.b + k)));
      else move(s.v.a + k, s.v.b + k);
      return;
    }
    e.currentTarget.style.cursor = y > g.navY - 4 ? (navPart(p, g.na, g.nb) === "nav" ? "grab" : "ew-resize") : "crosshair";
    if (p > g.PW || y > g.navY - 4 || !candles.length) { setHover(null); return; }
    setHover({ i: nearest(p), y });
  };
  const up = () => {
    if (drag.current?.mode === "measure") setMeasure((m) => (m && m.i === m.j ? null : m));
    drag.current = null;
  };
  const key = (e: KeyboardEvent) => {
    const s = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!s || !candles.length) return;
    e.preventDefault();
    const seen = g.shown.filter((k) => k.x >= view.a - 0.5 && k.x <= view.b + 0.5);
    const [first, end] = [candles.indexOf(seen[0]), candles.indexOf(seen[seen.length - 1])];
    setHover((h) => ({ i: Math.max(first, Math.min(end, (h?.i ?? end + 1) + s)), y: null }));
  };

  // Phóng: Ctrl và con lăn (toàn màn hình thì chỉ cần con lăn); cuộn trang bình thường không đổi khung
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!daily || !(e.ctrlKey || full)) return;
      e.preventDefault();
      const at = g.XI(e.clientX - el.getBoundingClientRect().left);
      const k = e.deltaY > 0 ? 1.12 : 0.89;
      setHover(null);
      move(at - (at - view.a) * k, at + (view.b - at) * k);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [daily, full, g, view, move]);

  // Toàn màn hình: lớp phủ cả trang, Esc để thoát
  useEffect(() => {
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { setFull(false); setMeasure(null); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);
  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    const old = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = old; };
  }, [full]);

  const levels = useMemo<Level[]>(() => {
    const out: Level[] = [{ id: "now", label: "Hiện tại", value: now, dot: "" }];
    if (refIndex != null) out.push({ id: "ref", label: "Tham chiếu", value: refIndex, dot: "bg-ref" });
    if (kind !== "daily") {
      const o = intraday?.day_ohlc;
      if (o) out.push({ id: "high", label: "Đỉnh phiên", value: o.high, dot: "bg-muted" }, { id: "low", label: "Đáy phiên", value: o.low, dot: "bg-muted" });
    } else {
      for (const l of d.levels ?? []) {
        if (l.id === "ref") continue;
        const ma = MA_IDS.find((id) => id === l.id);
        out.push({ id: l.id, label: l.label, value: l.value, dot: ma ? MA_COLOR[ma].dot : "bg-muted", ma });
      }
    }
    return out.sort((x, y) => y.value - x.value);
  }, [now, refIndex, kind, intraday, d.levels]);
  const tops = spread(levels.map((l) => g.Y(l.value)), 23, 11, g.PH - 12);
  const change = refIndex != null ? now - refIndex : null;

  // Dòng số
  const k = hovered ?? candles.at(-1) ?? null;
  const at = k ? candles.indexOf(k) : -1;
  const isLive = daily && k != null && !k.src;
  const prev = kind === "1D" ? intraday?.ref_index ?? null : at > 0 ? candles[at - 1].c : null;
  const kPct = k && prev ? (k.c / prev - 1) * 100 : null;
  const seg = daily && k?.src ? d.trend_segments.find((s) => k.x >= s.i0 && k.x <= s.i1) : undefined;
  const maName = (id: MaId) => id === "ema_fast" ? `EMA${d.ema_periods[0]}` : id === "ema_slow" ? `EMA${d.ema_periods[1]}` : id === "sma_fast" ? `SMA${d.sma_periods[0]}` : `SMA${d.sma_periods[1]}`;
  const osc = (daily && k?.src) || d.bars[last];
  const field = (label: string, v: number | null | undefined, cls?: string) => <span><span className={cls}>{label}</span> <span className="font-medium text-fg">{fmtPrice(v)}</span></span>;

  const lane: Record<LaneId, () => ReactNode> = {
    volume: () => <><span>Khối lượng</span><b className="text-fg">{fmtVolume(k?.v)}</b><span>{k?.src?.vma ? `${fmtRatio(k.v / k.src.vma)} lần trung bình ${d.volume_ma_period} phiên` : isLive ? "phiên chưa xong" : kind === "1D" ? "trong 5 phút" : kind === "5D" ? "trong 15 phút" : ""}</span></>,
    rsi: () => <><span>RSI {d.osc_periods?.rsi}</span><b className="text-market-osc">{fmtDec1(osc.rsi)}</b><span>{osc.rsi == null ? "Chưa đủ phiên" : osc.rsi >= 70 ? "Trên 70, vùng quá mua" : osc.rsi <= 30 ? "Dưới 30, vùng quá bán" : "Trong vùng 30 đến 70"}</span></>,
    macd: () => <><span>MACD {d.osc_periods?.macd.join(", ")}</span><b className="text-market-rest-fg">{fmtChange(osc.macd)}</b><span>Tín hiệu {fmtChange(osc.macd_signal)}, chênh <span className={tone(osc.macd_hist)}>{fmtChange(osc.macd_hist)}</span></span></>,
  };

  const empty = candles.length === 0;
  const btn = (active: boolean) => cx("inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-40 max-sm:h-11",
    active ? "border-fg bg-fg text-bg" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg");
  const label = k ? `Biểu đồ kỹ thuật VN-Index khung ${range}. Nến đang xem ${k.time ? `${k.time} ` : ""}${fmtDate(k.day)}: đóng cửa ${fmtPrice(k.c)}. Dùng phím mũi tên để xem từng nến.` : "Biểu đồ kỹ thuật VN-Index";
  return (
    <div className={cx("flex min-w-0 flex-col", full && "fixed inset-0 z-[60] h-dvh [&>*]:shrink-0 overflow-y-auto bg-bg px-4 py-3 sm:px-6")}>
      <div className={cx("flex flex-wrap items-end justify-between gap-x-8 gap-y-4", full && "sr-only")}>
        <div className="flex min-w-0 flex-1 basis-[420px] flex-col items-start gap-2 max-sm:basis-full">
          <h2 className={cx("m-0 max-w-[24em] leading-tight font-semibold tracking-[-0.028em] text-balance text-fg tabular-nums", "text-[24px] sm:text-[32px]")}>{title}</h2>
          {tag}
        </div>
        {!full && aside}
      </div>

      <div className={cx("flex flex-wrap items-center justify-between gap-x-4 gap-y-2", !full && "mt-5")}>
        <div role="group" aria-label="Khung thời gian" className="-ml-1 flex max-w-full gap-0.5 overflow-x-auto p-1 [scrollbar-width:none]">
          {RANGES.map((r) => (
            <button key={r.id} type="button" title={r.title} aria-pressed={picked && range === r.id} onClick={() => goRange(r.id)}
              className={cx("h-9 min-w-10 shrink-0 cursor-pointer rounded-lg px-2.5 text-sm font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-pos max-sm:h-11 max-sm:min-w-11",
                picked && range === r.id ? "bg-fg text-bg" : "text-muted hover:bg-raised hover:text-fg")}>
              {r.id}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={line} onClick={() => { ready.current = true; setLine(!line); }} title="Vẽ đường giá đóng cửa thay cho nến" className={btn(line)}>Đường</button>
          <button type="button" aria-pressed={measuring} onClick={() => { setMeasuring(!measuring); setMeasure(null); }} title="Kéo trên biểu đồ để đo số điểm, % và số phiên (hoặc giữ Shift rồi kéo)" className={btn(measuring)}>
            <Ruler aria-hidden="true" className="size-4" />Đo
          </button>
          <button type="button" aria-pressed={log} disabled={!daily} onClick={() => { ready.current = true; setLog(!log); }} title="Thang log: khoảng cao bằng nhau là cùng một mức %" className={btn(log && daily)}>Log</button>
          <button type="button" aria-pressed={full} onClick={() => setFull(!full)} aria-label={full ? "Thoát toàn màn hình" : "Xem toàn màn hình"} title={full ? "Thoát toàn màn hình (Esc)" : "Toàn màn hình"} className={cx(btn(false), "max-sm:min-w-11 max-sm:justify-center")}>
            {full ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
          </button>
        </div>
      </div>

      <div role="group" aria-label="Lớp hiển thị" className="flex gap-x-1 overflow-x-auto border-b border-line py-1 [scrollbar-width:none]">
        {LAYERS.map((l) => {
          const off = !daily && l.id !== "volume";
          return (
            <label key={l.id} className={cx("inline-flex h-9 shrink-0 items-center gap-2 rounded-lg pr-3 text-[13px] whitespace-nowrap max-sm:h-11", off ? "text-faint" : "cursor-pointer text-fg-2 hover:text-fg")}
              title={off ? "Chỉ có ở khung từ 1 tháng trở lên" : undefined}>
              <input type="checkbox" checked={on.has(l.id)} disabled={off} onChange={() => toggle(l.id)} className="size-4 accent-fg disabled:opacity-50" />
              {l.label}
            </label>
          );
        })}
      </div>

      {/* Dòng số của nến đang trỏ: giữ sẵn chỗ để biểu đồ không xê dịch */}
      <div className="flex min-h-11 flex-wrap content-center items-center gap-x-4 gap-y-0.5 py-2 text-[13px] text-muted tabular-nums max-wide:min-h-[64px] max-sm:min-h-[104px] max-sm:content-start">
        {k && (
          <>
            <span className="font-medium text-fg">{k.time ? `${k.time} ` : ""}{fmtDate(k.day)}{isLive ? ", đang giao dịch" : ""}</span>
            {field("Mở", k.o)}{field("Cao", k.h)}{field("Thấp", k.l)}{field(isLive ? "Hiện tại" : "Đóng", k.c)}
            {kPct != null && <span className={cx("font-medium", tone(kPct))}>{fmtChangePct(kPct)}</span>}
            {daily && k.src && MA_IDS.filter((id) => on.has(id)).map((id) => <span key={id}>{field(maName(id), k.src![id], MA_COLOR[id].text)}</span>)}
            {seg && on.has("trend") && <span>{TREND[seg.kind].label}, phiên {fmtInt(k.x - seg.i0 + 1)}</span>}
          </>
        )}
      </div>

      <div ref={boxRef} className={cx("relative min-w-0", full && "grow")} style={full ? { minHeight: minH } : { height: H }}>
        <canvas ref={canvas} role="img" aria-label={label} tabIndex={0} style={{ position: "absolute", inset: 0, width: "100%", height: H, touchAction: measuring ? "none" : "pan-y" }}
          onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => { if (!drag.current && e.pointerType === "mouse") setHover(null); }}
          onKeyDown={key} onBlur={() => setHover(null)}
          className="block cursor-crosshair rounded-md select-none focus-visible:outline-2 focus-visible:outline-pos" />
        {W > 0 && !g.narrow && (
          <div className="pointer-events-none absolute top-0 right-0" style={{ width: RAIL }}>
            {levels.map((l, i) => <LevelRow key={l.id} l={l} now={now} change={change} top={tops[i]} shown={!l.ma || on.has(l.ma)} onToggle={() => l.ma && toggle(l.ma)} />)}
            {g.lanes.map((id) => (
              <div key={id} style={{ top: g.laneTop[id]! + 4 }} className="absolute inset-x-0 flex flex-col text-[13px] leading-snug text-muted tabular-nums [&>b]:text-[19px] [&>b]:leading-tight [&>b]:font-semibold [&>b]:tracking-tight">
                {lane[id]()}
              </div>
            ))}
          </div>
        )}
        {empty && ((kind === "5D" ? !five.error : loading) ? (
          <div role="status" aria-label="Đang tải nến trong phiên" className="absolute top-0 left-0" style={{ width: g.PW, height: g.PH }}><Skeleton className="size-full" /></div>
        ) : (
          <div className="absolute top-0 left-0 grid place-items-center px-4" style={{ width: g.PW, height: g.PH }}>
            <div className="flex max-w-sm flex-col items-center gap-3 rounded-lg bg-bg p-4 text-center text-sm text-fg-2">
              <p className="m-0">{kind === "5D" ? "Chưa tải được nến 15 phút. Các khung từ 1 tháng trở lên vẫn xem được." : intraday ? "Phiên chưa có nến nào. Nến đầu tiên xuất hiện sau 09:15." : "Chưa tải được số trong phiên. Các khung từ 1 tháng trở lên vẫn xem được."}</p>
              {(kind === "5D" || !intraday) && <button type="button" onClick={() => { if (kind === "5D") { setFive((x) => ({ ...x, error: false })); setRetry(retry + 1); } else onRetry(); }} className={btn(false)}>Thử lại</button>}
            </div>
          </div>
        ))}
      </div>

      {narrow && (
        <div aria-label="Mốc giá" role="group" className="mt-4 flex flex-col">
          {levels.map((l) => <LevelRow key={l.id} l={l} now={now} change={change} shown={!l.ma || on.has(l.ma)} onToggle={() => l.ma && toggle(l.ma)} />)}
        </div>
      )}

      <div className={cx("mt-3 flex min-h-5 flex-wrap gap-x-5 gap-y-1 text-[13px] text-pretty text-muted tabular-nums", full && !narrow && "hidden")}>
        <span className="max-wide:hidden">Kéo để xem khoảng khác, Ctrl và con lăn để phóng, kéo dải dưới cùng để chọn khoảng.</span>
        {wantProfile && profile && <span>Vùng khớp nhiều nhất từ {fmtDate(profile.from)} đến {fmtDate(profile.to)}: {fmtInt(profile.top.low)} đến {fmtInt(profile.top.high)} điểm, ước tính từ nến ngày.</span>}
        {wantProfile && profileError && <span className="text-notice-warn">Chưa tải được khối lượng theo vùng điểm, đổi khung để thử lại.</span>}
        {daily && live && <span>Nến viền là phiên đang giao dịch; chỉ báo tính đến phiên {fmtDateShort(d.as_of)}.</span>}
        {kind === "1D" && intraday && <span>Nến 5 phút{intraday.source === "realtime" ? ", cập nhật trực tiếp" : ", có thể trễ vài phút"}{intraday.points[0] && intraday.points[0].t > "09:15" ? `; số có từ ${intraday.points[0].t}` : ""}.</span>}
        {kind === "5D" && five.data && !five.data.complete && <span className="text-notice-warn">Nguồn chỉ có {fmtInt(five.data.sessions.length)} trong {fmtInt(five.data.requested)} phiên.</span>}
        {kind === "5D" && five.error && !empty && <span className="text-notice-warn">Chưa làm mới được, đang hiện số tải trước đó.</span>}
      </div>
    </div>
  );
}
