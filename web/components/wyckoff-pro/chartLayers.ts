// Các lớp vẽ trên biểu đồ của trang Phương pháp Wyckoff theo mockup Wyckoff Pro V4: dải pha ở đỉnh, vùng giá, vạch tô sáng, vùng xác
// nhận và bác bỏ, nét vẽ của người dùng, vùng Dự đoán bên phải nến cuối. Mỗi lớp là một primitive gắn một lần; đổi dữ liệu bằng `set`.
// Mọi nhãn trên vùng giá nằm ở một lớp (`PaneLabels`), mọi chữ trên hai trục ở `AxisLayer`: xếp chỗ lại ở mỗi lần vẽ theo tọa độ thật
// (lib/chartLabels.ts) nên đổi mã, khung, zoom, kéo, đổi cỡ đều không đè nhau.
import type {
  AutoscaleInfo, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, Logical, PrimitiveHoveredItem,
  PrimitivePaneViewZOrder, SeriesAttachedParameter, Time,
} from "lightweight-charts";
import { around, Board, dayMarks, priceTicks, stackTags, visibleMarks, zoneText, type Box } from "@/lib/chartLabels";
import { removeSpot } from "@/lib/drawRange";
import { fmtDateShort, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import type { VolumeMarkKind } from "@/lib/types";
import type { DrawKind } from "@/lib/drawings";

export const RIBBON_TOP = 7;
export const RIBBON_H = 23;
/** Mép dưới của dải pha: nến và nhãn sự kiện nằm dưới mốc này */
export const RIBBON_BOTTOM = RIBBON_TOP + RIBBON_H + 6;

type Draw = (ctx: CanvasRenderingContext2D, size: { width: number; height: number }, x: (i: number) => number | null, step: number) => void;

/** Lớp vẽ có dữ liệu thay được; `null` là không vẽ. */
abstract class Layer<S> implements ISeriesPrimitive<Time> {
  protected host: SeriesAttachedParameter<Time> | null = null;
  protected spec: S | null = null;
  protected views: IPrimitivePaneView[] = [];

  protected view(zOrder: PrimitivePaneViewZOrder, draw: Draw): IPrimitivePaneView {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const time = this.host?.chart.timeScale();
        if (!time || !this.spec) return;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save();
          draw(context, mediaSize, (i) => time.logicalToCoordinate(i as Logical), time.options().barSpacing);
          context.restore();
        });
      },
    };
    return { zOrder: () => zOrder, renderer: () => renderer };
  }

  protected y(price: number): number | null {
    return this.host?.series.priceToCoordinate(price) ?? null;
  }

  /** Trục giá thường là đường thẳng: giá `p` ở `y0 + p × k`. Null khi chưa có dữ liệu. */
  protected scale(): { y0: number; k: number } | null {
    const y0 = this.y(0), y1 = this.y(100);
    return y0 === null || y1 === null || y0 === y1 ? null : { y0, k: (y1 - y0) / 100 };
  }

  set(spec: S | null) {
    this.spec = spec;
    this.host?.requestUpdate();
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.host = param;
  }

  detached() {
    this.host = null;
  }

  paneViews() {
    return this.views;
  }
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, dash: number[] = []) {
  ctx.strokeStyle = color;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Gọi `spec` mỗi lần vùng giá được vẽ lại: ghi chú HTML (ChartNotes.tsx) đi cùng nến và kẻ đường nối vào canvas. */
export class NotesLayer extends Layer<(ctx: CanvasRenderingContext2D) => void> {
  constructor() {
    super();
    this.views = [this.view("normal", (ctx) => this.spec!(ctx))];
  }

  refresh() {
    this.host?.requestUpdate();
  }
}

export interface RibbonSpec {
  segments: { i0: number; i1: number; label: string; short: string; color: string }[];
  font: string;
  bg: string;
}

/** Dải pha A–E ở đỉnh vùng giá, vạch đứt ở ranh giới các pha. */
export class PhaseRibbon extends Layer<RibbonSpec> {
  constructor() {
    super();
    this.views = [
      this.view("bottom", (ctx, size, x, step) => {
        for (const s of this.spec!.segments) {
          const a = x(s.i0);
          if (a === null || a < 0 || a > size.width) continue;
          const at = Math.round(a - step / 2) + 0.5;
          ctx.globalAlpha = 0.33;
          line(ctx, at, RIBBON_TOP + RIBBON_H, at, size.height, s.color, [4, 5]);
        }
      }),
      this.view("normal", (ctx, size, x, step) => {
        const spec = this.spec!;
        ctx.fillStyle = spec.bg;
        ctx.fillRect(0, 0, size.width, RIBBON_TOP + RIBBON_H + 2);
        ctx.font = spec.font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const s of spec.segments) {
          const a = x(s.i0), b = x(s.i1);
          if (a === null || b === null) continue;
          const from = Math.max(a - step / 2, 0), to = Math.min(b + step / 2 - 3, size.width);
          const w = to - from;
          if (w < 2) continue;
          ctx.fillStyle = s.color;
          ctx.globalAlpha = 0.11;
          box(ctx, from, RIBBON_TOP, w, RIBBON_H, 4);
          ctx.globalAlpha = 1;
          const text = [s.label, s.short].find((t) => ctx.measureText(t).width + 8 <= w);
          if (text) ctx.fillText(text, from + w / 2, RIBBON_TOP + RIBBON_H / 2 + 0.5);
        }
      }),
    ];
  }
}

export interface ZoneSpec {
  i0: number;
  i1: number;
  support: number;
  resistance: number;
  fill: string;
  /** Độ đậm nền, 0–1 */
  shade: number;
  top: string;
  bottom: string;
  /** Giá đã thoát ở `i1`: khung đóng lại ở đó */
  exited: boolean;
}

/** Vùng giá: nền nhạt trong đoạn vùng giao dịch. Vùng còn hiệu lực thì hai biên kéo tới trục giá để đọc vị trí của giá hiện tại; đã thoát
 *  thì hai biên dừng ở phiên thoát. */
export class PriceZone extends Layer<ZoneSpec> {
  constructor() {
    super();
    this.views = [this.view("bottom", (ctx, size, x, step) => {
      const s = this.spec!;
      const a = x(s.i0), b = x(s.i1), top = this.y(s.resistance), bottom = this.y(s.support);
      if (a === null || b === null || top === null || bottom === null) return;
      const from = Math.max(a - step / 2, 0);
      ctx.fillStyle = s.fill;
      ctx.globalAlpha = s.shade;
      const end = Math.min(b + step / 2, size.width);
      if (end > from) ctx.fillRect(from, top, end - from, bottom - top);
      ctx.globalAlpha = 1;
      if (from >= size.width || (s.exited && end <= from)) return;
      const to = s.exited ? end : size.width, y0 = Math.round(top) + 0.5, y1 = Math.round(bottom) + 0.5;
      line(ctx, from, y0, to, y0, s.top, [5, 4]);
      line(ctx, from, y1, to, y1, s.bottom, [5, 4]);
      if (s.exited && end < size.width) line(ctx, Math.round(end) + 0.5, y0, Math.round(end) + 0.5, y1, s.top);
    })];
  }
}

export interface ProfileSpec {
  rows: { low: number; high: number; volume: number }[];
  /** Nến đầu được tính và mức giá nhiều khối lượng nhất */
  start: number; poc: number; valueLow: number; valueHigh: number;
  inside: string; outside: string; line: string;
}

const PROFILE_SHARE = 0.28;       // cột dài nhất chiếm chừng này bề ngang vùng nến

/** Volume Profile: cột ngang theo mức giá, mọc từ mép trái sang phải, nằm dưới nến; đường POC kẻ từ nến đầu được tính. */
export class ProfileBars extends Layer<ProfileSpec> {
  constructor() {
    super();
    this.views = [this.view("bottom", (ctx, size, x) => {
      const s = this.spec!;
      const most = Math.max(...s.rows.map((r) => r.volume));
      if (!most) return;
      for (const r of s.rows) {
        const top = this.y(r.high), bottom = this.y(r.low);
        if (top === null || bottom === null) continue;
        const w = (r.volume / most) * size.width * PROFILE_SHARE;
        const mid = (r.low + r.high) / 2;
        ctx.fillStyle = mid >= s.valueLow && mid <= s.valueHigh ? s.inside : s.outside;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(0, top + 0.5, w, Math.max(bottom - top - 1, 1));
      }
      ctx.globalAlpha = 0.9;
      const y = this.y(s.poc);
      if (y !== null) line(ctx, Math.max(x(s.start) ?? 0, 0), Math.round(y) + 0.5, size.width, Math.round(y) + 0.5, s.line, [6, 3]);
    })];
  }
}

/** Dải sáng ở phiên đang chọn từ Bản đồ sự kiện, Kiểm chứng lịch sử. */
export class FocusBand extends Layer<{ i: number; color: string; top: number }> {
  constructor() {
    super();
    this.views = [this.view("bottom", (ctx, size, x, step) => {
      const s = this.spec!;
      const px = x(s.i);
      if (px === null) return;
      const w = Math.max(step * 2, 8);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = 0.16;
      ctx.fillRect(px - w / 2, s.top, w, size.height - s.top);
    })];
  }
}

const BAND_START = 0.31;      // dải bắt đầu ở khoảng một phần ba bề ngang, chừa phần đầu cho nhãn sự kiện
const LABEL_H = 22;
const bandHeight = (paneHeight: number) => Math.max(7, paneHeight * 0.035);

/** Vùng xác nhận và vùng bác bỏ của kịch bản đang vẽ: dải mỏng quanh mốc giá, kéo tới trục giá. Nhãn của dải do `PaneLabels` vẽ. */
export class LevelBands extends Layer<{ bands: { price: number; color: string }[] }> {
  constructor() {
    super();
    this.views = [this.view("bottom", (ctx, size) => {
      const from = Math.round(size.width * BAND_START);
      const h = bandHeight(size.height);
      for (const b of this.spec!.bands) {
        const y = this.y(b.price);
        if (y === null) continue;
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.15;
        ctx.fillRect(from, y - h / 2, size.width - from, h);
        ctx.globalAlpha = 0.6;
        line(ctx, from, Math.round(y) + 0.5, size.width, Math.round(y) + 0.5, b.color, [2, 3]);
      }
    })];
  }
}

export interface PatternSpec { lines: { i: number; price: number; price2: number | null; color: string; dash: number[] }[] }

/** Mức giá của mẫu hình LTSR: đường mảnh từ phiên có mức tới trục giá, vùng đáy bán mạnh là dải nhạt. Nằm dưới nến. */
export class PatternLines extends Layer<PatternSpec> {
  constructor() {
    super();
    this.views = [this.view("bottom", (ctx, size, x) => {
      for (const s of this.spec!.lines) {
        const from = Math.max(x(s.i) ?? 0, 0), y = this.y(s.price), y2 = s.price2 === null ? null : this.y(s.price2);
        if (y === null || from >= size.width) continue;
        if (y2 !== null) {
          ctx.fillStyle = s.color;
          ctx.globalAlpha = 0.12;
          ctx.fillRect(from, Math.min(y, y2), size.width - from, Math.max(Math.abs(y - y2), 2));
          ctx.globalAlpha = 1;
          continue;
        }
        // Đoạn mờ nối từ chỗ đặt nhãn tới phiên bắt đầu có mức
        const label = size.width * BAND_START, py = Math.round(y) + 0.5;
        ctx.globalAlpha = 0.3;
        if (label < from) line(ctx, label, py, from, py, s.color, [1, 4]);
        ctx.globalAlpha = 0.75;
        line(ctx, from, Math.round(y) + 0.5, size.width, Math.round(y) + 0.5, s.color, s.dash);
        ctx.globalAlpha = 1;
      }
    })];
  }
}

export interface DrawAt { i: number; price: number }
export interface DrawingsSpec {
  /** `on`: khung đang chọn, có nút kéo ở bốn góc */
  items: { kind: DrawKind; a: DrawAt; b: DrawAt | null; on: boolean }[];
  /** Nét đang vẽ dở: đã có điểm đầu */
  pending: { kind: DrawKind; a: DrawAt } | null;
  line: string;
  ruler: string;
  point: string;
  bg: string;
  surface: string;
  font: string;
  /** "phiên" hoặc "tuần", cho nhãn của thước đo */
  unit: string;
}

/** Nét vẽ của người dùng: đường ngang, đường xu hướng, thước đo biến động, khung Trading Range (viền liền, khác viền nét đứt của vùng giá hệ thống). */
export class DrawingLayer extends Layer<DrawingsSpec> {
  private preview: DrawAt | null = null;
  /** Khung Trading Range không vẽ lên dải pha: mép dưới của dải khi đang hiện */
  top = 0;
  /** Gọi ở mỗi lần vẽ với khung đang chọn, để nút xóa đi theo */
  private follow: ((rect: Box | null, size: { width: number; height: number }) => void) | null = null;

  constructor() {
    super();
    this.views = [this.view("top", (ctx, size, x, step) => {
      const s = this.spec!;
      const at = (p: DrawAt) => {
        const px = x(p.i), py = this.y(p.price);
        return px === null || py === null ? null : { x: px, y: py };
      };
      ctx.font = s.font;
      ctx.textBaseline = "middle";
      ctx.lineCap = "round";
      const dot = (p: { x: number; y: number }, color: string, r: number) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      const segment = (kind: DrawKind, a: DrawAt, b: DrawAt, dash: number[]) => {
        const p = at(a), q = at(b);
        if (!p || !q) return;
        const color = kind === "ruler" ? s.ruler : s.line;
        ctx.lineWidth = 2;
        line(ctx, p.x, p.y, q.x, q.y, color, dash);
        for (const end of [p, q]) dot(end, color, 3);
        if (kind !== "ruler") return;
        const text = `${fmtPct2((b.price / a.price - 1) * 100)} · ${fmtInt(Math.abs(b.i - a.i))} ${s.unit}`;
        const w = ctx.measureText(text).width + 16;
        const l = Math.min(Math.max((p.x + q.x) / 2 - w / 2, 2), size.width - w - 2), t = Math.max((p.y + q.y) / 2 - 30, RIBBON_BOTTOM);
        ctx.fillStyle = s.bg;
        box(ctx, l, t, w, LABEL_H, 4);
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.fillText(text, l + w / 2, t + LABEL_H / 2 + 0.5);
      };
      const frame = (a: DrawAt, b: DrawAt, on: boolean, dash: number[]): Box | null => {
        const p = at(a), q = at(b);
        if (!p || !q) return null;
        const r = { l: Math.min(p.x, q.x) - step / 2, r: Math.max(p.x, q.x) + step / 2, t: Math.min(p.y, q.y), b: Math.max(p.y, q.y) };
        ctx.fillStyle = ctx.strokeStyle = s.point;
        ctx.globalAlpha = 0.1;
        ctx.fillRect(r.l, r.t, r.r - r.l, r.b - r.t);
        ctx.globalAlpha = 1;
        ctx.lineWidth = on ? 2 : 1.5;
        ctx.setLineDash(dash);
        ctx.strokeRect(r.l, r.t, r.r - r.l, r.b - r.t);
        ctx.setLineDash([]);
        return r;
      };
      const clipped = <T>(draw: () => T): T => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, this.top, size.width, size.height - this.top);
        ctx.clip();
        const out = draw();
        ctx.restore();
        return out;
      };
      const handles = (r: Box) => {
        ctx.lineWidth = 2;
        for (const [cx, cy] of [[r.l, r.t], [r.r, r.t], [r.l, r.b], [r.r, r.b]]) {
          dot({ x: cx, y: cy }, s.surface, 5);
          ctx.strokeStyle = s.point;
          ctx.stroke();
        }
      };
      let chosen: Box | null = null;
      for (const d of s.items) {
        if (d.kind === "range") {
          const { a, b, on } = d;
          const r = b && clipped(() => {
            const at = frame(a, b, on, []);
            if (at && on) handles(at);
            return at;
          });
          if (on) chosen = r;
          continue;
        }
        if (d.kind !== "hline") {
          if (d.b) segment(d.kind, d.a, d.b, []);
          continue;
        }
        const y = this.y(d.a.price);
        if (y === null) continue;
        ctx.lineWidth = 1.6;
        line(ctx, 0, y, size.width, y, s.line);
      }
      this.follow?.(chosen, size);
      if (!s.pending) return;
      const { a, kind } = s.pending, end = this.preview;
      if (end && kind === "range") clipped(() => frame(a, end, true, [5, 4]));
      else if (this.preview) segment(s.pending.kind, s.pending.a, this.preview, [5, 4]);
      const p = at(s.pending.a);
      if (p) dot(p, s.point, 4);
    })];
  }

  set(spec: DrawingsSpec | null) {
    if (!spec?.pending) this.preview = null;
    super.set(spec);
  }

  onFollow(fn: ((rect: Box | null, size: { width: number; height: number }) => void) | null) {
    this.follow = fn;
  }

  /** Điểm cuối tạm theo con trỏ khi đã chọn điểm đầu. */
  setPreview(at: DrawAt | null) {
    if (!this.spec?.pending || (at === null && this.preview === null)) return;
    this.preview = at;
    this.host?.requestUpdate();
  }
}

export interface ForecastSpec {
  start: number;       // nến có giá đóng cửa làm điểm bắt đầu
  last: number;        // nến cuối đang vẽ (gồm nến trực tiếp)
  bars: number;        // bề rộng vùng Dự đoán, tính bằng số nến
  paths: { label: string; short: string; values: number[]; color: string; up: boolean }[];
  gold: string;
  soft: string;
  surface: string;
  font: string;
  axisFont: string;    // chữ của trục ngày
  weekly: boolean;
}

/** Nhìn dài hơn một năm, hoặc khung tuần, thì ngày kèm năm. */
const dayMode = (weekly: boolean, width: number, step: number) => (weekly || width / step > YEAR_BARS ? "1W" : "1D");
/** Bề ngang một ngày trên trục, với font đang đặt. */
const dayWidth = (ctx: CanvasRenderingContext2D, mode: "1D" | "1W") => ctx.measureText(mode === "1W" ? "00/00/00" : "00/00").width;

/** Chỗ của chữ "Giả định" trên trục ngày; vùng Dự đoán quá hẹp (điện thoại) thì null, khi đó dải phía trên ghi GIẢ ĐỊNH. */
function assumedSpot(ctx: CanvasRenderingContext2D, s: Pick<ForecastSpec, "bars" | "axisFont" | "weekly">, xLast: number, step: number, width: number) {
  ctx.font = s.axisFont;
  const day = dayWidth(ctx, dayMode(s.weekly, width, step)), cut = forecastCut(xLast, step);
  return zoneText(cut, Math.min(cut + s.bars * step, width), ctx.measureText("Giả định").width, xLast - day / 2 >= 2 ? xLast + day / 2 : null);
}

/** Đường minh họa trên màn hình: bắt đầu đúng ở nến có giá đóng cửa làm điểm đầu, phần còn lại nằm trong vùng Dự đoán. */
function pathPoints(s: ForecastSpec, values: number[], x: (i: number) => number | null, y: (price: number) => number | null, step: number): { x: number; y: number }[] | null {
  const x0 = x(s.start), last = x(s.last);
  if (x0 === null || last === null) return null;
  const cut = forecastCut(last, step), w = s.bars * step;
  const out = values.map((v, k) => ({ x: k ? cut + (w * 0.92 * k) / (values.length - 1) : x0, y: y(v) }));
  return out.some((p) => p.y === null) ? null : (out as { x: number; y: number }[]);
}

/** Mép trái vùng Dự đoán, cách nến cuối gần một nến. */
export const forecastCut = (xLast: number, step: number) => xLast + step * 0.9;

/** Vùng Dự đoán bên phải nến cuối: nền vàng nhạt, đường minh họa nét đứt. Các điểm do server tính theo mốc giá
 *  (`pro.scenarios[].path`), không phải dự báo. */
export class ForecastZone extends Layer<ForecastSpec> {
  constructor(private readonly part: "price" | "volume") {
    super();
    const span = (x: number | null, step: number, width: number) => {
      if (x === null) return null;
      const cut = forecastCut(x, step);
      return cut >= width ? null : { cut, w: this.spec!.bars * step };
    };
    const bottom = this.view("bottom", (ctx, size, x, step) => {
      const s = this.spec!;
      const z = span(x(s.last), step, size.width);
      if (!z) return;
      ctx.fillStyle = s.gold;
      ctx.globalAlpha = 0.05;
      ctx.fillRect(z.cut, 0, size.width - z.cut, size.height);
      ctx.globalAlpha = 0.7;
      const at = Math.round(z.cut) + 0.5;
      line(ctx, at, part === "price" ? RIBBON_TOP : 0, at, size.height, s.gold, [3, 5]);
    });
    const top = this.view("normal", (ctx, size, x, step) => {
      const s = this.spec!;
      const z = span(x(s.last), step, size.width);
      if (!z) return;
      const name = assumedSpot(ctx, s, x(s.last)!, step, size.width) ? "DỰ ĐOÁN" : "GIẢ ĐỊNH";
      ctx.font = s.font;
      ctx.textBaseline = "middle";
      const w = Math.min(z.w, size.width - z.cut) - 6;
      if (w > 10) {
        ctx.fillStyle = s.soft;
        box(ctx, z.cut + 3, RIBBON_TOP, w, RIBBON_H, 4);
        ctx.fillStyle = s.gold;
        ctx.textAlign = "center";
        if (ctx.measureText(name).width + 8 <= w) ctx.fillText(name, z.cut + 3 + w / 2, RIBBON_TOP + RIBBON_H / 2 + 0.5);
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const p of s.paths) {
        const pts = pathPoints(s, p.values, x, (v) => this.y(v), step);
        if (!pts) continue;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        const end = pts[pts.length - 1];
        ring(ctx, end.x, end.y, p.color, s.surface);
      }
      const x0 = x(s.start), y0 = this.y(s.paths[0]?.values[0] ?? 0);
      if (x0 !== null && y0 !== null && s.paths.length) ring(ctx, x0, y0, s.gold, s.surface);
    });
    this.views = part === "price" ? [bottom, top] : [bottom];
  }

  autoscaleInfo(from: Logical, to: Logical): AutoscaleInfo | null {
    const s = this.spec;
    if (this.part !== "price" || !s?.paths.length || to < s.last || from > s.last + s.bars) return null;
    const v = s.paths.flatMap((p) => p.values);
    return { priceRange: { minValue: Math.min(...v), maxValue: Math.max(...v) } };
  }
}

/** Chữ không có khung: viền màu nền để đường giá ngang chạy qua không gạch lên chữ. */
function haloText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, surface: string) {
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = surface;
  ctx.strokeText(text, x, y);
  ctx.lineWidth = 1;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, fill: string) {
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** Tên pane khối lượng: "Khối lượng" và nhãn của đường trung bình. */
export class VolumeTitle extends Layer<{ avg: string; font: string; fg: string; gold: string }> {
  constructor() {
    super();
    this.views = [this.view("top", (ctx) => {
      const s = this.spec!;
      ctx.textBaseline = "middle";
      ctx.font = `600 12px ${s.font}`;
      ctx.fillStyle = s.fg;
      ctx.fillText("Khối lượng", 6, 13);
      const w = ctx.measureText("Khối lượng").width;
      ctx.font = `500 11px ${s.font}`;
      ctx.fillStyle = s.gold;
      ctx.fillText(s.avg, 6 + w + 18, 13);
    })];
  }
}

export interface VolumeMarkSpec {
  marks: { i: number; kind: VolumeMarkKind; volume: number; color: string }[];
  /** Viền quanh ký hiệu cho rõ trên nền cột và đường trung bình */
  halo: string;
}

const MARK_GAP = 8;           // tâm ký hiệu cách đỉnh cột
const MARK_HIT = 7;           // quanh ký hiệu nhận chuột rộng chừng này về mỗi bên; phần cột bên dưới chỉ rộng bằng một nến

/** Hình ký hiệu quanh (x, y), bán kính r: tam giác lên, xuống, thoi, vuông, hai vạch ngang. */
function markPath(ctx: CanvasRenderingContext2D, kind: VolumeMarkKind, x: number, y: number, r: number) {
  ctx.beginPath();
  if (kind === "effort") {
    const h = r * 0.55;
    ctx.rect(x - r, y - r * 0.8, r * 2, h);
    ctx.rect(x - r, y + r * 0.8 - h, r * 2, h);
    return;
  }
  const s = r * 0.85;
  const points = kind === "surge" ? [[0, -r], [r, s], [-r, s]] : kind === "selloff" ? [[0, r], [r, -s], [-r, -s]]
    : kind === "buying_climax" ? [[0, -r], [r, 0], [0, r], [-r, 0]] : [[-s, -s], [s, -s], [s, s], [-s, s]];
  points.forEach(([dx, dy], k) => (k ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
  ctx.closePath();
}

/** Ký hiệu trên đầu cột khối lượng; trỏ vào ký hiệu hoặc cột bên dưới thì ProChart mở ô giải thích. */
export class VolumeMarks extends Layer<VolumeMarkSpec> {
  /** Ký hiệu kèm cột của nó ở lần vẽ gần nhất, `id` là vị trí nến */
  hits: (Box & { id: number; half: number; foot: number })[] = [];
  /** Nến đang khớp vẽ đè lên một nến đã đóng: không ghi ký hiệu của nến cũ lên đó */
  private hidden: number | null = null;

  constructor(private readonly interactive: () => boolean) {
    super();
    this.views = [this.view("top", (ctx, size, x, step) => {
      this.hits = [];
      const s = this.spec!;
      const r = Math.max(3.5, Math.min(5, step * 0.6)), wide = Math.max(MARK_HIT, step / 2);
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.strokeStyle = s.halo;
      for (const m of s.marks) {
        const cx = x(m.i), top = this.y(m.volume);
        if (m.i === this.hidden || cx === null || top === null || cx < -wide || cx > size.width + wide) continue;
        const cy = Math.max(top - MARK_GAP, r + 1);
        markPath(ctx, m.kind, cx, cy, r);
        ctx.stroke();
        ctx.fillStyle = m.color;
        ctx.fill();
        this.hits.push({ id: m.i, l: cx - wide, r: cx + wide, t: cy - r - 3, b: size.height, half: step / 2, foot: cy + r + 3 });
      }
    })];
  }

  hide(i: number | null) {
    if (i === this.hidden) return;
    this.hidden = i;
    this.host?.requestUpdate();
  }

  /** Ký hiệu gần chỗ trỏ nhất trong `reach` px quanh ký hiệu hoặc cột của nó. */
  nearest(x: number, y: number, reach: number): number | null {
    let best: { id: number; far: number } | null = null;
    for (const h of this.hits) {
      const far = Math.abs(x - (h.l + h.r) / 2);
      const wide = y <= h.foot + reach ? (h.r - h.l) / 2 : h.half;
      if (far <= wide + reach && y >= h.t - reach && (!best || far < best.far)) best = { id: h.id, far };
    }
    return best?.id ?? null;
  }

  hitTest(x: number, y: number): PrimitiveHoveredItem | null {
    const id = this.interactive() ? this.nearest(x, y, 0) : null;
    return id === null ? null : { externalId: `volume:${id}`, zOrder: "top", cursorStyle: "help" };
  }
}

export interface LaneSpec {
  /** Tên làn và số của nến đang xem, vẽ ở góc trên bên trái */
  title: { text: string; color: string; strong?: boolean }[];
  /** Mốc ngang, ghi chữ ở trục phải */
  ticks: { value: number; text: string }[];
  line: string;
  dash: number[];
  /** Nền nhạt giữa hai mốc */
  band: { from: number; to: number; color: string } | null;
  font: string;
  axisFont: string;
  ink: string;
}

/** Khung của làn RSI, MACD: mốc ngang, dải nền, tên kèm số. Đường và cột do thư viện vẽ. */
export class LaneFrame extends Layer<LaneSpec> {
  private readonly axis: IPrimitivePaneView[];

  constructor() {
    super();
    this.views = [this.view("bottom", (ctx, size) => {
      const s = this.spec!;
      const from = s.band && this.y(s.band.from), to = s.band && this.y(s.band.to);
      if (s.band && from !== null && to !== null) {
        ctx.fillStyle = s.band.color;
        ctx.globalAlpha = 0.09;
        ctx.fillRect(0, to, size.width, from - to);
        ctx.globalAlpha = 1;
      }
      for (const t of s.ticks) {
        const y = this.y(t.value);
        if (y !== null) line(ctx, 0, Math.round(y) + 0.5, size.width, Math.round(y) + 0.5, s.line, s.dash);
      }
    }), this.view("top", (ctx) => {
      const s = this.spec!;
      ctx.textBaseline = "middle";
      let at = 6;
      for (const p of s.title) {
        ctx.font = `${p.strong ? 600 : 500} 12px ${s.font}`;
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, at, 12);
        at += ctx.measureText(p.text).width + 10;
      }
    })];
    this.axis = [this.view("normal", (ctx, size) => {
      const s = this.spec!;
      ctx.font = s.axisFont;
      ctx.textBaseline = "middle";
      ctx.fillStyle = s.ink;
      for (const t of s.ticks) {
        const y = this.y(t.value);
        if (y !== null) ctx.fillText(t.text, 10, Math.min(Math.max(y, 7), size.height - 7) + 0.5);
      }
    })];
  }

  priceAxisPaneViews() {
    return this.axis;
  }
}

// Nhãn trên vùng giá

export interface EventMark { id: number; i: number; label: string; above: boolean; current: boolean; color: string }
export interface LabelsSpec {
  /** Nến đang vẽ: nhãn tránh nến */
  bars: { o: number; h: number; l: number; c: number }[];
  events: EventMark[];
  /** Mức xác nhận, bác bỏ, mức của mẫu hình LTSR; `texts` từ dài tới ngắn, `tag: false` là không có thẻ trên trục giá */
  levels: { price: number; texts: string[]; color: string; tag?: boolean }[];
  forecast: ForecastSpec | null;
  /** Giá của các đường ngang người dùng kẻ */
  lines: { prices: number[]; color: string };
  /** Ngày thoát của khung vùng giá đã đóng; `texts` từ dài tới ngắn */
  exit: { i: number; support: number; resistance: number; texts: string[]; color: string } | null;
  /** Khung Trading Range người dùng vẽ; `texts` từ dài tới ngắn */
  ranges: { from: number; to: number; low: number; high: number; on: boolean; texts: string[] }[];
  rangeColor: string;
  /** Mép trên cho nhãn: có dải pha thì nằm dưới dải */
  top: number;
  family: string;
  bg: string;
  surface: string;
  border: string;
}

const CHIP_H = 21;
const CHIP_MIN_W = 34;
const CHIP_GAP = 13;          // từ râu nến tới nhãn
const CHIP_REACH = 100;       // đường dẫn dài nhất từ nến tới nhãn
const DENSE_BARS = 170;       // nhìn rộng hơn thì sự kiện cũ chỉ còn chấm
const HIT_PAD = 4;            // vùng nhận chuột rộng hơn nhãn
const LOW_PANE = 160;         // vùng giá thấp hơn thì không đủ chỗ cho cả nhãn sự kiện lẫn nhãn mức giá
const LEVEL_MIN_WIDTH = 330;  // vùng giá hẹp hơn thì mức xác nhận, bác bỏ chỉ có thẻ trên trục

interface PlacedChip extends Box { e: EventMark; cx: number; from: { x: number; y: number }; up: boolean }

/** Mọi nhãn trên vùng giá, xếp theo thứ tự quan trọng: ngày thoát của khung vùng giá, số của khung người dùng vẽ, mức xác nhận và bác bỏ, sự kiện của cấu trúc hiện tại, tên đường minh họa, đường ngang
 *  tự kẻ, sự kiện cũ. Nhãn tránh nến và tránh nhau; sự kiện hết chỗ thì còn chấm (vẫn mở được chú thích), nhãn khác hết chỗ thì bỏ vì
 *  thẻ trên trục giá đã ghi mức. Trỏ hoặc chạm vào nhãn sự kiện thì biểu đồ báo `event:<id>` (`hitTest`). */
export class PaneLabels extends Layer<LabelsSpec> {
  /** Cỡ thật của hàng nút cạnh khung đang chọn, nhãn chừa chỗ này; màn hình hẹp thì bằng 0 (nút ở dưới biểu đồ) */
  private tools: (() => { w: number; h: number }) | null = null;
  onTools(fn: (() => { w: number; h: number }) | null) {
    this.tools = fn;
  }

  /** Vị trí nhãn, chấm sự kiện ở lần vẽ gần nhất */
  hits: (Box & { id: number })[] = [];
  /** Tắt khi đang vẽ: bấm vào nhãn là đặt điểm, không mở chú thích */
  interactive = true;

  constructor() {
    super();
    this.views = [this.view("normal", (ctx, size, x, step) => {
      this.hits = [];
      const s = this.spec!;
      const scale = this.scale(), x0 = x(0);
      if (!scale || x0 === null || size.height < 60) return;
      const board = new Board({ l: 2, r: size.width - 2, t: s.top, b: size.height - 3 }, { bars: s.bars, x0, step, ...scale });
      const at = (price: number) => scale.y0 + price * scale.k;
      const f = s.forecast;
      const paths = f ? f.paths.map((p) => ({ p, pts: pathPoints(f, p.values, x, at, step) })) : [];
      const cut = f ? Math.min(forecastCut(x0 + f.last * step, step), size.width) : size.width;
      // Đường minh họa cũng là vật cản: rải khung nhỏ dọc theo đường
      for (const { pts } of paths) {
        for (let k = 1; pts && k < pts.length; k++) board.addLine(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y);
      }
      ctx.textBaseline = "middle";
      ctx.lineWidth = 1;
      const main = s.events.filter((e) => e.current), old = s.events.filter((e) => !e.current);
      // Vùng giá thấp: sự kiện của cấu trúc hiện tại xếp trước, vì mức xác nhận, bác bỏ còn có thẻ trên trục
      const low = size.height < LOW_PANE;
      this.drawExit(ctx, board, s, x, at, step, size.width);
      this.drawRanges(ctx, board, s, x, at, step, size);
      if (!low) this.drawLevels(ctx, board, s, at, cut, size);
      const chips = this.placeChips(ctx, board, s, main, x, at, size.width, step, false);
      if (low) this.drawLevels(ctx, board, s, at, cut, size);
      this.drawPathNames(ctx, board, s, paths, cut, size.width);
      this.drawLineNames(ctx, board, s, at);
      chips.push(...this.placeChips(ctx, board, s, old, x, at, size.width, step, size.width / step > DENSE_BARS));
      this.drawChips(ctx, s, chips);
    })];
  }

  /** Nhãn ngày thoát cạnh mép phải của khung: bên phải, dưới biên trên; hết chỗ thì trên hoặc dưới khung. */
  private drawExit(ctx: CanvasRenderingContext2D, board: Board, s: LabelsSpec, x: (i: number) => number | null, at: (price: number) => number, step: number, width: number) {
    const e = s.exit, b = e && x(e.i);
    if (!e || b === null || b < 0 || b > width) return;
    const edge = b + step / 2, top = at(e.resistance), bottom = at(e.support);
    ctx.font = `600 12px ${s.family}`;
    ctx.textAlign = "center";
    for (const text of e.texts) {
      const w = ctx.measureText(text).width + 14, max = board.area.r - w;
      const beside = edge + 6 <= max ? [top + 4, top + 28].filter((t) => t + LABEL_H <= Math.max(bottom, top + 4 + LABEL_H)).map((t) => ({ l: edge + 6, t })) : [];
      const outside = [top - LABEL_H - 4, top - LABEL_H - 24, bottom + 4, bottom + 24].flatMap((t) => around(edge - w / 2, board.area.l, max, 24).slice(0, 5).map((l) => ({ l, t })));
      const spot = board.place([...beside, ...outside].map(({ l, t }) => ({ l, r: l + w, t, b: t + LABEL_H })));
      if (!spot) continue;
      this.outlined(ctx, spot, text, s.surface, s.border, e.color);
      return;
    }
  }

  private outlined(ctx: CanvasRenderingContext2D, at: Box, text: string, surface: string, border: string, ink: string) {
    const w = at.r - at.l;
    ctx.fillStyle = surface;
    box(ctx, at.l, at.t, w, LABEL_H, 4);
    ctx.strokeStyle = border;
    ctx.beginPath();
    ctx.roundRect(at.l + 0.5, at.t + 0.5, w - 1, LABEL_H - 1, 4);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText(text, at.l + w / 2, at.t + LABEL_H / 2 + 0.5);
  }

  /** Hai biên, chiều cao, số phiên của khung người dùng vẽ: dưới hoặc trên khung, từ mép trái; khung đang chọn, rồi khung mới nhất xếp trước. Khung đang chọn luôn có số: hết chỗ thì cho nằm trên nến, rồi trong khung. */
  private drawRanges(ctx: CanvasRenderingContext2D, board: Board, s: LabelsSpec, x: (i: number) => number | null, at: (price: number) => number, step: number, size: { width: number; height: number }) {
    ctx.font = `600 12px ${s.family}`;
    ctx.textAlign = "center";
    for (const g of s.ranges.toReversed().sort((p, q) => Number(q.on) - Number(p.on))) {
      const a = x(g.from), b = x(g.to);
      if (a === null || b === null || b < 0 || a > size.width) continue;
      const top = at(g.high), bottom = at(g.low);
      const tools = g.on ? this.tools?.() : null;
      if (tools && tools.w > 0) {
        const p = removeSpot({ l: a - step / 2, r: b + step / 2, t: top, b: bottom }, size, tools.w, tools.h, s.top);
        board.add({ l: p.x, r: p.x + tools.w, t: p.y, b: p.y + tools.h });
      }
      for (const text of g.texts) {
        const w = ctx.measureText(text).width + 14;
        const ls = around(Math.max(a - step / 2, board.area.l), board.area.l, board.area.r - w, 24).slice(0, 7);
        const spots = [bottom + 7, top - LABEL_H - 7, bottom + 29, top - LABEL_H - 29].flatMap((t) => ls.map((l) => ({ l, r: l + w, t, b: t + LABEL_H })));
        let spot = board.place(spots);
        if (!spot && g.on && text === g.texts.at(-1)) {
          const l = Math.max(a - step / 2, board.area.l) + 8, t = Math.max(bottom - LABEL_H - 3, board.area.t);
          spot = [...spots, { l, r: l + w, t, b: t + LABEL_H }].find((v) => board.free(v, null)) ?? null;
          if (spot) board.add(spot);
        }
        if (!spot) continue;
        this.outlined(ctx, spot, text, s.surface, s.rangeColor, s.rangeColor);
        break;
      }
    }
  }

  private drawLevels(ctx: CanvasRenderingContext2D, board: Board, s: LabelsSpec, at: (price: number) => number, cut: number, size: { width: number; height: number }) {
    if (size.width < LEVEL_MIN_WIDTH) return;
    ctx.font = `600 12px ${s.family}`;
    ctx.textAlign = "center";
    const gap = bandHeight(size.height) / 2 + 4;
    for (const v of s.levels) {
      const y = at(v.price);
      // Hộp của mức này không phủ lên đường của mức khác: đè lên thì dễ đọc nhầm là nhãn của mức kia. Hết chỗ thì còn thẻ trên trục giá
      const tops = [y + gap, y - gap - LABEL_H].filter((t) => s.levels.every((o) => o === v || at(o.price) < t - 1 || at(o.price) > t + LABEL_H + 1));
      for (const text of v.texts) {
        const w = ctx.measureText(text).width + 20;
        const xs = around(size.width * BAND_START, 4, cut - w - 6, 22);
        const spot = board.place(xs.flatMap((l) => tops.map((t) => ({ l, r: l + w, t, b: t + LABEL_H }))));
        if (!spot) continue;
        ctx.fillStyle = s.surface;
        box(ctx, spot.l, spot.t, w, LABEL_H, 4);
        ctx.fillStyle = v.color;
        ctx.globalAlpha = 0.2;
        box(ctx, spot.l, spot.t, w, LABEL_H, 4);
        ctx.globalAlpha = 1;
        ctx.fillText(text, spot.l + w / 2, spot.t + LABEL_H / 2 + 0.5);
        break;
      }
    }
  }

  private drawPathNames(ctx: CanvasRenderingContext2D, board: Board, s: LabelsSpec, paths: { p: ForecastSpec["paths"][number]; pts: { x: number; y: number }[] | null }[], cut: number, width: number) {
    ctx.font = `600 12px ${s.family}`;
    ctx.textAlign = "left";
    const h = 16;
    for (const { p, pts } of paths) {
      if (!pts) continue;
      // Đường bị khung nhìn cắt thì nhãn nằm ở chỗ cuối còn thấy
      const end = pts.findLast((q) => q.x <= width - 4) ?? pts[0];
      if (end.x < cut) continue;
      for (const text of [p.label, p.short]) {
        const w = ctx.measureText(text).width;
        const right = Math.min(end.x + 6, width - 4);
        const above = [end.y - 9 - h, end.y - 20 - h, end.y - 32 - h], below = [end.y + 9, end.y + 20, end.y + 32];
        const ys = p.up ? [...above, ...below] : [...below, ...above];
        const spot = board.place(ys.flatMap((t) => around(right - w, cut + 5, right - w, 10).map((l) => ({ l, r: l + w, t, b: t + h }))), ["body"]);
        if (!spot) continue;
        haloText(ctx, text, spot.l, spot.t + h / 2 + 0.5, p.color, s.surface);
        break;
      }
    }
  }

  private drawLineNames(ctx: CanvasRenderingContext2D, board: Board, s: LabelsSpec, at: (price: number) => number) {
    ctx.font = `600 12px ${s.family}`;
    ctx.textAlign = "left";
    const h = 16;
    for (const price of new Set(s.lines.prices)) {
      const y = at(price), text = fmtPrice(price), w = ctx.measureText(text).width + 6;
      const spot = board.place(around(6, 6, board.area.r - w, 40).flatMap((l) => [y - h - 3, y + 4].map((t) => ({ l, r: l + w, t, b: t + h }))));
      if (!spot) continue;
      haloText(ctx, text, spot.l + 3, spot.t + h / 2 + 0.5, s.lines.color, s.surface);
    }
  }

  /** Đặt chỗ cho nhãn sự kiện, mới nhất trước. Hết chỗ (hoặc `dotsOnly`) thì vẽ chấm tại nến. */
  private placeChips(ctx: CanvasRenderingContext2D, board: Board, s: LabelsSpec, events: EventMark[], x: (i: number) => number | null, at: (price: number) => number, width: number, step: number, dotsOnly: boolean): PlacedChip[] {
    ctx.font = `700 12px ${s.family}`;
    const out: PlacedChip[] = [];
    for (const e of [...events].sort((a, b) => b.i - a.i)) {
      const px = x(e.i), bar = s.bars[e.i];
      if (px === null || !bar || px < -step || px > width + step) continue;
      const high = at(bar.h), low = at(bar.l);
      const w = Math.max(CHIP_MIN_W, ctx.measureText(e.label).width + 14);
      // Nhãn của đỉnh chỉ nằm trên nến, của đáy chỉ nằm dưới: đặt ngược phía thì AR trông như một đáy. Chỗ gần trước, rồi mới dạt xa sang bên
      const up = e.above, from = { x: px, y: up ? high - 1 : low + 1 };
      const spots = [[0, -20, 20, -40, 40], [-60, 60, -80, 80]].flatMap((shifts) => {
        const list: PlacedChip[] = [];
        for (let far = CHIP_GAP; far <= CHIP_REACH; far += 8) {
          const t = up ? high - far - CHIP_H : low + far;
          for (const shift of shifts) {
            const cx = Math.min(Math.max(px + shift, w / 2 + 2), width - w / 2 - 2);
            list.push({ l: cx - w / 2, r: cx + w / 2, t, b: t + CHIP_H, e, cx, up, from });
          }
        }
        return list;
      });
      const spot = dotsOnly ? null : board.place(spots.filter((c) => !board.crosses(from.x, from.y, c.cx, up ? c.b : c.t)));
      if (spot) {
        board.addLine(from.x, from.y, spot.cx, up ? spot.b : spot.t);
        out.push(spot);
        this.hits.push({ id: e.id, l: spot.l, r: spot.r, t: spot.t, b: spot.b });
        continue;
      }
      if (px < 0 || px > width) continue;
      // Sát mép thì lùi vào vài px cho chấm tròn đủ: bỏ chấm thì sự kiện không còn cách nào mở chú thích
      const dotX = Math.min(Math.max(px, 3), width - 3), dot = e.above ? high - 6 : low + 6;
      ctx.globalAlpha = e.current ? 1 : 0.6;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(dotX, dot, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      this.hits.push({ id: e.id, l: dotX - 4, r: dotX + 4, t: dot - 4, b: dot + 4 });
    }
    return out;
  }

  private drawChips(ctx: CanvasRenderingContext2D, s: LabelsSpec, chips: PlacedChip[]) {
    ctx.textAlign = "center";
    ctx.font = `700 12px ${s.family}`;
    // Đường dẫn vẽ trước để không cắt ngang nhãn khác
    for (const c of chips) {
      ctx.globalAlpha = c.e.current ? 1 : 0.55;
      line(ctx, c.from.x, c.from.y, c.cx, c.up ? c.b : c.t, c.e.color);
    }
    for (const c of chips) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = s.bg;
      box(ctx, c.l, c.t, c.r - c.l, CHIP_H, 4);
      ctx.strokeStyle = s.border;
      ctx.stroke();
      ctx.globalAlpha = c.e.current ? 1 : 0.72;
      ctx.fillStyle = c.e.color;
      ctx.fillText(c.e.label, c.cx, c.t + CHIP_H / 2 + 0.5);
    }
    ctx.globalAlpha = 1;
  }

  /** Đổi một phần dữ liệu, phần khác giữ nguyên. */
  patch(part: Partial<LabelsSpec>) {
    this.set({ ...(this.spec ?? BLANK_LABELS), ...part });
  }

  /** Nhãn gần điểm chạm nhất trong `reach` px (ngón tay không trúng ô nhỏ như chuột). */
  nearest(x: number, y: number, reach: number): number | null {
    let best: { id: number; far: number } | null = null;
    for (const h of this.hits) {
      const far = Math.hypot(Math.max(h.l - x, 0, x - h.r), Math.max(h.t - y, 0, y - h.b));
      if (far <= reach && (!best || far < best.far)) best = { id: h.id, far };
    }
    return best?.id ?? null;
  }

  hitTest(x: number, y: number): PrimitiveHoveredItem | null {
    const id = this.interactive ? this.nearest(x, y, HIT_PAD) : null;
    return id === null ? null : { externalId: `event:${id}`, zOrder: "top", cursorStyle: "pointer" };
  }
}

const BLANK_LABELS: LabelsSpec = { exit: null, ranges: [], rangeColor: "", bars: [], events: [], levels: [], forecast: null, lines: { prices: [], color: "" }, top: 4, family: "sans-serif", bg: "", surface: "", border: "" };

// Chữ trên hai trục

/** Thẻ giá: `rank` 0 giá hiện tại, 1 mức xác nhận và bác bỏ, 2 biên vùng giao dịch, 3 đường người dùng kẻ. */
export interface AxisPrice { price: number; rank: 0 | 1 | 2 | 3; color: string }
export interface AxisSpec {
  now: AxisPrice | null;
  range: AxisPrice[];
  levels: AxisPrice[];
  lines: AxisPrice[];
  /** Ngày của từng nến */
  days: string[];
  weekly: boolean;
  forecast: Pick<ForecastSpec, "last" | "bars" | "gold" | "axisFont" | "weekly"> | null;
  ink: string;          // chữ trên trục
  grid: string;
  surface: string;
  onTag: string;        // chữ trên thẻ có nền màu
  font: number;
  family: string;
}

const TAG_H = 18;
const TICK_GAP = 38;
const YEAR_BARS = 260;        // nhìn dài hơn một năm thì ngày kèm năm

/** Vạch chia, lưới ngang, thẻ giá của trục giá và ngày của trục thời gian, thay cho chữ mặc định của thư viện: chữ mặc định không biết thẻ
 *  đang nằm ở đâu nên bị thẻ che nửa chữ, và ngày ở hai mép bị cắt. */
export class AxisLayer extends Layer<AxisSpec> {
  private readonly priceAxis: IPrimitivePaneView[];
  private readonly timeAxis: IPrimitivePaneView[];
  private marks: { days: string[]; gap: number; at: number[] } = { days: [], gap: 0, at: [] };

  constructor() {
    super();
    const ticks = (height: number) => {
      const scale = this.scale();
      if (!scale) return [];
      const price = (y: number) => (y - scale.y0) / scale.k;
      return priceTicks(price(height), price(0), Math.abs(scale.k), TICK_GAP).map((p) => ({ text: fmtPrice(p), y: scale.y0 + p * scale.k }));
    };
    this.views = [this.view("bottom", (ctx, size) => {
      for (const t of ticks(size.height)) line(ctx, 0, Math.round(t.y) + 0.5, size.width, Math.round(t.y) + 0.5, this.spec!.grid);
    })];
    this.priceAxis = [this.view("normal", (ctx, size) => {
      const s = this.spec!;
      const tags = [s.now, ...s.levels, ...s.range, ...s.lines].flatMap((t) => {
        const y = t && this.y(t.price);
        return t && y !== null ? [{ text: fmtPrice(t.price), y: y as number, rank: t.rank, color: t.color }] : [];
      });
      const placed = stackTags(tags, TAG_H, size.height);
      ctx.font = `500 ${s.font}px ${s.family}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = s.ink;
      for (const t of ticks(size.height)) {
        if (t.y < 7 || t.y > size.height - 7 || placed.some((p) => Math.abs(p.at - t.y) < TAG_H / 2 + s.font / 2 + 1)) continue;
        ctx.fillText(t.text, 10, t.y + 0.5);
      }
      ctx.font = `600 ${s.font}px ${s.family}`;
      for (const t of placed) {
        const top = Math.round(t.at - TAG_H / 2), w = Math.min(ctx.measureText(t.text).width + 10, size.width - 6);
        // Đường dẫn từ mức giá thật; thẻ bị dời thì đường dẫn gãy khúc
        ctx.lineWidth = 1.5;
        line(ctx, 0, t.y, 5, t.at, t.color);
        const outline = t.rank === 1 || t.rank === 3;
        ctx.fillStyle = outline ? s.surface : t.color;
        box(ctx, 5, top, w, TAG_H, 3);
        if (outline) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = t.color;
          ctx.beginPath();
          ctx.roundRect(5.5, top + 0.5, w - 1, TAG_H - 1, 3);
          ctx.stroke();
        }
        if (t.also) {
          // Mức khác cùng giá: vạch màu của mức đó ở cạnh thẻ
          ctx.fillStyle = t.also;
          ctx.fillRect(5 + w - 3, top + 1, 3, TAG_H - 2);
        }
        ctx.fillStyle = outline ? t.color : s.onTag;
        ctx.fillText(t.text, 10, t.at + 0.5);
      }
    })];
    this.timeAxis = [this.view("normal", (ctx, size, x, step) => {
      const s = this.spec!;
      const x0 = x(0);
      if (x0 === null || !s.days.length) return;
      ctx.font = `500 ${s.font}px ${s.family}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const y = 9 + s.font / 2;
      const mode = dayMode(s.weekly, size.width, step), text = dayWidth(ctx, mode);
      let block: { l: number; r: number } | null = null;
      if (s.forecast) {
        block = assumedSpot(ctx, s.forecast, x0 + s.forecast.last * step, step, size.width);
        if (block) {
          ctx.fillStyle = s.forecast.gold;
          ctx.fillText("Giả định", (block.l + block.r) / 2, y);
        }
      }
      const gap = Math.ceil((text + 22) / step);
      if (this.marks.days !== s.days || this.marks.gap !== gap) this.marks = { days: s.days, gap, at: dayMarks(s.days, gap) };
      ctx.fillStyle = s.ink;
      for (const m of visibleMarks(this.marks.at, (i) => x0 + i * step, size.width, text, block)) ctx.fillText(fmtDateShort(s.days[m.i], mode), m.x, y);
    })];
  }

  patch(part: Partial<AxisSpec>) {
    this.set({ ...(this.spec ?? BLANK_AXIS), ...part });
  }

  priceAxisPaneViews() {
    return this.priceAxis;
  }

  timeAxisPaneViews() {
    return this.timeAxis;
  }
}

const BLANK_AXIS: AxisSpec = { now: null, range: [], levels: [], lines: [], days: [], weekly: false, forecast: null, ink: "", grid: "", surface: "", onTag: "", font: 12, family: "monospace" };
