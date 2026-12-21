// Phần vẽ thêm trên Lightweight Charts: vùng giao dịch (chữ nhật theo chỉ số nến) và nhãn của pane.
import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";

export interface RangeBoxSpec {
  i0: number; // nến đầu
  i1: number; // nến cuối
  support: number;
  resistance: number;
  opacity: number;        // độ đậm nền
  borderOpacity: number;  // độ đậm viền
  color?: string;         // màu theo cấu trúc (tích lũy, tái tích lũy, phân phối); không có thì màu mặc định
  label?: string;         // "TR#19 · Distribution" ở góc trên bên trái, ẩn khi hộp hẹp hơn chữ
}

export interface PhaseBandSpec {
  i0: number;
  i1: number;
  label: string;
  color: string;
  /** false: không tô nền, chỉ vạch mốc đầu dải và tên nhỏ (đoạn Chờ xác nhận, Vô hiệu) để nền không phủ nến */
  fill?: boolean;
}

// Nền pha rất nhạt để nến luôn nổi nhất; tên pha ở đỉnh dải đủ phân biệt các pha
const PHASE_BAND_ALPHA = 0.055;
const PHASE_LABEL_ALPHA = 0.75;

/** Dải nền theo pha phủ hết chiều cao vùng giá, tên pha ở đỉnh dải (ẩn nếu dải hẹp hơn chữ). */
export class PhaseBands implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(bands: PhaseBandSpec[], font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const time = this.host?.chart.timeScale();
        if (!time) return;
        const half = time.options().barSpacing / 2;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.font = font;
          context.textAlign = "left";
          for (const b of bands) {
            const x0 = time.logicalToCoordinate(b.i0 as Logical);
            const x1 = time.logicalToCoordinate(b.i1 as Logical);
            if (x0 === null || x1 === null) continue;
            const left = x0 - half;
            const width = x1 - x0 + 2 * half;
            context.fillStyle = b.color;
            const filled = b.fill !== false;
            if (filled) {
              context.globalAlpha = PHASE_BAND_ALPHA;
              context.fillRect(left, 0, width, mediaSize.height);
            } else if (left >= 0) {
              // Chỉ vạch mốc mảnh ở đầu đoạn, không phủ nền
              context.globalAlpha = 0.35;
              context.strokeStyle = b.color;
              context.setLineDash([2, 3]);
              context.beginPath();
              context.moveTo(left + 0.5, 20);
              context.lineTo(left + 0.5, mediaSize.height);
              context.stroke();
              context.setLineDash([]);
            }
            // Khi dải bắt đầu ngoài màn hình, giữ tên pha ở mép trái phần đang thấy
            const labelX = Math.max(left, 0) + 4;
            if (left + width - labelX >= context.measureText(b.label).width + 4) {
              context.globalAlpha = filled ? PHASE_LABEL_ALPHA : 0.5;
              context.fillText(b.label, labelX, 14);
            }
          }
          context.globalAlpha = 1;
        });
      },
    };
    this.views = [{ zOrder: () => "bottom", renderer: () => renderer }];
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

export interface StageStripSpec {
  i0: number;
  i1: number;
  label: string;
  color: string;
  alpha?: number;   // đoạn còn tiềm năng vẽ nhạt hơn
}

const STAGE_STRIP_HEIGHT = 16;

/** Dải giai đoạn mỏng ở đáy vùng giá, tên giai đoạn trong dải (ẩn nếu dải hẹp hơn chữ). */
export class StageStrip implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(segments: StageStripSpec[], textColor: string, font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const time = this.host?.chart.timeScale();
        if (!time) return;
        const half = time.options().barSpacing / 2;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          const top = mediaSize.height - STAGE_STRIP_HEIGHT;
          context.font = font;
          context.textAlign = "left";
          for (const s of segments) {
            const x0 = time.logicalToCoordinate(s.i0 as Logical);
            const x1 = time.logicalToCoordinate(s.i1 as Logical);
            if (x0 === null || x1 === null) continue;
            const left = x0 - half;
            const width = x1 - x0 + 2 * half;
            context.fillStyle = s.color;
            context.globalAlpha = s.alpha ?? 0.45;
            context.fillRect(left, top, width, STAGE_STRIP_HEIGHT);
            const labelX = Math.max(left, 0) + 4;
            if (s.label && left + width - labelX >= context.measureText(s.label).width + 4) {
              context.globalAlpha = 1;
              context.fillStyle = textColor;
              context.fillText(s.label, labelX, top + 12);
            }
          }
          context.globalAlpha = 1;
        });
      },
    };
    this.views = [{ zOrder: () => "normal", renderer: () => renderer }];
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

/** Tô nền và viền các trading range, nằm dưới nến; tọa độ tính lại mỗi lần vẽ nên theo sát zoom và kéo. */
export class RangeBoxes implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private readonly views: IPrimitivePaneView[];

  /** `bg`: màu nền ô chữ tên range (21/12/2026): tên vẽ ở góc dưới trái trong range, trên lớp nến, có nền để không bị
   *  nến hay nhãn sự kiện phía trên (AR, SOS...) đè chữ. Nhãn sự kiện dưới nến (SC, Spring) nằm dưới biên range nên không
   *  chạm ô chữ. */
  constructor(boxes: RangeBoxSpec[], color: string, font?: string, bg?: string) {
    const rectOf = (b: RangeBoxSpec, hr: number, vr: number) => {
      const host = this.host;
      if (!host) return null;
      const time = host.chart.timeScale();
      // logicalToCoordinate chỉ nhận chỉ số nguyên (số lẻ trả về 0) nên mở rộng nửa ô bằng barSpacing
      const half = time.options().barSpacing / 2;
      const x0 = time.logicalToCoordinate(b.i0 as Logical);
      const x1 = time.logicalToCoordinate(b.i1 as Logical);
      const top = host.series.priceToCoordinate(b.resistance);
      const bottom = host.series.priceToCoordinate(b.support);
      if (x0 === null || x1 === null || top === null || bottom === null) return null;
      return [(x0 - half) * hr, top * vr, (x1 - x0 + 2 * half) * hr, (bottom - top) * vr] as const;
    };
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
          context.lineWidth = Math.max(1, Math.floor(hr));
          for (const b of boxes) {
            const rect = rectOf(b, hr, vr);
            if (!rect) continue;
            context.fillStyle = b.color ?? color;
            context.strokeStyle = b.color ?? color;
            context.globalAlpha = b.opacity;
            context.fillRect(...rect);
            context.globalAlpha = b.borderOpacity;
            context.strokeRect(...rect);
          }
          context.globalAlpha = 1;
        });
      },
    };
    const labels: IPrimitivePaneRenderer = {
      draw: (target) => {
        if (!font) return;
        target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
          context.font = font.replace(/(\d+)px/, (_, n: string) => `${Math.round(Number(n) * vr)}px`);
          context.textBaseline = "middle";
          for (const b of boxes) {
            const rect = rectOf(b, hr, vr);
            if (!rect || !b.label) continue;
            const pad = 4 * hr;
            const w = context.measureText(b.label).width;
            const h = 14 * vr;
            if (rect[2] <= w + 4 * pad || Math.abs(rect[3]) <= h + 6 * vr) continue;
            const x = rect[0] + pad;
            const y = rect[1] + rect[3] - h - 3 * vr;
            if (bg) {
              context.globalAlpha = 0.85;
              context.fillStyle = bg;
              context.beginPath();
              context.roundRect(x - 3 * hr, y, w + 6 * hr, h, 3 * hr);
              context.fill();
            }
            context.globalAlpha = Math.min(1, b.borderOpacity + 0.2);
            context.fillStyle = b.color ?? color;
            context.fillText(b.label, x, y + h / 2 + 0.5 * vr);
          }
          context.globalAlpha = 1;
        });
      },
    };
    this.views = [{ zOrder: () => "bottom", renderer: () => renderer }, { zOrder: () => "normal", renderer: () => labels }];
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

export interface EventLabelSpec {
  i: number;
  kind: string;
  high: number;
  low: number;
  above: boolean;     // nhãn phía trên nến (AR, SOS, UTAD), còn lại phía dưới
  current: boolean;   // thuộc cấu trúc hiện tại
  status: "potential" | "developing" | "confirmed" | "rejected";
  color: string;      // màu theo nhóm sự kiện, cùng màu badge ở danh sách (cao trào, phản ứng, cầu, cung, Test)
}

const REJECTED_EVENT_ALPHA = 0.3;
const TEXT_H = 15;
const LABEL_EDGE = 9;   // nửa chiều cao ô chữ nhãn sự kiện + 2px, giữ chữ trong vùng giá
const MAX_TIERS = 3;   // nhãn phải xếp quá 3 tầng ở cả hai phía nến thì chỉ còn tam giác, chi tiết xem ở tooltip

/** Nhãn sự kiện Wyckoff: tam giác chỉ vào nến + tên trên nền mờ để đọc được trên nến. Nhãn gần nhau được xếp tầng,
 *  không đè nhau và không bị cắt ở mép; quá `MAX_TIERS` tầng thì chỉ còn tam giác.
 *  Mọi sự kiện còn hiệu lực (kể cả tiềm năng, cấu trúc cũ) vẽ rõ như nhau: tam giác lớn, chữ đậm, không làm mờ (người dùng
 *  chốt 10/12/2026); sự kiện chính (cấu trúc hiện tại, đã xác nhận) chỉ được ưu tiên chỗ đặt nhãn. Nhìn rộng hơn
 *  `denseBars` nến thì sự kiện của cấu trúc cũ chỉ còn tam giác. Phát hiện (tiềm năng): tam giác viền nét đứt, tên có
 *  "?". Bị bác bỏ / vô hiệu: mờ, gạch ngang tên. */
export class EventLabels implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(events: EventLabelSpec[], fonts: { major: string; minor: string }, labelBg: string, denseBars: number) {
    const major = (e: EventLabelSpec) => e.current && e.status === "confirmed";
    // Sự kiện chính đặt trước để được vị trí sát nến nhất, rồi tới sự kiện phụ của cấu trúc hiện tại
    const rank = (e: EventLabelSpec) => (major(e) ? 0 : e.current && e.status !== "rejected" ? 1 : 2);
    const ordered = [...events].sort((a, b) => rank(a) - rank(b));
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const host = this.host;
        const time = host?.chart.timeScale();
        const visible = time?.getVisibleLogicalRange();
        if (!host || !time || !visible) return;
        const dense = visible.to - visible.from > denseBars;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.textAlign = "center";
          context.textBaseline = "middle";
          const placed: { x: number; y: number; w: number }[] = [];
          for (const e of ordered) {
            if (e.i < visible.from - 1 || e.i > visible.to + 1) continue;
            const x = time.logicalToCoordinate(e.i as Logical);
            const y = host.series.priceToCoordinate(e.above ? e.high : e.low);
            if (x === null || y === null) continue;
            const big = e.status !== "rejected";
            const half = big ? 5 : 3.5;
            const tall = big ? 8 : 6;
            const dir = e.above ? -1 : 1;
            const tip = y + dir * 4;
            const alpha = e.status === "rejected" ? REJECTED_EVENT_ALPHA : 1;
            context.globalAlpha = alpha;
            context.fillStyle = e.color;
            context.strokeStyle = e.color;
            context.lineWidth = e.status === "potential" ? 1.5 : 1;
            context.beginPath();
            context.moveTo(x, tip);
            context.lineTo(x + half, tip + dir * tall);
            context.lineTo(x - half, tip + dir * tall);
            context.closePath();
            if (e.status === "potential") {
              context.setLineDash([2, 2]);
              context.stroke();
              context.setLineDash([]);
            } else {
              context.fill();
            }
            if (!e.current && dense) continue;

            context.font = big ? fonts.major : fonts.minor;
            const text = e.status === "potential" ? `${e.kind}?` : e.kind;
            const w = context.measureText(text).width;
            const tx = Math.min(Math.max(x, w / 2 + 4), mediaSize.width - w / 2 - 4);
            // Chỗ đặt chữ: xếp tầng phía của nhãn, kẹp trong vùng giá rồi mới so chồng (nến sát mép kéo nhãn vào trong
            // có thể đè nhãn khác). Màn hẹp hết tầng phía mình thì thử phía bên kia nến trước khi chỉ còn tam giác.
            const clash = (cy: number) => placed.some((p) => Math.abs(p.x - tx) < (p.w + w) / 2 + 4 && Math.abs(p.y - cy) < TEXT_H);
            const clamp = (cy: number) => Math.min(Math.max(cy, LABEL_EDGE), mediaSize.height - LABEL_EDGE);
            const slot = (side: number, from: number) => {
              for (let tier = 0; tier < MAX_TIERS; tier += 1) {
                const cy = clamp(from + side * (10 + tier * TEXT_H));
                if (!clash(cy)) return cy;
              }
              return null;
            };
            const ty = slot(dir, tip + dir * tall)
              ?? slot(-dir, host.series.priceToCoordinate(e.above ? e.low : e.high) ?? y);
            if (ty === null) continue;
            placed.push({ x: tx, y: ty, w });
            context.globalAlpha = alpha * 0.85;
            context.fillStyle = labelBg;
            context.beginPath();
            context.roundRect(tx - w / 2 - 3, ty - 7, w + 6, 14, 3);
            context.fill();
            context.globalAlpha = alpha;
            context.fillStyle = e.color;
            context.fillText(text, tx, ty + 0.5);
            if (e.status === "rejected") context.fillRect(tx - w / 2, ty, w, 1);
          }
          context.globalAlpha = 1;
        });
      },
    };
    this.views = [{ renderer: () => renderer }];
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

/** Chữ cố định ở góc trên bên trái pane chứa series (vd. "Khối lượng"). */
export class PaneLabel implements ISeriesPrimitive<Time> {
  private readonly views: IPrimitivePaneView[];

  constructor(text: string, color: string, font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        target.useMediaCoordinateSpace(({ context }) => {
          context.font = font;
          context.fillStyle = color;
          context.fillText(text, 6, 16);
        });
      },
    };
    this.views = [{ zOrder: () => "top", renderer: () => renderer }];
  }

  paneViews() {
    return this.views;
  }
}

export interface FocusSpec {
  i: number;        // nến của sự kiện
  label: string;    // "SC · 20/07/2026"
}

/** Tô sáng một phiên khi rê chuột / bấm dòng ở danh sách Sự kiện đã nhận diện: dải dọc mờ, viền nét đứt và nhãn ở đỉnh.
 *  Đổi phiên bằng `set` (không dựng lại biểu đồ); vẽ đè lên nến để thấy cả khi lớp Sự kiện Wyckoff đang tắt. */
export class FocusMarker implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private spec: FocusSpec | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(color: string, textColor: string, font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const spec = this.spec;
        const time = this.host?.chart.timeScale();
        if (!spec || !time) return;
        const x = time.logicalToCoordinate(spec.i as Logical);
        if (x === null) return;
        const w = Math.max(time.options().barSpacing, 10);
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          if (x < -w || x > mediaSize.width + w) return; // phiên nằm ngoài khung nhìn: không vẽ nhãn kẹt ở mép
          context.fillStyle = color;
          context.globalAlpha = 0.16;
          context.fillRect(x - w / 2, 0, w, mediaSize.height);
          context.globalAlpha = 0.9;
          context.strokeStyle = color;
          context.lineWidth = 1;
          context.setLineDash([3, 3]);
          context.beginPath();
          context.moveTo(Math.round(x) + 0.5, 22);
          context.lineTo(Math.round(x) + 0.5, mediaSize.height);
          context.stroke();
          context.setLineDash([]);
          // Nhãn bo góc ở đỉnh, không tràn mép
          context.globalAlpha = 1;
          context.font = font;
          const tw = context.measureText(spec.label).width + 12;
          const lx = Math.min(Math.max(x - tw / 2, 2), mediaSize.width - tw - 2);
          context.fillStyle = color;
          context.beginPath();
          context.roundRect(lx, 2, tw, 18, 4);
          context.fill();
          context.fillStyle = textColor;
          context.textAlign = "center";
          context.fillText(spec.label, lx + tw / 2, 15);
        });
      },
    };
    this.views = [{ zOrder: () => "top", renderer: () => renderer }];
  }

  set(spec: FocusSpec | null) {
    if (this.spec?.i === spec?.i && this.spec?.label === spec?.label) return;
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
