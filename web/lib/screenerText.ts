// Chữ hiển thị của điều kiện lọc: thẻ điều kiện, hộp lưu, gợi ý. Luật lọc ở `screener.ts` (module thuần).
import { fmtNum2 } from "./format";
import { FIELDS, isEvent, isRange, isSet, numValue, passes, scaleOf, setValue, type Cond, type CondId, type FilterContext, type FilterRow, type RangeField, type RangeId, type Sort } from "./screener";

/** Phần đổi theo dữ liệu: số phiên của hai đường SMA trong cấu hình, tên ngành theo id. */
export interface TextContext {
  sma: [number, number];
  sectors: ReadonlyMap<string, string>;
}

/** Nhãn viết sẵn "SMA50", "SMA200", "trung bình 50 phiên": đổi theo cấu hình đang chạy. */
export const smaText = (text: string, [fast, slow]: [number, number]) =>
  text.replace(/SMA(50|200)\b/g, (_, n: string) => `SMA${n === "50" ? fast : slow}`).replace(/trung bình (50|200) phiên/g, (_, n: string) => `trung bình ${n === "50" ? fast : slow} phiên`);

export const fieldLabel = (id: CondId, t: TextContext) => smaText(FIELDS[id].label, t.sma);
const shortLabel = (id: CondId, t: TextContext) => smaText(FIELDS[id].short ?? FIELDS[id].label, t.sma);

/** 5 tỷ, 2,5%, 12 phiên */
export const fieldValue = (id: RangeId, v: number) => `${fmtNum2(v)}${FIELDS[id].unit === "%" ? "%" : ` ${FIELDS[id].unit}`}`;

const EVENT_LABELS = new Map(FIELDS.event.sides.flatMap((s) => s.options.map((o) => [o.id, o.id.endsWith("(d)") ? `${o.label} phân phối` : o.label] as const)));
export const eventLabel = (kind: string) => EVENT_LABELS.get(kind) ?? kind;

/** Số của một mã: điều kiện có mốc 0 (so với chỉ số, đường trung bình, thay đổi giá) ghi kèm dấu, "+19,9%". */
export const signedValue = (id: RangeId, v: number) => `${FIELDS[id].zero && v > 0 ? "+" : ""}${fieldValue(id, v)}`;

/** Một câu ngắn cho một điều kiện: "GTGD TB20 từ 5 tỷ", "Giai đoạn: Markup", "Spring trong 5 phiên". */
export function condText(c: Cond, t: TextContext): string {
  const name = shortLabel(c.id, t);
  if (isRange(c)) {
    if (c.min != null && c.max != null) return `${name} từ ${fmtNum2(c.min)} đến ${fieldValue(c.id, c.max)}`;
    if (c.min != null) return `${name} từ ${fieldValue(c.id, c.min)}`;
    return c.max != null ? `${name} tới ${fieldValue(c.id, c.max)}` : `${name}: chưa đặt khoảng`;
  }
  if (isEvent(c)) return `${c.in.length ? c.in.map(eventLabel).join(", ") : "Có sự kiện"}${c.confirmed ? " đã xác nhận" : ""} trong ${c.within} phiên`;
  if (isSet(c)) {
    const label = (id: string) => (c.id === "sector" ? t.sectors.get(id) : FIELDS[c.id].options.find((o) => o.id === id)?.label) ?? id;
    return c.in.length ? `${name}: ${c.in.map(label).join(", ")}` : `${name}: chưa chọn`;
  }
  return name;
}

/** Giá trị của một mã ở điều kiện đó, cho mục So với bộ lọc: "121,8 tỷ", "Markup", "Spring, 3 phiên trước". */
export function condValue(r: FilterRow, c: Cond, t: TextContext, ctx: FilterContext): string {
  if (isRange(c)) {
    const v = numValue(r, c.id);
    return v == null ? "không có số" : signedValue(c.id, v);
  }
  if (isEvent(c)) {
    const e = r.events.find((x) => (!c.in.length || c.in.includes(x.kind)) && (!c.confirmed || x.status === "confirmed"));
    return e ? `${eventLabel(e.kind)}, ${e.ago ? `${e.ago} phiên trước` : "phiên này"}` : "không có trong 60 phiên";
  }
  if (isSet(c)) {
    const id = setValue(r, c.id);
    return id == null ? "không có" : (c.id === "sector" ? t.sectors.get(id) : FIELDS[c.id].options.find((o) => o.id === id)?.label) ?? "Khác";
  }
  if (c.id === "watched") return ctx.watched == null ? "đang tải" : passes(r, c, ctx) ? "đang theo dõi" : "chưa theo dõi";
  return r.held ? "đang giữ" : "không giữ";
}

/** Chữ cạnh vạch 0 của bản đồ. */
const ZERO_TEXT: Partial<Record<RangeId, string>> = {
  rs20: "ngang VN-Index", rs60: "ngang VN-Index", sma_fast_pct: "đúng SMA50", sma_slow_pct: "đúng SMA200", day_pct: "đứng giá",
  ret20: "không đổi", ret60: "không đổi", invalidate_gap: "chạm mức vô hiệu",
};
export const zeroText = (id: RangeId, t: TextContext) => smaText(ZERO_TEXT[id] ?? "", t.sma);
/** Nhãn vạch chia trục: 20%, 100 */
export const tickText = (id: RangeId, v: number) => `${fmtNum2(v)}${FIELDS[id].unit === "%" ? "%" : ""}`;

/** Cách xếp danh sách, luôn ghi rõ vì cột đang xếp có thể không nằm trong bộ cột đang xem: xếp theo ["GTGD TB20", "cao"] trước. */
export function sortText({ key, dir }: Sort, t: TextContext): [by: string, dir: string | null] {
  if (key === "symbol") return ["mã", dir === 1 ? "A" : "Z"];
  if (key === "sector" || key === "stage_group") return [key === "sector" ? "ngành" : "giai đoạn", null];
  return [key === "vol20" ? "KL trung bình" : shortLabel(key, t), dir === 1 ? "thấp" : "cao"];
}

/** Ba nhãn dưới biểu đồ phân bố: đầu, giữa, cuối khoảng vẽ. Dấu < và + là giá trị ngoài khoảng dồn vào cột đó. */
export function axisLabels(field: RangeField): [string, string, string] {
  const u = field.unit === "%" ? "%" : "";
  const [a, b] = field.domain;
  const mid = scaleOf(field).value(0.5);
  const round = Math.abs(mid) >= 10 ? Math.round(mid) : Number(mid.toPrecision(2));
  return [`${field.log ? "<" : ""}${fmtNum2(a)}${u}`, `${fmtNum2(round)}${u}`, `${fmtNum2(b)}${u}${b === 0 ? "" : "+"}`];
}
