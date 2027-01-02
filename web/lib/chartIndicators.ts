// Chỉ báo người dùng chọn trên biểu đồ trang Phương pháp Wyckoff (#106): danh mục, giới hạn chu kỳ (khớp wyckoff/chart_indicators.py),
// lựa chọn nhớ trên trình duyệt này. Số do server tính, ở đây không tính chỉ báo.
import { useSyncExternalStore } from "react";
import { fmtInt } from "./format";
import { readStore, writeStore } from "./wyckoffPro";

export type IndicatorKind = "ema" | "sma" | "bb" | "vp" | "rsi" | "macd";
/** `color` là số thứ tự token `--color-ind-*`, chỉ dùng cho đường trên giá: giữ nguyên khi xóa đường khác. EMA có hai đường, đường chậm lấy màu kế tiếp */
export interface Indicator { kind: IndicatorKind; params: number[]; color: number }

export const MAX_ITEMS = 8;          // mọi loại cộng lại
export const COLORS = 6;

interface Param { label: string; min: number; max: number; step: number }
const period = (label: string): Param => ({ label, min: 2, max: 250, step: 1 });

export const CATALOG: Record<IndicatorKind, { name: string; short: string; lane: boolean; multiple: boolean; params: Param[]; defaults: number[][] }> = {
  ema: { name: "EMA nhanh và chậm, chấm điểm cắt", short: "EMA", lane: false, multiple: true, params: [period("Nhanh"), period("Chậm")], defaults: [[10, 20], [20, 50], [50, 200]] },
  sma: { name: "SMA, đường trung bình đơn giản", short: "SMA", lane: false, multiple: true, params: [period("Chu kỳ")], defaults: [[50], [20], [200], [100]] },
  bb: { name: "Dải Bollinger", short: "BB", lane: false, multiple: false, params: [period("Chu kỳ"), { label: "Độ lệch chuẩn", min: 0.5, max: 5, step: 0.5 }], defaults: [[20, 2]] },
  vp: {
    name: "Volume Profile, khối lượng theo mức giá", short: "VP", lane: false, multiple: false,
    params: [{ label: "Số nến", min: 20, max: 500, step: 1 }, { label: "Số mức", min: 10, max: 60, step: 1 }], defaults: [[120, 24]],
  },
  rsi: { name: "RSI, sức mạnh tương đối", short: "RSI", lane: true, multiple: false, params: [period("Chu kỳ")], defaults: [[14]] },
  macd: { name: "MACD, theo % giá", short: "MACD", lane: true, multiple: false, params: [period("Nhanh"), period("Chậm"), period("Tín hiệu")], defaults: [[12, 26, 9]] },
};
export const KINDS = Object.keys(CATALOG) as IndicatorKind[];

export const indicatorId = (x: Pick<Indicator, "kind" | "params">) => `${x.kind}-${x.params.join("-")}`;
export const indicatorLabel = (x: Pick<Indicator, "kind" | "params">) => `${CATALOG[x.kind].short} ${x.params.map((p) => (Number.isInteger(p) ? fmtInt(p) : String(p).replace(".", ","))).join(x.kind === "ema" ? "/" : ", ")}`;

/** Câu lỗi khi tham số không dùng được; null là dùng được. */
export function paramError(kind: IndicatorKind, params: number[]): string | null {
  const bad = CATALOG[kind].params.find((p, i) => { const v = params[i]; return !Number.isFinite(v) || v < p.min || v > p.max || (p.step === 1 && !Number.isInteger(v)); });
  if (bad) return `${bad.label}: nhập từ ${String(bad.min).replace(".", ",")} đến ${fmtInt(bad.max)}.`;
  return (kind === "ema" || kind === "macd") && params[0] >= params[1] ? "Chu kỳ nhanh phải nhỏ hơn chu kỳ chậm." : null;
}

/** Làn dưới và Volume Profile không lấy màu trong bộ màu của các đường. */
const colored = (kind: IndicatorKind) => !CATALOG[kind].lane && kind !== "vp";

/** Các màu một đường trên giá đang dùng: EMA hai đường hai màu liền nhau. */
export const colorsOf = (kind: IndicatorKind, color: number) => (!colored(kind) ? [] : kind === "ema" ? [color, (color % COLORS) + 1] : [color]);

const freeColor = (items: Indicator[], kind: IndicatorKind) => {
  const used = items.flatMap((x) => colorsOf(x.kind, x.color));
  return Array.from({ length: COLORS }, (_, i) => i + 1).find((c) => colorsOf(kind, c).every((k) => !used.includes(k))) ?? (used.length % COLORS) + 1;
};

/** Thêm một chỉ báo với chu kỳ mặc định chưa dùng; không thêm được (đã đủ, đã có) thì trả lại danh sách cũ. */
export function addIndicator(items: Indicator[], kind: IndicatorKind): Indicator[] {
  const spec = CATALOG[kind];
  if (items.length >= MAX_ITEMS || (!spec.multiple && items.some((x) => x.kind === kind))) return items;
  const params = spec.defaults.find((p) => !items.some((x) => indicatorId(x) === indicatorId({ kind, params: p })));
  return params ? [...items, { kind, params, color: colored(kind) ? freeColor(items, kind) : 0 }] : items;
}

/** Hỏng, lạ hoặc ngoài khoảng thì bỏ mục đó. */
export function parseIndicators(raw: string | null): Indicator[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    const out: Indicator[] = [];
    for (const x of v as Partial<Indicator>[]) {
      const kind = x?.kind;
      if (!kind || !KINDS.includes(kind) || !Array.isArray(x.params) || x.params.length !== CATALOG[kind].params.length || paramError(kind, x.params)) continue;
      const item = { kind, params: x.params, color: !colored(kind) ? 0 : Number.isInteger(x.color) && x.color! >= 1 && x.color! <= COLORS ? x.color! : freeColor(out, kind) };
      if (out.length < MAX_ITEMS && !out.some((o) => indicatorId(o) === indicatorId(item) || (!CATALOG[kind].multiple && o.kind === kind))) out.push(item);
    }
    return out;
  } catch {
    return [];
  }
}

/** Chỉ là lựa chọn hiển thị, không có mã hay dữ liệu nào nên dùng chung cho mọi tài khoản trên máy. */
const KEY = "wyckoff:pro:indicators";
const NONE: Indicator[] = [];
let saved: Indicator[] | undefined;
const listeners = new Set<() => void>();
const current = () => (saved ??= parseIndicators(readStore(KEY)));
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const save = (next: Indicator[]) => {
  saved = next;
  writeStore(KEY, JSON.stringify(next));
  listeners.forEach((f) => f());
};

export function useSavedIndicators(): [Indicator[], (next: Indicator[]) => void] {
  return [useSyncExternalStore(subscribe, current, () => NONE), save];
}
