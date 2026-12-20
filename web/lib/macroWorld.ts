// Trang Vĩ mô Thế giới V1.0 (#83, 18/12/2026): kiểu dữ liệu của wyckoff/macro_world.py, cách viết số (lãi suất đổi
// bằng bps, giá tài sản bằng %), nhóm chỉ số và tùy chọn lưu ở trình duyệt (ghim, xem gần đây). Mọi con số do API
// tính; ở đây chỉ định dạng.
import { useCallback, useSyncExternalStore } from "react";
import { fmtDate, fmtDec1, fmtDec2, fmtInt } from "@/lib/format";
import type { MacroChangeKind, MacroFreq, MacroIndicator } from "@/lib/types";

export type Horizon = "1d" | "1w" | "1m" | "3m" | "ytd" | "1y";
export type WorldRes = "day" | "week" | "month" | "quarter" | "year";
export type WorldGroup = "monetary" | "yields" | "fx" | "growth" | "inflation" | "commodities";
export type PulseState = "support" | "pressure" | "neutral";

export interface HorizonChange { ref_period: string; ref_value: number; change: number | null }

/** Mô hình thống nhất của một chỉ số (wyckoff/macro_world.py `metric`). */
export interface WorldMetric {
  latest_value: number | null;
  latest_date: string | null;
  previous_value: number | null;
  previous_date: string | null;
  change: number | null;
  /** phiên liền trước, tháng liền trước, quý liền trước */
  change_basis: string;
  frequency: MacroFreq;
  aggregation: string;
  /** chuỗi ngày: cách gộp khi biểu đồ xem theo tháng (Bình quân tháng, Cuối tháng) */
  chart_aggregation: string | null;
  unit: string;
  source: string | null;
  release_date: string | null;
  release_estimated: boolean;
  updated_at: string | null;
  freshness: string | null;
  /** tháng của ngày xem chưa hết: bình quân tháng đó là tạm tính */
  partial_month: boolean;
  horizons: Record<Horizon, HorizonChange | null>;
  pct5y: { pct: number; n: number; first: string; last: string; min: number; max: number } | null;
  trend: { dir: "up" | "down" | "flat"; n: number; basis: string; through: string; word: string } | null;
  /** lãi suất, lợi suất (%): thay đổi viết bằng bps */
  rate: boolean;
  spark: { p: string; v: number }[];
  spark_basis: string;
}

export interface PulseGroup {
  key: WorldGroup; label: string; state: PulseState; state_label: string; headline: string; text: string;
  lead: string; drivers: string[]; basis: string; strength: number; period: string | null; stale: boolean;
  /** cụm từ ngắn cho tiêu đề Tổng quan ("USD mạnh lên"), tên chỉ số dẫn, thay đổi gọn kèm khoảng ("+2,49%", "1T") */
  short: string; lead_name: string; delta: { text: string; h: string; dir: "up" | "down" | "flat" | null };
}

export type RegimeTone = "favorable" | "neutral" | "mixed" | "caution" | "high";
export interface WorldPulse {
  overall: { state: PulseState; tone: RegimeTone; label: string; counts: Record<PulseState, number> } | null;
  /** tiêu đề ghép hai diễn biến mạnh nhất (wyckoff/macro_world.py `headline`) */
  headline: string;
  groups: PulseGroup[];
  key: WorldGroup[];
  support: WorldGroup[];
  pressure: WorldGroup[];
  basis: string;
}

export type ImpactEffect = "support" | "pressure" | "mixed" | "neutral";
export interface WorldSync { gap_days: number | null; warn: boolean; kind: "ok" | "gap" | "freq" | "effective"; note: string }
export interface WorldImpact {
  key: string; factor: string; lead: string; channel: string; sectors: string; mechanism: string; benefit: string;
  pressure: string; change_if: string; links: { label: string; href: string }[]; move: string;
  /** chiều số học của biến động (vượt ngưỡng) — khác `effect` là tác động kinh tế dự kiến tới Việt Nam */
  direction: "up" | "down" | "flat"; change: number | null; change_kind: MacroChangeKind; freq: MacroFreq;
  effect: ImpactEffect; effect_label: string; short: string; flow: string[]; sector_list: string[]; threshold: number;
  level: 1 | 2 | 3; horizon: Horizon | "level"; value: number; unit: string;
  period: string; source: string | null; stale: boolean;
  vn: {
    key: string; name: string; value: number; unit: string; period: string; freq: MacroFreq; sync: WorldSync;
    /** số thế giới tại ngày quan sát của số Việt Nam (khi hai số lệch ngày) */
    world_at_vn: { period: string; value: number } | null;
  } | null;
}

export interface WorldHeatCell extends HorizonChange { tone: number | null; z: number | null }
export interface WorldHeatRow {
  key: string; name: string; unit: string; freq: MacroFreq; change_kind: MacroChangeKind; rate: boolean;
  group: WorldGroup; value: number; date: string; cells: Record<Horizon, WorldHeatCell | null>;
  pct5y: WorldMetric["pct5y"]; source: string | null; stale: boolean;
}

export interface WorldData {
  pulse: WorldPulse;
  impact: WorldImpact[];
  heatmap: { horizons: Horizon[]; labels: Record<Horizon, string>; groups: Record<WorldGroup, string>; rows: WorldHeatRow[]; basis: string };
  sources: { key: string; name: string; series: string; freq: MacroFreq; unit: string; source: string; desc: string }[];
}

export interface WorldPoint { period: string; value: number; idx?: number; partial?: boolean; last_obs?: string; n?: number }
export interface WorldStats {
  last: WorldPoint; first: WorldPoint; max: WorldPoint; min: WorldPoint; avg: number; median: number;
  change: number | null; pct: number | null; n: number; streak: { dir: "up" | "down" | "flat"; n: number } | null;
  partial_last: boolean;
}
export interface WorldSeriesLine {
  key: string; name: string; unit: string; freq: MacroFreq; change_kind: MacroChangeKind; rebase: boolean;
  source: string | null; desc?: string; year_agg?: string; points: WorldPoint[];
  available: { first: string | null; last: string | null }; stats: WorldStats | null;
  base_invalid?: boolean; base_period?: string;
}
/** Mốc cần làm nổi trên biểu đồ tab Chỉ số khi mở từ một sự kiện (ngăn Lịch kinh tế): ngày, hoặc kỳ số liệu của lần
 *  công bố (cùng dạng `period` của điểm), và nhãn ngắn. */
export interface ChartFocus { date: string; label: string }
/** Chọn chỉ số từ tab khác: `withKey` thêm chuỗi so sánh, `focus` bật Mốc sự kiện và làm nổi một mốc. */
export type WorldPick = (k: string, withKey?: string, focus?: ChartFocus) => void;

export interface WorldSeries {
  res: WorldRes; start: string | null; end: string | null; series: WorldSeriesLine[]; base: string | null;
  events: { date: string; kind: "fomc" | "cpi" | "nfp" | "policy"; label: string }[];
}

export const HORIZON_SHORT: Record<Horizon, string> = { "1d": "1D", "1w": "1W", "1m": "1M", "3m": "3M", ytd: "YTD", "1y": "1Y" };

/** Nhóm chỉ số dùng chung Tổng quan, Heatmap và tab Chỉ số (trùng 6 nhóm của Bức tranh vĩ mô toàn cầu). */
export const WORLD_GROUPS: { key: WorldGroup; label: string }[] = [
  { key: "monetary", label: "Chính sách tiền tệ" },
  { key: "yields", label: "Lợi suất và thanh khoản" },
  { key: "fx", label: "Tiền tệ và tỷ giá" },
  { key: "growth", label: "Tăng trưởng và việc làm" },
  { key: "inflation", label: "Lạm phát" },
  { key: "commodities", label: "Hàng hóa và rủi ro" },
];

const GROUP_OF: Record<string, WorldGroup> = {
  us_fed_rate: "monetary", ecb_rate: "monetary",
  us_3m: "yields", us_2y: "yields", us_10y: "yields", us_10y2y: "yields", us_10y3m: "yields",
  usd_broad: "fx", eur_usd: "fx", usd_cny: "fx", usd_jpy: "fx",
  us_unrate: "growth", us_nfp: "growth", us_gdp_qoq: "growth",
  us_cpi_yoy: "inflation", us_core_cpi_yoy: "inflation", us_core_pce_yoy: "inflation",
  brent: "commodities", wti: "commodities", copper: "commodities", iron_ore: "commodities", vix: "commodities",
};
export const worldGroup = (key: string): WorldGroup => GROUP_OF[key] ?? "commodities";

/** Mã quốc tế hiển thị cạnh tên (tìm kiếm theo mã); Broad USD Index của Fed không phải DXY. */
export const WORLD_CODE: Record<string, string> = {
  us_fed_rate: "EFFR", ecb_rate: "ECB DFR", us_3m: "US3M", us_2y: "US2Y", us_10y: "US10Y", us_10y2y: "10Y–2Y",
  us_10y3m: "10Y–3M", usd_broad: "USD Broad", eur_usd: "EUR/USD", usd_cny: "USD/CNY", usd_jpy: "USD/JPY",
  us_unrate: "UNRATE", us_nfp: "NFP", us_gdp_qoq: "US GDP", us_cpi_yoy: "US CPI", us_core_cpi_yoy: "Core CPI",
  us_core_pce_yoy: "Core PCE", brent: "Brent", wti: "WTI", copper: "Copper", iron_ore: "Iron Ore", vix: "VIX",
};
/** Tên tiếng Anh để tìm kiếm. */
const WORLD_EN: Record<string, string> = {
  us_fed_rate: "fed funds rate", ecb_rate: "ecb deposit rate", us_3m: "treasury bill 3 month", us_2y: "treasury yield 2 year",
  us_10y: "treasury yield 10 year", us_10y2y: "yield spread curve", us_10y3m: "yield spread curve", usd_broad: "dollar index",
  eur_usd: "euro", usd_cny: "yuan renminbi", usd_jpy: "yen", us_unrate: "unemployment rate", us_nfp: "nonfarm payrolls jobs",
  us_gdp_qoq: "gross domestic product growth", us_cpi_yoy: "consumer price inflation", us_core_cpi_yoy: "core inflation",
  us_core_pce_yoy: "personal consumption expenditures", brent: "crude oil", wti: "crude oil", copper: "copper metal",
  iron_ore: "iron ore steel", vix: "volatility fear",
};

const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
/** Tìm theo tên tiếng Việt (không dấu cũng được), tên tiếng Anh, mã quốc tế. */
export function worldMatch(c: MacroIndicator, q: string): boolean {
  const t = strip(q.trim());
  if (!t) return true;
  return [c.name, WORLD_EN[c.key] ?? "", WORLD_CODE[c.key] ?? "", c.key].some((s) => strip(s).includes(t));
}

const N4 = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Giá trị kèm đơn vị theo quy ước từng loại: lãi suất 4,14%; tỷ giá USD/CNY 4 chữ số; giá dầu USD/thùng. */
export function worldValue(v: number | null | undefined, unit: string, key?: string): string {
  if (v == null) return "—";
  if (unit === "%") return `${fmtDec2(v)}%`;
  if (key === "eur_usd" || key === "usd_cny") return N4.format(v);
  if (unit === "nghìn việc làm") return `${v > 0 ? "+" : ""}${fmtInt(v)}K`;
  if (unit === "USD/tấn") return `${fmtInt(v)} USD/tấn`;
  if (unit === "USD/thùng") return `${fmtDec2(v)} USD/thùng`;
  if (unit === "chỉ số" || unit === "CNY" || unit === "JPY" || unit === "USD") return fmtDec2(v);
  return `${fmtDec2(v)} ${unit}`;
}

/** Số và đơn vị tách để đơn vị in nhỏ hơn. */
export function worldParts(v: number | null | undefined, unit: string, key?: string): { num: string; unit: string } {
  if (v == null) return { num: "—", unit: "" };
  if (unit === "%") return { num: fmtDec2(v), unit: "%" };
  if (key === "eur_usd" || key === "usd_cny") return { num: N4.format(v), unit: "" };
  if (unit === "nghìn việc làm") return { num: `${v > 0 ? "+" : ""}${fmtInt(v)}`, unit: "nghìn việc làm" };
  if (unit === "USD/tấn") return { num: fmtInt(v), unit: "USD/tấn" };
  if (unit === "USD/thùng") return { num: fmtDec2(v), unit: "USD/thùng" };
  if (unit === "chỉ số" || unit === "CNY" || unit === "JPY" || unit === "USD") return { num: fmtDec2(v), unit: unit === "chỉ số" ? "điểm" : unit };
  return { num: fmtDec2(v), unit };
}

/** Thay đổi: lãi suất, lợi suất (%, điểm %) viết bps (1 điểm % = 100 bps); % thay đổi; chênh lệch tuyệt đối. */
export function worldChange(c: number | null | undefined, kind: MacroChangeKind, unit: string, rate: boolean, unsigned = false): string {
  if (c == null) return "—";
  // `unsigned`: chỉ độ lớn, dùng khi đã có mũi tên ▲ ▼ chỉ chiều (thẻ KPI, đầu biểu đồ); bảng giữ dấu + −
  const sign = unsigned ? "" : c > 0 ? "+" : c < 0 ? "−" : "";
  const a = Math.abs(c);
  if (kind === "pt" && rate) return `${sign}${fmtInt(Math.round(a * 100))} bps`;
  if (kind === "pt") return `${sign}${fmtDec2(a)} điểm %`;
  if (kind === "pct") return `${sign}${fmtDec2(a)}%`;
  if (unit === "nghìn việc làm") return `${sign}${fmtInt(a)}K`;
  return `${sign}${fmtDec2(a)}`;
}

/** Chiều số học của thay đổi (không phải tốt hay xấu): mũi tên đi kèm chữ để không chỉ dựa vào màu. */
export const dirOf = (c: number | null | undefined): "up" | "down" | "flat" | null =>
  c == null ? null : Math.abs(c) < 1e-9 ? "flat" : c > 0 ? "up" : "down";
export const ARROW = { up: "▲", down: "▼", flat: "■" } as const;
export const DIR_WORD = { up: "Tăng", down: "Giảm", flat: "Đi ngang" } as const;
export const dirTone = (d: "up" | "down" | "flat" | null) => (d === "up" ? "text-pos" : d === "down" ? "text-neg" : "text-muted");

/** Khoảng so sánh viết đủ chữ cho nhãn ngắn của server ("1T" -> "1 tháng", "3T", "1N", "1D"); nhãn khác giữ nguyên
 *  (ví dụ "kỳ họp"). Chỉ đổi cách viết, không suy ra kỳ so sánh. */
export function horizonWord(h: string): string {
  const m = /^(\d+)\s*([DWTNQ])$/i.exec(h.trim());
  if (!m) return h;
  const unit = { D: "phiên", W: "tuần", T: "tháng", N: "năm", Q: "quý" }[m[2].toUpperCase() as "D" | "W" | "T" | "N" | "Q"];
  return `${m[1]} ${unit}`;
}

/** Ngày quan sát: chuỗi ngày dd/mm/yyyy, tháng T11/2026, quý Q3/2026. */
export function worldPeriod(p: string | null | undefined, freq: MacroFreq): string {
  if (!p) return "—";
  if (freq === "D" || p.length > 10) return fmtDate(p);
  if (freq === "Q") return `Q${Math.ceil(Number(p.slice(5, 7)) / 3)}/${p.slice(0, 4)}`;
  return `T${Number(p.slice(5, 7))}/${p.slice(0, 4)}`;
}

/** Câu xu hướng có ghi cơ sở: "Tăng 5 tháng liên tiếp (bình quân tháng)". */
export function trendText(t: WorldMetric["trend"]): string | null {
  if (!t || t.n < 2) return null;
  const dir = { up: "Tăng", down: "Giảm", flat: "Đi ngang" }[t.dir];
  const basis = t.basis.startsWith("từng") ? "" : ` (${t.basis})`;
  return `${dir} ${t.n} ${t.word} liên tiếp${basis}`;
}

/** Câu phân vị: "Cao hơn 87% số quan sát trong 5 năm qua". */
export function pctText(p: WorldMetric["pct5y"]): string | null {
  if (!p) return null;
  return `Cao hơn ${fmtDec1(p.pct)}% số quan sát trong 5 năm qua`;
}

/** Màu tác động kinh tế (tab Tác động Việt Nam): hỗ trợ xanh, gây áp lực đỏ, phân hóa vàng, trung tính xám. */
export const EFFECT_TONE: Record<ImpactEffect, { text: string; bg: string; dot: string }> = {
  support: { text: "text-pos", bg: "bg-pos/10", dot: "bg-pos" },
  pressure: { text: "text-neg", bg: "bg-neg/10", dot: "bg-neg" },
  mixed: { text: "text-notice-warn", bg: "bg-notice-warn/10", dot: "bg-notice-warn" },
  neutral: { text: "text-fg-2", bg: "bg-raised", dot: "bg-muted" },
};
export const LEVEL_LABEL = { 1: "Thấp", 2: "Vừa", 3: "Cao" } as const;
export const REGIME_TONE: Record<RegimeTone, { text: string; bg: string; dot: string }> = {
  favorable: { text: "text-pos", bg: "bg-pos/10", dot: "bg-pos" },
  neutral: { text: "text-fg-2", bg: "bg-raised", dot: "bg-muted" },
  mixed: { text: "text-notice-warn", bg: "bg-notice-warn/10", dot: "bg-notice-warn" },
  caution: { text: "text-neg", bg: "bg-neg/10", dot: "bg-neg" },
  high: { text: "text-neg", bg: "bg-neg/15", dot: "bg-neg" },
};

export const STATE_TONE: Record<PulseState, { text: string; bg: string; border: string; dot: string }> = {
  support: { text: "text-pos", bg: "bg-pos-soft", border: "border-pos/40", dot: "bg-pos" },
  pressure: { text: "text-neg", bg: "bg-neg-soft", border: "border-neg/40", dot: "bg-neg" },
  neutral: { text: "text-fg-2", bg: "bg-sunken", border: "border-line-strong", dot: "bg-muted" },
};

// --- Tùy chọn ở trình duyệt (localStorage, không gửi server) ---------------------------------------------------------

const listeners = new Set<() => void>();
function readList(key: string): string {
  try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = () => fn();
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(fn); window.removeEventListener("storage", onStorage); };
}

/** Danh sách mã lưu trong localStorage (ghim, xem gần đây, sự kiện theo dõi), đồng bộ giữa các component. */
export function useStoredList(key: string, max = 50): [string[], (next: string[]) => void] {
  const raw = useSyncExternalStore(subscribe, () => readList(key), () => "[]");
  let list: string[] = [];
  try { const v = JSON.parse(raw); if (Array.isArray(v)) list = v.filter((x) => typeof x === "string"); } catch { /* bỏ qua */ }
  const set = useCallback((next: string[]) => {
    try { localStorage.setItem(key, JSON.stringify(next.slice(0, max))); } catch { /* chế độ riêng tư */ }
    listeners.forEach((fn) => fn());
  }, [key, max]);
  return [list, set];
}

export const FAV_KEY = "macro-world-fav";
export const RECENT_KEY = "macro-world-recent";
export const WATCH_KEY = "macro-world-watch";
export const VIEW_KEY = "macro-world-kpi-view";
