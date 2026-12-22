// Nhãn chữ đặt sát mép trái vùng giá, ngay trên từng mức giá (Giá vốn, lệnh chờ của PaperChart).
// Nhãn mặc định của price line nằm sát trục giá bên phải, đè lên giá cuối và nhãn Trần/Sàn/Tham chiếu;
// primitive này vẽ lại mỗi khung hình nên luôn bám đúng mức giá khi cuộn, phóng to hay tự co trục.
// Hai mức giá gần nhau thì nhãn sau được đẩy xuống dưới để không chồng lên nhau.
// Một biểu đồ dùng một primitive cho mọi nhãn, chia nhóm: `account` (giá vốn, lệnh chờ), `draft` (mức Chốt lỗ, Chốt lãi của
// lệnh đang soạn), nên nhãn của hai nhóm cũng không đè nhau.
import type {
  AutoscaleInfo,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";

type Target = Parameters<IPrimitivePaneRenderer["draw"]>[0];

export type LeftLabel = { price: number; text: string; color: string; textColor: string };

const H = 18;      // chiều cao nhãn
const GAP = 2;     // khoảng cách tối thiểu giữa hai nhãn
const X = 6;       // cách mép trái vùng giá

export class LeftPriceLabels implements ISeriesPrimitive<Time> {
  private param: SeriesAttachedParameter<Time> | null = null;
  private placed: { label: LeftLabel; top: number }[] = [];
  private readonly view: IPrimitivePaneView;

  private reach: number | null = null;
  private groups: Record<string, LeftLabel[]> = {};

  /** `onPaint`: gọi sau mỗi lần vẽ, để phần tử HTML trên biểu đồ (tay nắm đường lệnh) bám đúng mức giá. */
  constructor(private readonly fontFamily: string, private readonly onPaint?: () => void) {
    const renderer: IPrimitivePaneRenderer = { draw: (t) => this.draw(t) };
    this.view = { zOrder: () => "top", renderer: () => renderer };
  }

  /** Khung giá tự co giãn phải chứa mức này (giá của lệnh đang soạn); null thì chỉ theo nến. */
  setReach(price: number | null) {
    this.reach = price;
    this.param?.requestUpdate();
  }

  autoscaleInfo(): AutoscaleInfo | null {
    return this.reach == null ? null : { priceRange: { minValue: this.reach, maxValue: this.reach } };
  }

  setGroup(name: string, labels: LeftLabel[]) {
    this.groups = { ...this.groups, [name]: labels };
    this.param?.requestUpdate();
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.param = param;
  }

  detached() {
    this.param = null;
  }

  updateAllViews() {
    const series = this.param?.series;
    if (!series) return;
    const rows = Object.values(this.groups).flat()
      .map((label) => ({ label, y: series.priceToCoordinate(label.price) }))
      .filter((r): r is { label: LeftLabel; y: NonNullable<typeof r.y> } => r.y != null)
      .sort((a, b) => a.y - b.y);
    let next = -Infinity;
    this.placed = rows.map(({ label, y }) => {
      const top = Math.max(Math.round(y - H / 2), next);
      next = top + H + GAP;
      return { label, top };
    });
  }

  paneViews() {
    return [this.view];
  }

  private draw(target: Target) {
    this.onPaint?.();
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      ctx.font = `600 11px ${this.fontFamily}`;
      ctx.textBaseline = "middle";
      for (const { label, top } of this.placed) {
        if (top + H < 0 || top > mediaSize.height) continue;
        const w = Math.ceil(ctx.measureText(label.text).width) + 12;
        ctx.fillStyle = label.color;
        ctx.beginPath();
        ctx.roundRect(X, top, w, H, 4);
        ctx.fill();
        ctx.fillStyle = label.textColor;
        ctx.fillText(label.text, X + 6, top + H / 2 + 0.5);
      }
    });
  }
}
