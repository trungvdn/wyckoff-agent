// Kiểu dữ liệu và cách viết số của bốn mục dùng chung hai trang Vĩ mô: Chỉ số, Bản đồ nhiệt, Tác động, Lịch
// (docs/macro.md#chỉ-số). Mọi con số do API tính (wyckoff/macro_lab.py, macro_heat.py, macro_impact.py, macro_agenda.py);
// ở đây chỉ định dạng.
import { useCallback, useEffect, useState } from "react";
import { fmtDec1, fmtDec2, fmtInt } from "@/lib/format";
import { macroBps, macroChange, macroValue } from "@/lib/macro";
import { worldChange, worldValue } from "@/lib/macroWorld";
import type { MacroChangeKind, MacroFreq, MacroRegion } from "@/lib/types";

export interface LabPage {
  groups: { name: string; keys: string[] }[]; short: Record<string, string>; say: Record<string, string | null>;
  /** thay đổi viết bằng bps; vẽ bậc thang */
  rates: string[]; stairs: string[];
  /** chỉ số của cả hai vùng đủ kỳ để đặt cạnh */
  compare: { key: string; name: string; region: MacroRegion }[];
}
export interface LabWindow {
  /** số năm, 0 là toàn bộ lịch sử */
  years: number; start: number; n: number;
  min: { period: string; value: number }; max: { period: string; value: number }; median: number;
  /** % số kỳ khác trong khoảng thấp hơn kỳ mới nhất, null khi cả khoảng đi ngang */
  above: number | null;
}
export interface LabSeries {
  key: string; name: string; short: string; unit: string; freq: "M" | "Q"; native_freq: MacroFreq; change_kind: MacroChangeKind;
  rate: boolean; stairs: boolean; aggregation: string | null; desc: string; source: string | null; partial: boolean;
  points: [string, number][]; windows: LabWindow[];
  recent: { period: string; value: number; change: number | null }[]; recent_kind: "period" | "decision";
}

/** [YYYY-MM, giá trị, bậc cao thấp, bậc thay đổi, % số kỳ thấp hơn, thay đổi so kỳ trước] */
export type HeatCell = [string, number, number | null, number | null, number | null, number | null];
export interface HeatRow {
  key: string; name: string; group: string; unit: string; freq: "M" | "Q"; change_kind: MacroChangeKind; value: number; period: string;
  late: boolean; cells: HeatCell[];
}
export interface HeatMapData { region: MacroRegion; last: string; months: number; lead: { title: string; text: string }; rows: HeatRow[] }

export type Effect = "support" | "pressure" | "mixed" | "watch" | "unknown";
export interface ImpactFactor {
  key: string; name: string; origin: MacroRegion; state: "active" | "idle" | "stale" | "empty"; dir: "up" | "down" | "flat"; move: string;
  happened: string; note: string; flow: string[]; change_if: string;
}
export interface ImpactSector { key: string; name: string; cells: Record<string, { effect: Effect; why: string }> }
export interface ImpactData { factors: ImpactFactor[]; sectors: ImpactSector[]; labels: Record<Effect, string> }

export interface AgendaEvent {
  id: string; region: MacroRegion; item: string; short: string; name: string; date: string; time: string | null; days: number; past: boolean;
  status: "published" | "missing" | "held" | "released" | null; estimated: boolean; off_day: string | null; source: string; big: boolean;
  card: string | null; unit: string | null; value: number | null; metric: string | null; prev: { period: string; value: number } | null;
  meaning: string; note: string; spark: [string, number][];
}
export interface AgendaData { today: string; ahead: number; back: number; events: AgendaEvent[]; lead: Record<MacroRegion, string> }

/** Yếu tố ở tab Tác động ứng với một chỉ số; không có thì chỉ số đó chưa nằm trong bảng. */
export const FACTOR_OF: Record<string, string> = {
  vn_gdp_yoy: "growth", vn_pmi: "growth", vn_cpi_yoy: "inflation", vn_refi_rate: "monetary", vn_rediscount_rate: "monetary",
  vn_central_rate: "fx", vn_usd_avg: "fx", usd_broad: "usd", us_fed_rate: "fed", us_10y: "yield", brent: "oil", vix: "vix",
  usd_cny: "cny", copper: "copper", iron_ore: "iron_ore",
};
/** Dòng lịch công bố của một chỉ số, khi lịch ghi theo tên khác. */
const ITEM_OF: Record<string, string> = {
  vn_exports: "vn_trade", vn_imports: "vn_trade", vn_trade_balance: "vn_trade", us_core_cpi_yoy: "us_cpi_yoy", us_nfp: "us_unrate",
  us_core_pce_yoy: "us_pce", us_gdp_qoq: "us_gdp", us_fed_rate: "fomc",
};
export const agendaItem = (key: string) => ITEM_OF[key] ?? key;

const isVn = (key: string) => key.startsWith("vn_");
/** Giá trị kèm đơn vị: 3,14%, 52,1 điểm, 4,24 tỷ USD, 25.659 đ; VN-Index hai chữ số thập phân. */
export function labValue(v: number | null | undefined, unit: string, key: string): string {
  if (v == null) return "—";
  if (key === "vnindex") return `${fmtDec2(v)} điểm`;
  return isVn(key) ? macroValue(v, unit) : worldValue(v, unit, key);
}
/** Giá trị gọn trong ô, trong danh sách: chỉ giữ dấu %, bỏ đơn vị khác. */
export function labShort(v: number | null | undefined, unit: string, key: string): string {
  if (v == null) return "—";
  if (key === "vnindex") return fmtInt(v);
  if (unit === "triệu USD") return fmtDec2(v / 1000);
  if (unit === "VND" || unit === "USD/tấn" || unit === "nghìn việc làm") return fmtInt(v);
  if (unit === "điểm") return fmtDec1(v);
  return unit === "USD/thùng" ? fmtDec2(v) : labValue(v, unit, key);
}
export function labChange(c: number | null | undefined, s: { key: string; unit: string; change_kind: MacroChangeKind; rate: boolean }): string {
  if (c == null) return "—";
  if (Math.abs(c) < (s.rate ? 0.005 : 1e-9)) return "Không đổi";   // dưới nửa điểm cơ bản: viết ra là 0 bps
  if (!isVn(s.key)) return worldChange(c, s.change_kind, s.unit, s.rate);
  return s.rate ? macroBps(c) : macroChange(c, s.change_kind, s.unit);
}
/** Đơn vị ghi cạnh trục và tên chuỗi. */
export const labUnit = (unit: string) => (unit === "triệu USD" ? "tỷ USD" : unit === "VND" ? "đồng" : unit === "chỉ số" ? "điểm" : unit);
/** Đơn vị ghi nhỏ cạnh số gọn trong danh sách, bản đồ nhiệt. %, điểm, cặp tỷ giá thì tên đã nói rõ. */
export const labSide = (unit: string) => (["%", "điểm", "chỉ số", "CNY", "JPY", "USD", ""].includes(unit) ? "" : unit === "nghìn việc làm" ? "nghìn" : labUnit(unit));
/** Số thứ tự tháng, để đặt điểm lên trục thời gian. */
export const monthIndex = (p: string) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)) - 1;

// Kết quả đã tải giữ trong bộ nhớ trang: chuyển qua lại chỉ số, tab không tải lại. Khóa kèm ngày cập nhật của trang.
const cache = new Map<string, unknown>();
/** Tải một lần cho mỗi khóa. `key` null thì chưa tải. Lỗi không lưu, `retry` tải lại. */
export function useOnce<T>(key: string | null, load: () => Promise<T>): { data: T | null; error: string | null; retry: () => void } {
  const [, bump] = useState(0);
  const [failed, setFailed] = useState<{ key: string; text: string } | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!key || cache.has(key)) return;
    let live = true;
    load().then((v) => { cache.set(key, v); if (live) { setFailed(null); bump((n) => n + 1); } })
      .catch((e: unknown) => { if (live) setFailed({ key, text: e instanceof Error && e.name === "ApiError" ? e.message : "Không tải được số liệu" }); });
    return () => { live = false; };
    // `load` dựng lại mỗi lần vẽ, `key` đã nói đủ cần tải gì
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, turn]);
  const retry = useCallback(() => { setFailed(null); setTurn((n) => n + 1); }, []);
  return { data: key ? (cache.get(key) as T | undefined) ?? null : null, error: failed && failed.key === key ? failed.text : null, retry };
}
