// Trang "Hôm nay" (`/`): kiểu dữ liệu của `GET /api/today` (wyckoff/today.py, wyckoff/web/today_routes.py) và các hàm viết quy
// tắc bán, thay đổi trong phiên thành chữ mà trang Danh mục, Đầu tư giả lập dùng chung. Mọi con số do API tính.
import { fmtInt, fmtPct2, fmtPrice, fmtRatio } from "./format";
import type { PulseSummary } from "./games/pulse";
import type { HoldingChange, LevelKind, MarketIndexCard, MarketSessionLiquidity, PaperAssetPeriod, PaperPriceState, RuleItem, TrendKind } from "./types";

/** Một phần của trang: số liệu, hoặc lỗi của riêng phần đó (`code` "plan_required" khi thiếu gói). */
export type TodayPart<T> = { ok: true; data: T } | { ok: false; detail: string; code: string | null };

export interface TodaySession {
  day: string;
  phase: "pre" | "open" | "lunch" | "closed" | "off";
  label: string;
  detail: string;
  next_day: string;
  /** Giá còn đổi trong ngày (gồm nghỉ trưa): trang tự hỏi lại */
  live: boolean;
}

/** Đoạn chữ của câu kết luận; `tone` tô màu phần tăng, giảm */
export interface TodayPhrase { text: string; tone: "pos" | "neg" | "flat" | null }

export interface TodayMarket extends Pick<MarketIndexCard, "current_index" | "ref_index" | "change" | "change_pct" | "points" | "breadth" | "breadth_session" | "breadth_basket" | "total_value" | "value_estimated" | "stale"> {
  day: string;
  liquidity: MarketSessionLiquidity["compare"];
  trend: { kind: TrendKind; since: string | null; sessions: number | null; sma_fast: number | null; sma_slow: number | null; sma_periods: [number, number] } | null;
}

export interface TodayNav {
  series: { date: string; nav: number; pct: number | null; index_pct: number | null }[];
  kpi: { capital: number; change: number; change_pct: number | null; index_change_pct: number | null; gap_pct: number | null };
}

export interface TodayAccount {
  total: number;
  available_cash: number;
  cash_pct: number | null;
  day_pnl_vnd: number | null;
  day_pnl_pct: number | null;
  day_session: string | null;
  unrealized_vnd: number | null;
  unrealized_pct: number | null;
  live_prices: boolean;
  positions: number;
  /** Đã có lệnh khớp; chưa có thì `nav` null và `index` là VN-Index để vẽ thay */
  traded: boolean;
  period: PaperAssetPeriod;
  nav: TodayNav | null;
  index: { date: string; close: number; pct: number }[];
}

export interface TodayTodo {
  kind: string;
  tone: "neg" | "pos" | "warn" | "info";
  title: string;
  detail: string | null;
  href: string;
  action: string;
}

export type TodaySource = "paper" | "holding" | "watch";
export type TodayRule = "loss_met" | "profit_met" | "loss_near" | "profit_near" | "set" | "none";

export interface TodaySymbol {
  symbol: string;
  name: string | null;
  sources: TodaySource[];
  price: number | null;
  change_pct: number | null;
  state: PaperPriceState | null;
  spark: number[];
  /** Lãi lỗ tạm tính theo từng nơi giữ; tiền ảo và tiền thật không cộng gộp */
  positions: { source: "paper" | "holding"; pnl_vnd: number | null; pnl_pct: number | null; rule: TodayRule }[];
  stage: string | null;
  /** Hạng đang dùng chưa mở giai đoạn của mã này hôm nay */
  stage_locked: boolean;
}

export interface TodayCycle {
  as_of: string | null;
  locked: boolean;
  liquid_bn: number;
  lead: string | null;
  total: number;
  groups: { id: string; name: string; side: -1 | 0 | 1; count: number; pct: number }[];
  changes: { symbol: string; from: string; to: string; mine: boolean }[];
  change_count: number;
  since: string | null;
  reason: string | null;
}

export interface TodayEvent {
  kind: "settle" | "macro" | "contest" | "holiday";
  date: string;
  time: string | null;
  days: number;
  title: string;
  detail: string | null;
  href: string | null;
  estimated: boolean;
}

export interface TodayLearn {
  done: number;
  total: number;
  streak: number;
  stage: { number: number; title: string; done: number; total: number } | null;
  mission: { title: string; href: string; action: string; count: number; target: number } | null;
}

export interface TodayContest {
  code: string;
  name: string;
  status: string;
  status_label: string;
  start_day: string;
  end_day: string;
  sessions: number;
  sessions_done: number;
  entrants: number;
  joined: boolean;
  registration_open: boolean;
  rank: number | null;
  roi_pct: number | null;
}

export interface TodayData {
  as_of: string;
  session: TodaySession;
  headline: { title: TodayPhrase[]; sub: string; day: string | null };
  market: TodayPart<TodayMarket>;
  account: TodayPart<TodayAccount>;
  todos: { items: TodayTodo[]; count: number; partial: boolean };
  symbols: TodayPart<{ rows: TodaySymbol[]; errors: { source: TodaySource; detail: string; code: string | null }[] }>;
  cycle: TodayPart<TodayCycle>;
  upcoming: { rows: TodayEvent[]; partial: boolean };
  learn: TodayPart<TodayLearn>;
  pulse: TodayPart<PulseSummary>;
  contest: TodayPart<TodayContest | null>;
}

/** Giá trị "Hiện tại" của một quy tắc theo đơn vị của nó. */
/** `price`: như `ruleThresholdText`, Đầu tư giả lập truyền `fmtBoardPrice`. */
export function ruleNowText(r: RuleItem, price: (x: number) => string = fmtPrice): string {
  if (r.now == null) return "—";
  if (r.now_type === "text") return String(r.now);
  if (r.now_type === "sessions") return `${fmtInt(r.now as number)} phiên`;
  if (r.now_type === "ratio") return `${fmtRatio(r.now as number)} lần`;
  return r.now_type === "pct" ? fmtPct2(r.now as number) : price(r.now as number);
}

/**
 * Ngưỡng theo đơn vị của quy tắc; quy tắc không có ngưỡng số thì ghi bằng chữ.
 * `price`: định dạng giá, mặc định `fmtPrice` (`19,73`); Đầu tư giả lập truyền `fmtBoardPrice` (`19.73`, money.md).
 */
export function ruleThresholdText(r: RuleItem, price: (x: number) => string = fmtPrice): string {
  if (r.threshold_text) return r.threshold_text;
  if (r.threshold == null) return "—";
  if (r.now_type === "sessions") return `${fmtInt(r.threshold)} phiên`;
  if (r.now_type === "ratio") return `${fmtRatio(r.threshold)} lần`;
  return price(r.trigger ?? r.threshold);
}

const LEVEL_NAME: Record<LevelKind, string> = { support: "hỗ trợ", resistance: "kháng cự", confirm: "xác nhận", invalidate: "vô hiệu" };

/** Một thay đổi so với phiên trước, viết thành câu. */
export function changeText(c: HoldingChange): string {
  if (c.kind !== "level") return `${c.kind === "stage" ? "Giai đoạn" : "Pha"}: ${c.from} → ${c.to}`;
  const dir = c.direction === "below" ? "xuống dưới" : "lên trên";
  return `Đóng cửa ${fmtPrice(c.close)} cắt ${dir} mức ${LEVEL_NAME[c.level]} ${fmtPrice(c.price)} (phiên trước ${fmtPrice(c.prev_close)})`;
}
