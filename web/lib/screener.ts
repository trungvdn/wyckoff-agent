// Điều kiện lọc của trang Lọc cổ phiếu (docs/screener.md). Lọc chạy trên trình duyệt với kết quả quét đã lưu (~400 dòng).
// Bộ lọc là danh sách điều kiện có thứ tự: mỗi điều kiện lọc tiếp phần còn lại của điều kiện trước (phễu).
// Module thuần (không import runtime) để test bằng `node --test lib/*.test.mjs`; phần chữ hiển thị ở `screenerText.ts`.
import type { ScanEvent, ScanRow, StageGroup } from "./types";

export type GroupId = "wyckoff" | "event" | "pattern" | "index" | "price" | "liquidity" | "profile" | "mine";

export const GROUP_LABELS: Record<GroupId, string> = {
  wyckoff: "Cấu trúc Wyckoff",
  event: "Sự kiện",
  pattern: "Mẫu hình LTSR (nghiên cứu)",
  index: "So với VN-Index",
  price: "Giá và xu hướng",
  liquidity: "Thanh khoản",
  profile: "Quy mô và phân loại",
  mine: "Của bạn",
};

export type RangeId =
  | "phase_age" | "confirm_pct" | "invalidate_gap" | "range_pos" | "rs20" | "rs60" | "day_pct" | "ret20" | "ret60"
  | "sma_fast_pct" | "sma_slow_pct" | "high52_pct" | "value20" | "vol_ratio" | "turnover_pct" | "cap" | "close" | "ltsr_score" | "ltsr_ago";
export type SetId = "stage_group" | "stage_status" | "phase" | "confidence_rank" | "exchange" | "sector" | "ltsr_state";
export type FlagId = "watched" | "not_held";
export type CondId = RangeId | SetId | FlagId | "event";

interface FieldBase {
  group: GroupId;
  label: string;
  /** Tên ngắn dùng trong thẻ, câu tóm tắt; thiếu thì dùng `label` */
  short?: string;
  /** Một câu giải thích trong hộp Thêm điều kiện */
  hint: string;
}
export interface RangeField extends FieldBase {
  type: "range";
  unit: "%" | "tỷ" | "lần" | "phiên" | "nghìn đ" | "điểm";
  /** Khoảng vẽ trên biểu đồ phân bố; giá trị ngoài khoảng dồn vào cột đầu, cột cuối */
  domain: [number, number];
  log?: boolean;
  /** Có vạch mốc 0 (ngang chỉ số, đúng đường trung bình...) */
  zero?: boolean;
  /** Số nguyên (số phiên) */
  whole?: boolean;
}
export interface SetField extends FieldBase {
  type: "set";
  /** Rỗng với `sector`: lấy từ dữ liệu (ScanData.sectors). `retired`: không còn mã nào mang giá trị này, chỉ đọc được từ bộ
   *  lọc và link cũ, không hiện để chọn mới */
  options: { id: string; label: string; retired?: boolean }[];
}
export interface EventField extends FieldBase {
  type: "event";
  sides: { label: string; options: { id: string; label: string }[] }[];
}
export interface FlagField extends FieldBase {
  type: "flag";
}
export type Field = RangeField | SetField | EventField | FlagField;

const same = (ids: string[]) => ids.map((id) => ({ id, label: id }));

export const STAGE_OPTIONS: { id: StageGroup; label: string }[] = [
  ...(["Accumulation", "Re-accumulation", "Markup", "Distribution", "Re-distribution", "Markdown"] as const).map((id) => ({ id, label: id })),
  { id: "unclear", label: "Chưa rõ" },
];

/** Mọi điều kiện, theo thứ tự hiện trong hộp Thêm điều kiện. "SMA50", "SMA200" trong nhãn thay theo cấu hình ở `smaText`. */
export const FIELDS: Record<RangeId, RangeField> & Record<SetId, SetField> & Record<FlagId, FlagField> & { event: EventField } = {
  stage_group: { type: "set", group: "wyckoff", label: "Giai đoạn", hint: "Tích lũy, tăng giá, phân phối, giảm giá", options: STAGE_OPTIONS },
  stage_status: {
    type: "set", group: "wyckoff", label: "Trạng thái giai đoạn", short: "Trạng thái", hint: "Đã xác nhận, đang hình thành hay mới tiềm năng",
    options: [{ id: "confirmed", label: "Đã xác nhận" }, { id: "developing", label: "Đang hình thành" }, { id: "potential", label: "Tiềm năng" }],
  },
  phase: {
    type: "set", group: "wyckoff", label: "Pha", hint: "Pha A tới E trong vùng giá",
    options: [...same(["A", "B", "C", "D", "E"]), { id: "invalid", label: "Vô hiệu" }],
  },
  confidence_rank: {
    type: "set", group: "wyckoff", label: "Độ tin cậy", short: "Tin cậy", hint: "Mức tin cậy của nhận định giai đoạn",
    options: [{ id: "1", label: "Thấp" }, { id: "2", label: "Trung bình" }, { id: "3", label: "Cao" }],
  },
  phase_age: { type: "range", group: "wyckoff", label: "Số phiên từ khi vào pha", short: "Vào pha", unit: "phiên", hint: "Số nhỏ là vừa đổi pha", domain: [0, 60], whole: true },
  confirm_pct: { type: "range", group: "wyckoff", label: "Còn cách mức xác nhận", short: "Cách xác nhận", unit: "%", hint: "Giá cần đi thêm bao nhiêu để chạm mức xác nhận", domain: [0, 40] },
  invalidate_gap: { type: "range", group: "wyckoff", label: "Còn cách mức vô hiệu", short: "Cách vô hiệu", unit: "%", hint: "Mức vô hiệu nằm dưới giá bao nhiêu; âm là đã thủng", domain: [-30, 30], zero: true },
  range_pos: { type: "range", group: "wyckoff", label: "Vị trí trong vùng giá", unit: "%", hint: "0 là ngay hỗ trợ, 100 là ngay kháng cự", domain: [-100, 200] },
  event: {
    type: "event", group: "event", label: "Sự kiện Wyckoff", short: "Sự kiện", hint: "Spring, SOS, UT, SOW… trong số phiên gần nhất",
    sides: [
      {
        label: "Phía tích lũy",
        options: [...same(["PS", "SC"]), { id: "SC failed", label: "SC thất bại" }, ...same(["AR", "ST", "Spring", "Test", "SOS nội bộ", "SOS", "LPS"])],
      },
      {
        label: "Phía phân phối",
        options: [...same(["PSY", "BC"]), { id: "AR(d)", label: "AR" }, { id: "ST(d)", label: "ST" }, ...same(["UT", "UTAD", "SOW nội bộ", "SOW", "LPSY"])],
      },
    ],
  },
  rs20: { type: "range", group: "index", label: "So với VN-Index, 20 phiên", short: "RS 20", unit: "%", hint: "Thay đổi của tỷ số giá mã chia VN-Index", domain: [-30, 30], zero: true },
  rs60: { type: "range", group: "index", label: "So với VN-Index, 60 phiên", short: "RS 60", unit: "%", hint: "Dương là đi mạnh hơn chỉ số", domain: [-50, 50], zero: true },
  day_pct: { type: "range", group: "price", label: "Thay đổi trong phiên", unit: "%", hint: "So với đóng cửa phiên trước", domain: [-10, 10], zero: true },
  ret20: { type: "range", group: "price", label: "Thay đổi 20 phiên", unit: "%", hint: "Khoảng một tháng giao dịch", domain: [-40, 40], zero: true },
  ret60: { type: "range", group: "price", label: "Thay đổi 60 phiên", unit: "%", hint: "Khoảng ba tháng giao dịch", domain: [-60, 60], zero: true },
  sma_fast_pct: { type: "range", group: "price", label: "So với SMA50", unit: "%", hint: "Trên hay dưới đường trung bình 50 phiên", domain: [-35, 35], zero: true },
  sma_slow_pct: { type: "range", group: "price", label: "So với SMA200", unit: "%", hint: "Trên hay dưới đường trung bình 200 phiên", domain: [-60, 60], zero: true },
  high52_pct: { type: "range", group: "price", label: "Cách đỉnh 52 tuần", unit: "%", hint: "0 là đang ở đỉnh, âm là thấp hơn đỉnh", domain: [-80, 0] },
  value20: { type: "range", group: "liquidity", label: "Giá trị giao dịch trung bình 20 phiên", short: "GTGD TB20", unit: "tỷ", hint: "Mỗi phiên trao tay bao nhiêu tiền", domain: [0.01, 1000], log: true },
  vol_ratio: { type: "range", group: "liquidity", label: "Khối lượng so với ngày thường", short: "KL so TB20", unit: "lần", hint: "Phiên cuối so với trung bình 20 phiên", domain: [0, 5] },
  turnover_pct: { type: "range", group: "liquidity", label: "GTGD trên vốn hóa", unit: "%", hint: "Mỗi phiên trao tay bao nhiêu phần trăm vốn hóa", domain: [0.001, 5], log: true },
  exchange: { type: "set", group: "profile", label: "Sàn", hint: "HOSE, UPCOM", options: [{ id: "HOSE", label: "HOSE" }, { id: "HNX", label: "HNX", retired: true }, { id: "UPCOM", label: "UPCOM" }] },
  sector: { type: "set", group: "profile", label: "Ngành", hint: "Cùng cách chia ngành với trang Thị trường", options: [] },
  cap: { type: "range", group: "profile", label: "Vốn hóa", unit: "tỷ", hint: "Cổ phiếu lưu hành nhân giá đóng cửa", domain: [50, 500_000], log: true },
  close: { type: "range", group: "profile", label: "Giá", unit: "nghìn đ", hint: "Giá đóng cửa đã điều chỉnh", domain: [1, 250], log: true },
  watched: { type: "flag", group: "mine", label: "Chỉ mã đang theo dõi", hint: "Danh sách Theo dõi của bạn" },
  not_held: { type: "flag", group: "mine", label: "Bỏ mã đang giữ", hint: "Theo danh mục Nắm giữ của bạn" },
  ltsr_state: {
    type: "set", group: "pattern", label: "Trạng thái mẫu hình LTSR", short: "LTSR", hint: "Kiểm tra cung, bán mạnh, từ chối giảm, xác nhận hay thất bại",
    options: [
      { id: "CONTRACTION", label: "Khối lượng thu hẹp" }, { id: "LOW_VOLUME_TEST", label: "Có phiên kiểm tra cung" }, { id: "SELL_OFF", label: "Vừa bán mạnh" }, { id: "REJECTION", label: "Lực bán chưa tiếp diễn" },
      { id: "RETEST", label: "Đang kiểm tra lại" }, { id: "CONFIRMED", label: "Đã xác nhận" }, { id: "FAILED", label: "Thất bại" },
    ],
  },
  ltsr_score: { type: "range", group: "pattern", label: "Điểm chất lượng LTSR", short: "Điểm LTSR", unit: "điểm", hint: "Mức khớp với mô tả mẫu hình, không phải xác suất giá tăng", domain: [0, 100], whole: true },
  ltsr_ago: { type: "range", group: "pattern", label: "Số phiên từ lần đổi trạng thái LTSR", short: "LTSR đổi", unit: "phiên", hint: "0 là vừa đổi trạng thái ở phiên cuối", domain: [0, 40], whole: true },
};
export const FIELD_IDS = Object.keys(FIELDS) as CondId[];

export interface RangeCond { id: RangeId; min: number | null; max: number | null }
export interface SetCond { id: SetId; in: string[] }
/** `in` rỗng: bất kỳ sự kiện */
export interface EventCond { id: "event"; in: string[]; within: number; confirmed: boolean }
export interface FlagCond { id: FlagId }
export type Cond = RangeCond | SetCond | EventCond | FlagCond;

export interface Filters {
  v: 2;
  conds: Cond[];
}
export const EMPTY_FILTERS: Filters = { v: 2, conds: [] };

export const isRange = (c: Cond): c is RangeCond => FIELDS[c.id].type === "range";
export const isSet = (c: Cond): c is SetCond => FIELDS[c.id].type === "set";
export const isEvent = (c: Cond): c is EventCond => c.id === "event";

/** Bộ lọc lưu từ trước còn chọn sàn HNX: từ 28/12/2026 cổ phiếu niêm yết trên HNX giao dịch ở HOSE nên không còn mã nào khớp.
 *  Bộ lọc giữ nguyên, giao diện giải thích và để người dùng tự đổi (`hnxToHose`). */
export const hasHnx = (c: Cond): c is SetCond => c.id === "exchange" && c.in.includes("HNX");
export const hnxToHose = (c: SetCond): SetCond => ({ ...c, in: [...new Set(c.in.map((x) => (x === "HNX" ? "HOSE" : x)))] });

export function newCond(id: CondId): Cond {
  const type = FIELDS[id].type;
  if (type === "range") return { id: id as RangeId, min: null, max: null };
  if (type === "set") return { id: id as SetId, in: [] };
  if (type === "event") return { id: "event", in: [], within: EVENT_WITHIN, confirmed: false };
  return { id: id as FlagId };
}

export const EVENT_WITHIN = 10;
/** Lượt quét chỉ giữ sự kiện trong 60 phiên gần nhất (EVENT_LOOKBACK của wyckoff/scanner.py) */
export const EVENT_MAX = 60;

/** Điều kiện vừa thêm chưa chọn gì thì chưa loại mã nào. */
export function isActive(c: Cond): boolean {
  if (isRange(c)) return c.min != null || c.max != null;
  if (isSet(c)) return c.in.length > 0;
  return true;
}

/** Bộ lọc có điều kiện dựa vào nhận định Wyckoff: hai phiên quét bằng hai bộ quy tắc khác nhau thì không so được với nhau. */
export const needsRules = (f: Filters) => f.conds.some((c) => isActive(c) && ["wyckoff", "event", "pattern"].includes(FIELDS[c.id].group));
/** Mẫu hình LTSR có bộ ngưỡng riêng: hai phiên còn phải cùng bộ ngưỡng đó. */
export const needsLtsr = (f: Filters) => f.conds.some((c) => isActive(c) && FIELDS[c.id].group === "pattern");

/** Phần của một dòng quét mà bộ lọc cần. Dòng của phiên cũ (`screenerHistory.ts`) chỉ có đúng phần này. */
export type FilterRow = Pick<ScanRow, "symbol" | "held" | "invalidate_pct" | Exclude<RangeId, "invalidate_gap"> | SetId> & { events: Pick<ScanEvent, "kind" | "ago" | "status">[] };

/** Giá trị số của một điều kiện. "Cách mức vô hiệu": mức vô hiệu nằm dưới giá bao nhiêu %; đã thủng thì âm. */
export function numValue(row: FilterRow, id: RangeId): number | null {
  if (id === "invalidate_gap") return row.invalidate_pct == null ? null : -row.invalidate_pct;
  return row[id] ?? null;
}
export function setValue(row: FilterRow, id: SetId): string | null {
  const v = row[id];
  return v == null ? null : String(v);
}

/** `watched`: null khi chưa tải được danh sách theo dõi, lúc đó điều kiện này chưa áp dụng. */
export interface FilterContext {
  watched: ReadonlySet<string> | null;
}
export const NO_CONTEXT: FilterContext = { watched: null };

export const hasEvent = (row: FilterRow, c: EventCond, kind?: string) =>
  row.events.some((e) => e.ago <= c.within && (!c.confirmed || e.status === "confirmed") && (kind ? e.kind === kind : !c.in.length || c.in.includes(e.kind)));

export function passes(row: FilterRow, c: Cond, ctx: FilterContext = NO_CONTEXT): boolean {
  if (!isActive(c)) return true;
  if (isRange(c)) {
    const x = numValue(row, c.id);
    return x != null && (c.min == null || x >= c.min) && (c.max == null || x <= c.max);
  }
  if (isSet(c)) {
    const x = setValue(row, c.id);
    return x != null && c.in.includes(x);
  }
  if (isEvent(c)) return hasEvent(row, c);
  if (c.id === "watched") return ctx.watched == null || ctx.watched.has(row.symbol);
  return !row.held;
}

export const matches = (row: FilterRow, f: Filters, ctx: FilterContext = NO_CONTEXT) => f.conds.every((c) => passes(row, c, ctx));

export interface FunnelStep {
  cond: Cond;
  /** Mã đi vào điều kiện này (đã qua các điều kiện trước) */
  input: ScanRow[];
  output: ScanRow[];
}

/** Lọc lần lượt qua từng điều kiện, giữ số mã vào và ra của mỗi bước. */
export function funnel(rows: ScanRow[], f: Filters, ctx: FilterContext = NO_CONTEXT): { steps: FunnelStep[]; rows: ScanRow[] } {
  let input = rows;
  const steps = f.conds.map((cond) => {
    const output = isActive(cond) ? input.filter((r) => passes(r, cond, ctx)) : input;
    const step = { cond, input, output };
    input = output;
    return step;
  });
  return { steps, rows: input };
}

export const replaceCond = (f: Filters, c: Cond): Filters => ({ v: 2, conds: f.conds.map((x) => (x.id === c.id ? c : x)) });
export const removeCond = (f: Filters, id: CondId): Filters => ({ v: 2, conds: f.conds.filter((x) => x.id !== id) });
export const addCond = (f: Filters, id: CondId): Filters => (f.conds.some((c) => c.id === id) ? f : { v: 2, conds: [...f.conds, newCond(id)] });

/** Chuỗi so sánh hai bộ lọc theo kết quả: bỏ điều kiện chưa chọn gì, không tính thứ tự. */
export function canon(f: Filters): string {
  const parts = f.conds.filter(isActive).map((c) => ("in" in c ? { ...c, in: [...c.in].sort() } : c));
  return JSON.stringify(parts.sort((a, b) => a.id.localeCompare(b.id)));
}

// ---- Bộ lọc có sẵn: tên chỉ nói điều kiện, không gợi ý mua bán

export interface Preset { id: string; title: string; filters: Filters }
const LIQUID: RangeCond = { id: "value20", min: 5, max: null };
const preset = (id: string, title: string, ...conds: Cond[]): Preset => ({ id, title, filters: { v: 2, conds: [LIQUID, ...conds] } });
/** Mọi bộ đều kèm GTGD từ 5 tỷ để bỏ mã quá ít giao dịch; người dùng thấy và sửa được ở phễu. */
export const PRESETS: Preset[] = [
  preset("tich-luy", "Tích lũy, còn cách mức xác nhận dưới 5%", { id: "stage_group", in: ["Accumulation", "Re-accumulation"] }, { id: "confirm_pct", min: null, max: 5 }),
  preset("spring", "Có Spring trong 5 phiên gần nhất", { id: "event", in: ["Spring"], within: 5, confirmed: false }),
  preset("manh-hon-chi-so", "Mạnh hơn VN-Index, trên SMA50 và SMA200", { id: "rs60", min: 0, max: null }, { id: "sma_fast_pct", min: 0, max: null }, { id: "sma_slow_pct", min: 0, max: null }),
  preset("gan-dinh", "Thấp hơn đỉnh 52 tuần dưới 10%", { id: "high52_pct", min: -10, max: null }),
  preset("khoi-luong", "Khối lượng từ 2 lần ngày thường", { id: "vol_ratio", min: 2, max: null }),
  preset("phan-phoi", "Phân phối hoặc tái phân phối", { id: "stage_group", in: ["Distribution", "Re-distribution"] }),
];
/** Bộ mở sẵn khi người dùng chưa lưu bộ lọc nào */
export const START_PRESET = PRESETS[2];

// ---- Đọc bộ lọc đã lưu và link

const finite = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const posInt = (x: unknown, d: number, max = 10_000) => (Number.isInteger(x) && (x as number) > 0 ? Math.min(x as number, max) : d);
const strings = (xs: unknown) => (Array.isArray(xs) ? [...new Set(xs.filter((x) => typeof x === "string" || typeof x === "number").map(String))] : []);
const EVENT_IDS = FIELDS.event.sides.flatMap((s) => s.options.map((o) => o.id));

function readCond(raw: unknown): Cond | null {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = c.id as CondId;
  if (typeof id !== "string" || !Object.hasOwn(FIELDS, id)) return null;
  const field = FIELDS[id];
  if (field.type === "range") return { id: id as RangeId, min: finite(c.min), max: finite(c.max) };
  if (field.type === "event") return { id: "event", in: strings(c.in).filter((x) => EVENT_IDS.includes(x)), within: posInt(c.within, EVENT_WITHIN, EVENT_MAX), confirmed: c.confirmed === true };
  if (field.type === "flag") return { id: id as FlagId };
  const values = strings(c.in);
  return { id: id as SetId, in: field.options.length ? values.filter((x) => field.options.some((o) => o.id === x)) : values };
}

/** Bộ lọc lưu trước tháng 12/2026: mỗi nhóm một trường, điều kiện số chỉ có một phía (≥ hoặc ≤). Kết quả lọc giữ nguyên. */
function fromLegacy(f: Record<string, unknown>): Cond[] {
  const out: Cond[] = [];
  const num = (f.num && typeof f.num === "object" ? f.num : {}) as Record<string, { op?: string; value?: unknown } | undefined>;
  const range = (key: string) => {
    const c = num[key];
    const value = finite(c?.value);
    if (value != null && (c?.op === ">=" || c?.op === "<=")) out.push({ id: key as RangeId, min: c.op === ">=" ? value : null, max: c.op === "<=" ? value : null });
  };
  const set = (id: SetId, values: string[]) => {
    const c = readCond({ id, in: values }) as SetCond;
    if (c.in.length) out.push(c);
  };
  range("value20");
  set("stage_group", strings(f.stages));
  set("stage_status", strings(f.statuses));
  set("phase", strings(f.phases));
  const conf = finite(f.minConfidence) ?? 0;
  if (conf > 0) set("confidence_rank", ["1", "2", "3"].filter((x) => Number(x) >= conf));
  if (typeof f.event === "string" && (f.event === "*" || EVENT_IDS.includes(f.event)))
    out.push({ id: "event", in: f.event === "*" ? [] : [f.event], within: posInt(f.eventWithin, EVENT_WITHIN, EVENT_MAX), confirmed: false });
  if (f.phaseChangedWithin != null) out.push({ id: "phase_age", min: null, max: posInt(f.phaseChangedWithin, 5) });
  for (const key of ["confirm_pct", "invalidate_gap", "sma_fast_pct", "rs60", "close", "vol_ratio"]) range(key);
  if (f.excludeHeld) out.push({ id: "not_held" });
  return out;
}

/** Bộ lọc đã lưu (kiểu mới hoặc cũ), hoặc bị sửa tay: giữ phần hợp lệ, mỗi điều kiện một lần. */
export function normalizeFilters(raw: unknown): Filters {
  const f = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const conds = Array.isArray(f.conds) ? f.conds.map(readCond).filter((c): c is Cond => c != null) : fromLegacy(f);
  return { v: 2, conds: conds.filter((c, i) => conds.findIndex((x) => x.id === c.id) === i) };
}

/** Chuỗi điều kiện trong link chia sẻ (`?dk=`): `value20:5..;stage_group:Markup,Markdown;event:Spring@5!;watched`.
 *  Dấu ! là chỉ sự kiện đã xác nhận. Bỏ điều kiện chưa chọn gì. */
export function encodeFilters(f: Filters): string {
  return f.conds.filter(isActive).map((c) => {
    if (isRange(c)) return `${c.id}:${c.min ?? ""}..${c.max ?? ""}`;
    if (isEvent(c)) return `event:${c.in.join(",")}@${c.within}${c.confirmed ? "!" : ""}`;
    return isSet(c) ? `${c.id}:${c.in.join(",")}` : c.id;
  }).join(";");
}

export function decodeFilters(text: string): Filters {
  const number = (s: string | undefined) => (s && s.trim() !== "" ? Number(s) : null);
  const list = (s: string) => s.split(",").filter(Boolean);
  const conds = text.split(";").map((part) => {
    const cut = part.indexOf(":");
    const id = cut < 0 ? part : part.slice(0, cut);
    const value = cut < 0 ? "" : part.slice(cut + 1);
    const type = Object.hasOwn(FIELDS, id) ? FIELDS[id as CondId].type : null;
    if (type === "range") {
      const [min, max] = value.split("..");
      return { id, min: number(min), max: number(max) };
    }
    if (type === "event") {
      const [kinds, within = ""] = value.split("@");
      return { id, in: list(kinds), within: parseInt(within, 10), confirmed: within.endsWith("!") };
    }
    return type === "set" ? { id, in: list(value) } : { id };
  });
  return normalizeFilters({ v: 2, conds });
}

// ---- Biểu đồ phân bố của một điều kiện số

export const HIST_BINS = 38;

/** Giá trị <-> vị trí 0–1 trên biểu đồ phân bố (thang log với tiền, giá). */
export function scaleOf(field: RangeField) {
  const [a, b] = field.domain;
  const f = field.log ? Math.log10 : (x: number) => x;
  const lo = f(a), hi = f(b);
  return {
    pos: (v: number) => Math.min(1, Math.max(0, (field.log && v <= 0 ? 0 : (f(v) - lo) / (hi - lo)))),
    value: (p: number) => (field.log ? 10 ** (lo + p * (hi - lo)) : lo + p * (hi - lo)),
  };
}

/** Làm tròn giá trị khi kéo: thang log giữ hai chữ số có nghĩa, thang thường theo độ rộng của khoảng. */
export function niceValue(field: RangeField, v: number): number {
  if (field.whole) return Math.round(v);
  if (field.log) {
    const e = 10 ** (Math.floor(Math.log10(v)) - 1);
    return Number((Math.round(v / e) * e).toPrecision(2));
  }
  const width = field.domain[1] - field.domain[0];
  const step = width >= 120 ? 1 : width >= 30 ? 0.5 : 0.1;
  return Number((Math.round(v / step) * step).toFixed(2)) || 0;
}

/** Vạch chia trên trục bản đồ: thang log là các lũy thừa của 10, thang thường tối đa 9 vạch số tròn. */
export function axisTicks(field: RangeField): number[] {
  const [a, b] = field.domain;
  const out: number[] = [];
  if (field.log) {
    for (let e = Math.ceil(Math.log10(a)); 10 ** e <= b; e++) out.push(10 ** e);
    return out;
  }
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => (b - a) / s <= 8) ?? 100;
  for (let v = Math.ceil(a / step) * step; v <= b; v += step) out.push(v);
  return out;
}

/** Vùng khoanh trên bản đồ, tính theo vị trí 0–1 trên một trục -> khoảng số. Chạm mép trục thì không giới hạn phía đó, vì giá trị
 *  ngoài khoảng vẽ cũng nằm ở mép. */
export function regionCond(id: RangeId, from: number, to: number): RangeCond {
  const scale = scaleOf(FIELDS[id]);
  const edge = (p: number, open: boolean) => (open ? null : niceValue(FIELDS[id], scale.value(p)));
  return { id, min: edge(from, from <= 0.004), max: edge(to, to >= 0.996) };
}
/** Đặt hai khoảng của vùng khoanh vào bộ lọc: thay điều kiện cùng loại tại chỗ, chưa có thì thêm vào cuối. Khoảng không giới hạn phía
 *  nào thì bỏ. */
export function withRanges(f: Filters, ranges: RangeCond[]): Filters {
  return ranges.reduce((acc, c) => (!isActive(c) ? removeCond(acc, c.id) : acc.conds.some((x) => x.id === c.id) ? replaceCond(acc, c) : { v: 2, conds: [...acc.conds, c] }), f);
}

export interface Histogram {
  /** Mỗi cột: số mã, và số mã nằm trong khoảng đang chọn */
  bins: { n: number; inside: number }[];
  max: number;
  /** Mã không có số này */
  missing: number;
  median: number | null;
}
export function histogram(rows: ScanRow[], c: RangeCond): Histogram {
  const scale = scaleOf(FIELDS[c.id]);
  const bins = Array.from({ length: HIST_BINS }, () => ({ n: 0, inside: 0 }));
  const values: number[] = [];
  let missing = 0;
  for (const r of rows) {
    const v = numValue(r, c.id);
    if (v == null) {
      missing++;
      continue;
    }
    values.push(v);
    const bin = bins[Math.min(HIST_BINS - 1, Math.floor(scale.pos(v) * HIST_BINS))];
    bin.n++;
    if (passes(r, c)) bin.inside++;
  }
  values.sort((a, b) => a - b);
  const mid = values.length >> 1;
  const median = !values.length ? null : values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  return { bins, max: Math.max(1, ...bins.map((b) => b.n)), missing, median };
}

/** "10", "-2,5", "1.234,5", "10.000" -> số; "10.5" vẫn đọc là 10,5; rỗng -> null; sai -> undefined. */
export function parseNumber(raw: string): number | null | undefined {
  const t = raw.trim().replace(/\s/g, "").replace(/^−/, "-");
  if (!t) return null;
  const s = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^[-+]?[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? Number(s) : undefined;
}

// ---- Sắp xếp

export type SortKey = "symbol" | RangeId | "stage_group" | "confidence_rank" | "sector" | "vol20";
export interface Sort { key: SortKey; dir: 1 | -1 }
export const DEFAULT_SORT: Sort = { key: "value20", dir: -1 };

/** Bấm tiêu đề cột: cột chữ, cột "càng nhỏ càng gần" (cách xác nhận, vào pha) xếp tăng dần trước; cột số khác giảm dần. */
export const firstDir = (key: SortKey): 1 | -1 => (["symbol", "stage_group", "sector", "confirm_pct", "phase_age", "ltsr_ago"].includes(key) ? 1 : -1);

export const SORT_OPTIONS: { key: SortKey; dir: 1 | -1; label: string }[] = [
  { key: "value20", dir: -1, label: "GTGD ↓" },
  { key: "cap", dir: -1, label: "Vốn hóa ↓" },
  { key: "day_pct", dir: -1, label: "Tăng trong phiên ↓" },
  { key: "rs60", dir: -1, label: "RS 60 phiên ↓" },
  { key: "sma_fast_pct", dir: -1, label: "So SMA50 ↓" },
  { key: "confirm_pct", dir: 1, label: "Cách xác nhận ↑" },
  { key: "phase_age", dir: 1, label: "Mới đổi pha trước" },
  { key: "symbol", dir: 1, label: "Mã A→Z" },
];

/** Sắp xếp; giá trị trống luôn ở cuối, bất kể chiều. `sectors`: tên ngành theo id. */
export function sortRows(rows: ScanRow[], { key, dir }: Sort, sectors?: ReadonlyMap<string, string>): ScanRow[] {
  const value = (r: ScanRow): string | number | null => {
    if (key === "symbol") return r.symbol;
    if (key === "sector") return sectors?.get(r.sector) ?? r.sector;
    if (key === "stage_group") return STAGE_OPTIONS.findIndex((o) => o.id === r.stage_group);
    if (key === "vol20" || key === "confidence_rank") return r[key];
    return numValue(r, key);
  };
  return rows.map((r) => ({ r, v: value(r) })).sort((a, b) => {
    if (a.v == null || b.v == null) return a.v == null ? (b.v == null ? 0 : 1) : -1;
    const d = typeof a.v === "string" ? a.v.localeCompare(b.v as string, "vi") : a.v - (b.v as number);
    return dir * d || a.r.symbol.localeCompare(b.r.symbol);
  }).map((x) => x.r);
}
