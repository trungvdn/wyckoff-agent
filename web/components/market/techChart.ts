// Phần tính tọa độ và vẽ của biểu đồ kỹ thuật VN-Index (MarketChart.tsx): không giữ trạng thái, không gọi API.
// `layout` tính bố cục từ số liệu và khoảng đang xem (cột mốc giá bên phải dùng cùng tọa độ), `paint` vẽ lên canvas.
// Mọi chỉ báo, khối lượng theo vùng điểm do API trả; ở đây chỉ đổi sang pixel.
import { fmtChange, fmtChangePct, fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPrice, fmtVolume } from "@/lib/format";
import type { MarketBar, MarketOverview, MarketProfile } from "@/lib/types";

export type MaId = "ema_fast" | "ema_slow" | "sma_fast" | "sma_slow";
export type LaneId = "volume" | "rsi" | "macd";
export type LayerId = MaId | LaneId | "trend" | "profile" | "bb";
export const MA_IDS: readonly MaId[] = ["ema_fast", "ema_slow", "sma_fast", "sma_slow"];
const LANES: readonly LaneId[] = ["volume", "rsi", "macd"];

/** Một nến trên biểu đồ. `x`: vị trí trên trục (khác thứ tự khi khung 1D còn giờ chưa có nến); `src`: chỉ báo của phiên đã đóng. */
export type Candle = { day: string; time?: string; o: number; h: number; l: number; c: number; v: number; x: number; src?: MarketBar };
export type View = { a: number; b: number };
export type ChartKind = "daily" | "5D" | "1D";
export type Measure = { i: number; j: number; from: number; to: number };

export type LayoutInput = {
  W: number; H: number; kind: ChartKind; view: View; candles: Candle[]; d: MarketOverview;
  on: ReadonlySet<LayerId>; log: boolean; now: number; refIndex: number | null; dayHigh: number | null; dayLow: number | null;
};

const AXIS = 68;
export const RAIL = 252;
const NAV = 54;
const TIME = 26;
/** Số nến trống cho phép ở mép phải của nến ngày. */
export const TAIL = 8;
export const MIN_SPAN = 15;

export type Layout = ReturnType<typeof layout>;

export function layout({ W, H, kind, view, candles, d, on, log, now, refIndex, dayHigh, dayLow }: LayoutInput) {
  const narrow = W < 760;
  const daily = kind === "daily";
  const PW = Math.max(40, W - AXIS - (narrow ? 0 : RAIL + 14));
  const lanes = LANES.filter((k) => on.has(k) && (k === "volume" || (daily && d.osc_periods != null)));
  const laneH = 84;
  const head = narrow ? 16 : 0;      // màn hẹp: chừa chỗ ghi tên và số ngay trong ô
  const PH = H - NAV - TIME - 10 - lanes.length * (laneH + 14);
  const { a, b } = view;
  const cw = PW / (b - a + 1);
  const X = (x: number) => (x - a + 0.5) * cw;
  const XI = (p: number) => p / cw + a - 0.5;
  const shown = candles.filter((k) => k.x >= a - 1 && k.x <= b + 1);
  let hi = -Infinity;
  let lo = Infinity;
  let top: Candle | null = null;
  let bottom: Candle | null = null;
  for (const k of shown) {
    if (k.h > hi) { hi = k.h; top = k; }
    if (k.l < lo) { lo = k.l; bottom = k; }
  }
  const include = (v: number | null | undefined) => { if (v != null) { hi = Math.max(hi, v); lo = Math.min(lo, v); } };
  if (daily) for (const k of shown) for (const id of MA_IDS) if (on.has(id)) include(k.src?.[id]);
  if (!daily) { include(refIndex); include(now); }
  if (kind === "1D") { include(dayHigh); include(dayLow); }
  if (!(hi > -Infinity)) { hi = now + 1; lo = now - 1; }
  if (hi === lo) { hi += 1; lo -= 1; }
  const f = (v: number) => (log && daily ? Math.log(v) : v);
  const pad = (f(hi) - f(lo)) * 0.07;
  const h0 = f(hi) + pad;
  const l0 = f(lo) - pad;
  const Y = (v: number) => ((h0 - f(v)) / (h0 - l0)) * PH;
  const YI = (p: number) => { const v = h0 - (p / PH) * (h0 - l0); return log && daily ? Math.exp(v) : v; };
  // Vạch trục giá: bước tròn 1, 2, 2,5, 5
  const span = YI(0) - YI(PH);
  const mag = 10 ** Math.floor(Math.log10(span / 9));
  const step = [1, 2, 2.5, 5, 10, 20].map((k) => k * mag).find((s) => span / s <= (narrow ? 6 : 9)) ?? span;
  const ticks: number[] = [];
  for (let v = Math.ceil(YI(PH) / step) * step; v < YI(0); v += step) ticks.push(v);
  const laneTop: Partial<Record<LaneId, number>> = {};
  lanes.forEach((k, i) => { laneTop[k] = PH + 14 + i * (laneH + 14); });
  const timeY = PH + lanes.length * (laneH + 14) + TIME / 2 + 4;
  // Dải toàn lịch sử ở đáy
  const navY = H - NAV;
  const navW = narrow ? W : PW;
  const total = d.bars.length;
  const NX = (i: number) => (i / (total + TAIL)) * navW;
  let na = daily ? NX(Math.max(0, a)) : NX(total - (kind === "5D" ? 5 : 1));
  const nb = daily ? NX(Math.min(total + TAIL, b)) : NX(total + 1);
  if (nb - na < 12) na = nb - 12;
  return { W, H, PW, PH, narrow, daily, kind, lanes, laneH, head, laneTop, a, b, cw, X, XI, Y, YI, shown, top, bottom, ticks, step, timeY, navY, navH: NAV - 6, navW, NX, na, nb, total };
}

/** Đẩy các hàng ra để cách nhau ít nhất `gap`, giữ thứ tự và nằm trong [lo, hi]. */
export function spread(ys: number[], gap: number, lo: number, hi: number): number[] {
  const out = ys.map((y) => Math.max(lo, Math.min(hi, y)));
  for (let round = 0; round < 60; round++) {
    let moved = false;
    for (let i = 1; i < out.length; i++) {
      const over = gap - (out[i] - out[i - 1]);
      if (over > 0.01) { out[i - 1] -= over / 2; out[i] += over / 2; moved = true; }
    }
    if (!moved) break;
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(i ? out[i - 1] + gap : lo, out[i]);
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(i < out.length - 1 ? out[i + 1] - gap : hi, out[i]);
  return out;
}

export type PaintInput = {
  g: Layout; d: MarketOverview; on: ReadonlySet<LayerId>; line: boolean; profile: MarketProfile | null; now: number; refIndex: number | null;
  /** Nến đang trỏ (vị trí trong `candles`) và độ cao con trỏ; phím mũi tên thì không có độ cao */
  hover: { k: Candle; y: number | null } | null; measure: Measure | null; slots: string[] | null; font: string;
  color: (name: string) => string;
};

export function paint(x: CanvasRenderingContext2D, p: PaintInput) {
  const { g, d, on, line, now, refIndex, hover, measure, color } = p;
  const { PW, PH, X, Y, shown, cw, daily, laneH, laneTop, timeY } = g;
  const c = {
    bg: color("bg"), raised: color("raised"), line: color("line"), strong: color("line-strong"), grid: color("grid"), fg: color("fg"), fg2: color("fg-2"),
    muted: color("muted"), pos: color("pos"), neg: color("neg"), ref: color("ref"), bb: color("faint"), osc: color("market-osc"), macd: color("market-rest-fg"), signal: color("market-median-fg"),
  };
  const ma: Record<MaId, string> = { ema_fast: color("market-ema-fast"), ema_slow: color("market-ema-slow"), sma_fast: color("ema-fast"), sma_slow: color("ema-slow") };
  const small = `12px ${p.font}`;
  x.clearRect(0, 0, g.W, g.H);
  x.font = small;
  x.textBaseline = "middle";
  x.textAlign = "left";
  const hline = (y: number, stroke: string, dash: number[] = []) => {
    x.strokeStyle = stroke; x.lineWidth = 1; x.setLineDash(dash);
    x.beginPath(); x.moveTo(0, Math.round(y) + 0.5); x.lineTo(PW, Math.round(y) + 0.5); x.stroke(); x.setLineDash([]);
  };
  const curve = (stroke: string, width: number, get: (k: Candle) => number | null | undefined, y: (v: number) => number) => {
    x.strokeStyle = stroke; x.lineWidth = width; x.lineJoin = "round"; x.beginPath();
    let open = false;
    for (const k of shown) {
      const v = get(k);
      if (v == null) { open = false; continue; }
      if (open) x.lineTo(X(k.x), y(v)); else x.moveTo(X(k.x), y(v));
      open = true;
    }
    x.stroke();
  };
  const tag = (y: number, text: string, bg: string, fg: string) => {
    x.fillStyle = bg; x.beginPath(); x.roundRect(PW + 2, y - 10, AXIS - 4, 20, 4); x.fill();
    x.fillStyle = fg; x.textAlign = "left"; x.fillText(text, PW + 8, y);
  };
  const nowColor = refIndex == null || now === refIndex ? c.ref : now > refIndex ? c.pos : c.neg;

  x.save();
  x.beginPath(); x.rect(0, 0, PW, g.navY); x.clip();

  // Nền theo giai đoạn xu hướng (đi ngang thì để trống)
  if (daily && on.has("trend")) {
    x.globalAlpha = 0.065;
    for (const s of d.trend_segments) {
      if (s.kind === "sideways" || s.i1 < g.a - 1 || s.i0 > g.b + 1) continue;
      x.fillStyle = s.kind === "uptrend" ? c.pos : c.neg;
      x.fillRect(X(s.i0) - cw / 2, 0, (s.i1 - s.i0 + 1) * cw, PH);
    }
    x.globalAlpha = 1;
  }
  for (const v of g.ticks) hline(Y(v), c.grid);

  // Khối lượng theo vùng điểm, từ mép trái để không che nến mới nhất
  if (daily && on.has("profile") && p.profile) {
    const { low, step, volumes } = p.profile;
    const max = Math.max(...volumes, 1);
    x.fillStyle = c.muted;
    volumes.forEach((v, i) => {
      const y1 = Y(low + step * (i + 1));
      x.globalAlpha = v === max ? 0.5 : 0.2;
      x.fillRect(0, y1 + 0.5, (v / max) * PW * (g.narrow ? 0.2 : 0.15), Math.max(1, Y(low + step * i) - y1 - 1));
    });
    x.globalAlpha = 1;
  }

  if (daily && on.has("bb")) {
    const pts = shown.filter((k) => k.src?.bb_up != null && k.src.bb_low != null);
    if (pts.length > 1) {
      x.beginPath();
      for (const k of pts) x.lineTo(X(k.x), Y(k.src!.bb_up!));
      for (const k of [...pts].reverse()) x.lineTo(X(k.x), Y(k.src!.bb_low!));
      x.closePath(); x.globalAlpha = 0.09; x.fillStyle = c.bb; x.fill(); x.globalAlpha = 1;
      curve(c.bb, 1, (k) => k.src?.bb_up, Y);
      curve(c.bb, 1, (k) => k.src?.bb_low, Y);
    }
  }
  if (g.kind === "5D") {
    shown.forEach((k, i) => {
      if (!i || shown[i - 1].day === k.day) return;
      x.strokeStyle = c.strong; x.lineWidth = 1; x.setLineDash([3, 4]);
      x.beginPath(); x.moveTo(X(k.x - 0.5), 0); x.lineTo(X(k.x - 0.5), PH); x.stroke(); x.setLineDash([]);
    });
  }

  const bw = Math.max(1, Math.min(16, cw * 0.66));
  if (line) curve(c.fg, 1.8, (k) => k.c, Y);
  else {
    for (const k of shown) {
      const cx = X(k.x);
      const y1 = Y(Math.max(k.o, k.c));
      const h = Math.max(1, Math.abs(Y(k.o) - Y(k.c)));
      x.fillStyle = x.strokeStyle = k.c >= k.o ? c.pos : c.neg;
      x.fillRect(Math.round(cx) - 0.5, Y(k.h), 1, Math.max(1, Y(k.l) - Y(k.h)));
      if (daily && !k.src && bw > 3) {      // nến tạm của phiên đang chạy: chỉ vẽ viền
        x.fillStyle = c.bg; x.fillRect(cx - bw / 2, y1, bw, h);
        x.lineWidth = 1.2; x.strokeRect(cx - bw / 2, y1, bw, h);
      } else x.fillRect(cx - bw / 2, y1, bw, h);
    }
  }
  if (daily) for (const id of MA_IDS) if (on.has(id)) curve(ma[id], id.startsWith("sma") ? 1.9 : 1.4, (k) => k.src?.[id], Y);

  // Cao nhất, thấp nhất của khoảng đang xem (1D đã có ở cột mốc giá)
  const extreme = (k: Candle, up: boolean) => {
    const cx = X(k.x);
    const y = Math.max(8, Math.min(PH - 8, Y(up ? k.h : k.l) + (up ? -9 : 9)));
    const flip = cx > PW - 140;
    x.strokeStyle = c.muted; x.lineWidth = 1;
    x.beginPath(); x.moveTo(cx, y + (up ? 6 : -6)); x.lineTo(cx + (flip ? -22 : 22), y); x.stroke();
    x.fillStyle = c.fg2; x.textAlign = flip ? "right" : "left";
    x.fillText(`${up ? "Cao nhất" : "Thấp nhất"} ${fmtPrice(up ? k.h : k.l)}`, cx + (flip ? -26 : 26), y);
    x.textAlign = "left";
  };
  if (g.kind !== "1D" && g.top && g.bottom) { extreme(g.top, true); extreme(g.bottom, false); }
  if (!daily && refIndex != null) hline(Y(refIndex), c.ref, [2, 3]);
  hline(Y(now), nowColor, [2, 3]);

  // Ô khối lượng, RSI, MACD
  for (const id of g.lanes) {
    const t = laneTop[id]!;
    const h0 = laneH - g.head;
    hline(t - 7, c.line);
    let text = "";
    if (id === "volume") {
      const max = Math.max(...shown.map((k) => k.v), 1);
      const y = (v: number) => t + laneH - (v / max) * (h0 - 4);
      x.globalAlpha = 0.55;
      for (const k of shown) { x.fillStyle = k.c >= k.o ? c.pos : c.neg; x.fillRect(X(k.x) - bw / 2, y(k.v), bw, t + laneH - y(k.v)); }
      x.globalAlpha = 1;
      if (daily) curve(c.signal, 1.4, (k) => k.src?.vma, (v) => Math.max(t + g.head, y(v)));
      text = `Khối lượng ${fmtVolume((hover?.k ?? shown.at(-1))?.v)}`;
    } else if (id === "rsi") {
      const y = rsiY(g);
      x.globalAlpha = 0.07; x.fillStyle = c.osc; x.fillRect(0, y(70), PW, y(30) - y(70)); x.globalAlpha = 1;
      hline(y(70), c.strong, [3, 4]); hline(y(30), c.strong, [3, 4]);
      curve(c.osc, 1.6, (k) => k.src?.rsi, y);
      text = `RSI ${d.osc_periods!.rsi}: ${fmtDec1((hover?.k.src ?? d.bars.at(-1))?.rsi)}`;
    } else {
      const max = Math.max(1, ...shown.flatMap((k) => [Math.abs(k.src?.macd ?? 0), Math.abs(k.src?.macd_signal ?? 0)]));
      const y = (v: number) => t + g.head + h0 / 2 - (v / max) * (h0 / 2 - 3);
      x.globalAlpha = 0.5;
      for (const k of shown) {
        const v = k.src?.macd_hist;
        if (v == null) continue;
        x.fillStyle = v >= 0 ? c.pos : c.neg;
        x.fillRect(X(k.x) - bw / 2, Math.min(y(0), y(v)), bw, Math.max(1, Math.abs(y(v) - y(0))));
      }
      x.globalAlpha = 1;
      curve(c.macd, 1.6, (k) => k.src?.macd, y);
      curve(c.signal, 1.3, (k) => k.src?.macd_signal, y);
      const s = hover?.k.src ?? d.bars.at(-1);
      text = `MACD ${fmtChange(s?.macd)}  Tín hiệu ${fmtChange(s?.macd_signal)}`;
    }
    if (g.narrow) {      // màn hẹp không có cột số bên phải: ghi trong ô
      x.fillStyle = c.fg2; x.fillText(text, 0, t + 4);
    }
  }

  // Trục thời gian
  x.textAlign = "center";
  let last = -99;
  const mark = (text: string, cx: number, gap: number, strong = false) => {
    const half = x.measureText(text).width / 2;
    if (cx - last < gap || cx + half > PW) return;
    if (strong) x.font = `600 ${small}`;
    x.fillStyle = strong ? c.fg : c.muted;
    x.fillText(text, Math.max(half, cx), timeY);
    x.font = small;
    last = cx;
  };
  if (p.slots) p.slots.forEach((t, i) => { if (/:[03]0$/.test(t)) mark(t, X(i), 54); });
  else if (g.kind === "5D") shown.forEach((k, i) => { if (!i || shown[i - 1].day !== k.day) mark(fmtDateShort(k.day), X(k.x), 54); });
  else {
    const span = g.b - g.a;
    shown.forEach((k, i) => {
      const prev = shown[i - 1];
      if (!prev || X(k.x) < 22) return;
      const year = prev.day.slice(0, 4) !== k.day.slice(0, 4);
      const month = prev.day.slice(5, 7) !== k.day.slice(5, 7);
      if (span > 900 ? year : span > 45 ? month : k.x % 5 === 0) mark(year ? k.day.slice(0, 4) : span > 45 ? `T${Number(k.day.slice(5, 7))}` : fmtDateShort(k.day), X(k.x), 58, year);
    });
  }
  x.restore();
  x.textAlign = "left";

  // Trục giá
  x.fillStyle = c.muted;
  for (const v of g.ticks) {
    const y = Y(v);
    if (Math.abs(y - Y(now)) > 16 && y > 8 && y < PH - 6) x.fillText(g.step >= 1 && Number.isInteger(g.step) ? fmtInt(v) : fmtPrice(v), PW + 8, y);
  }
  if (laneTop.rsi != null) for (const v of [70, 30]) x.fillText(String(v), PW + 8, rsiY(g)(v));
  if (laneTop.macd != null) x.fillText("0", PW + 8, laneTop.macd + g.head + (laneH - g.head) / 2);
  tag(Math.max(10, Math.min(PH - 10, Y(now))), fmtPrice(now), nowColor, c.bg);

  // Dải toàn lịch sử (thang log): vùng sáng là khoảng đang xem
  const { navY, navH, navW, NX, na, nb } = g;
  const cl = d.bars.map((b) => b.c);
  const nl = Math.log(Math.min(...cl));
  const nr = Math.log(Math.max(...cl)) - nl || 1;
  x.save();
  x.beginPath(); x.roundRect(0, navY, navW, navH, 6); x.clip();
  x.globalAlpha = 0.55; x.fillStyle = c.raised; x.fillRect(0, navY, navW, navH);
  x.globalAlpha = 0.28; x.fillStyle = c.muted; x.beginPath(); x.moveTo(0, navY + navH);
  const jump = Math.max(1, Math.floor(cl.length / navW));
  for (let i = 0; i < cl.length; i += jump) x.lineTo(NX(i), navY + 4 + (1 - (Math.log(cl[i]) - nl) / nr) * (navH - 10));
  x.lineTo(NX(cl.length - 1), navY + navH); x.fill();
  x.globalAlpha = 0.6; x.fillStyle = c.bg; x.fillRect(0, navY, na, navH); x.fillRect(nb, navY, navW - nb, navH);
  x.globalAlpha = 1; x.fillStyle = c.muted;
  let lastYear = -99;
  for (let i = 1; i < cl.length; i++) {
    if (d.bars[i].t.slice(0, 4) !== d.bars[i - 1].t.slice(0, 4) && NX(i) - lastYear > 36) {
      const [l, r] = [NX(i) - 3, NX(i) + 36];
      if ([na, nb].some((e) => e > l && e < r)) continue;      // tay nắm sẽ đè lên chữ
      x.fillText(d.bars[i].t.slice(0, 4), NX(i) + 3, navY + navH - 8); lastYear = NX(i); }
  }
  x.restore();
  x.strokeStyle = c.fg; x.lineWidth = 1.5; x.beginPath(); x.roundRect(na + 0.75, navY + 0.75, nb - na - 1.5, navH - 1.5, 6); x.stroke();
  x.fillStyle = c.fg;
  for (const e of [na, nb]) { x.beginPath(); x.roundRect(Math.max(0, Math.min(navW - 6, e - 3)), navY + navH / 2 - 10, 6, 20, 3); x.fill(); }

  if (measure) {
    const [x1, x2] = [X(measure.i), X(measure.j)];
    const [y1, y2] = [Y(measure.from), Y(measure.to)];
    const up = measure.to >= measure.from;
    const tone = up ? c.pos : c.neg;
    const box = [Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)] as const;
    x.save(); x.beginPath(); x.rect(0, 0, PW, PH); x.clip();
    x.globalAlpha = 0.14; x.fillStyle = tone; x.fillRect(...box); x.globalAlpha = 1; x.strokeStyle = tone; x.lineWidth = 1; x.strokeRect(...box);
    const text = `${fmtChange(measure.to - measure.from)} điểm (${fmtChangePct((measure.to / measure.from - 1) * 100)}), ${fmtInt(Math.abs(measure.j - measure.i))} ${daily ? "phiên" : "nến"}`;
    x.font = `600 13px ${p.font}`;
    const w = x.measureText(text).width + 20;
    const bx = Math.max(0, Math.min(PW - w, (x1 + x2) / 2 - w / 2));
    const by = Math.max(2, Math.min(PH - 28, up ? box[1] - 32 : box[1] + box[3] + 6));
    x.fillStyle = tone; x.beginPath(); x.roundRect(bx, by, w, 26, 6); x.fill();
    x.fillStyle = c.bg; x.fillText(text, bx + 10, by + 13);
    x.restore();
  } else if (hover) {
    const cx = Math.round(X(hover.k.x)) + 0.5;
    x.strokeStyle = c.muted; x.lineWidth = 1; x.setLineDash([3, 3]);
    x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, timeY - 14); x.stroke(); x.setLineDash([]);
    if (hover.y != null && hover.y < PH) { hline(hover.y, c.muted, [3, 3]); tag(Math.max(10, Math.min(PH - 10, hover.y)), fmtPrice(g.YI(hover.y)), c.fg, c.bg); }
    const text = hover.k.time ? `${hover.k.time} ${fmtDateShort(hover.k.day)}` : fmtDate(hover.k.day);
    const w = x.measureText(text).width + 14;
    const left = Math.max(0, Math.min(PW - w, cx - w / 2));
    x.fillStyle = c.fg; x.beginPath(); x.roundRect(left, timeY - 10, w, 20, 4); x.fill();
    x.fillStyle = c.bg; x.fillText(text, left + 7, timeY);
  }
}

/** Trục RSI trong ô: 10 tới 90 để đường không dính mép. */
const rsiY = (g: Layout) => (v: number) => g.laneTop.rsi! + g.laneH - ((v - 10) / 80) * (g.laneH - g.head);
