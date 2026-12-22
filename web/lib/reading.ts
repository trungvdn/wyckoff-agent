// Kiểu dữ liệu của Hồ sơ Wyckoff (`/api/analysis/{mã}/reading`, wyckoff/web/reading.py). Mọi chỉ số `i`, `a`, `b` là vị trí
// trong `bars` của phản hồi này.
import type { Timeframe } from "./types";

/** -1 nghiêng về cung, 0 chưa rõ, 1 nghiêng về cầu */
export type Lean = -1 | 0 | 1;
export type StepId = "context" | "structure" | "supply" | "effort" | "composite" | "decision";

export interface ReadingBar { t: string; o: number; h: number; l: number; c: number; v: number; vma: number | null; rs: number | null; rs_sma: number | null }
export interface ReadingStep { id: StepId; title: string; lean: Lean; answer: string | null; note: string | null; conclusion: string | null; lesson: string }
export interface ReadingEvent {
  kind: string; date: string | null; i: number | null; above: boolean; status: string; question: string; answer: string; lesson: string | null;
}
export interface Wave { a: number; b: number; live: boolean; n: number; pct: number; vol: number }
export interface Visit { a: number; b: number; n: number; low: number }
export interface Session {
  code: string; effort: number; spread: number | null; close_pos: number; move: number; pct: number; low: boolean; top: boolean;
  after: { n: number; pct: number; low: number } | null;
}
export interface Trace { met: boolean; label: string; detail: string }
export interface SystemPlan {
  id: "spring" | "lps"; name: string; when: string; from: number; to: number; stop: number; stop_pct: number; status: "in" | "above" | "below" | "wait";
  zone_text: string; stop_text: string; conditions: { met: boolean; text: string }[]; proof: string;
}
/** Một chặng của chu kỳ trước đó: nền đi ngang hoặc nhịp giá giữa hai nền. `i0`, `i1` là vị trí trong `History.bars` */
export interface Chapter {
  kind: "base" | "leg"; name: string; why: string | null; side: Lean; i0: number; i1: number; from: string; to: string; n: number;
  pct: number | null; live: boolean; support: number | null; resistance: number | null;
}
export interface History {
  /** [ngày, giá đóng cửa] */
  bars: [string, number][];
  rows: Chapter[];
  trend: { way: Lean; name: string; text: string; i: number | null; from: number | null };
}
export interface WyckoffReading {
  symbol: string; name: string | null; exchange: string | null; timeframe: Timeframe; as_of: string; locked: boolean;
  headline: string; change_pct: number; confidence: string | null; notices: string[];
  bars: ReadingBar[];
  index: ([number | null, number | null, number | null] | null)[] | null;
  range: { support: number; resistance: number; i0: number; i1: number } | null;
  phases: { phase: string; i0: number; i1: number }[];
  steps: ReadingStep[];
  context: {
    /** null: chưa có nền nào trước đó */
    history: History | null;
    range_context: string | null; prior_pct: number | null; prior_bars: number; benchmark: string | null; trend: string | null;
    index_close: number | null; index_vs_sma_pct: number | null; index_60d_pct: number | null; rs_60d_pct: number | null;
    divergence: { index_recent_low: number; index_prior_low: number; stock_recent_low: number; stock_prior_low: number } | null; text: string;
  };
  structure: {
    events: ReadingEvent[];
    cause: { bars: number; direction: "up" | "down"; columns: number | null; conservative: number | null; aggressive: number | null; provisional: boolean | null; reached: boolean | null } | null;
  };
  supply: { waves: Wave[]; visits: Visit[]; reads: string[]; if_demand: string; if_supply: string } | null;
  sessions: Session[] | null;
  session_reads: Record<string, { title: string; reads: [string, string, string] | null }>;
  notable: number[] | null;
  composite: { text: string; phase: string | null; buying: Trace[]; selling: Trace[]; sell_marks?: number[] } | null;
  decision: { confirm: number | null; invalidate: number | null; confirm_pct: number | null; invalidate_pct: number | null; confirm_label: string | null; invalidate_label: string | null } | null;
  hypotheses: { side: "demand" | "supply"; label: string; met: number; rejected: boolean; reason: string | null; conditions: { key: string; label: string; met: boolean; detail: string }[] }[];
  /** Lưu ý của engine về giới hạn của nhãn (Spring, UTAD so với dữ liệu xáo trộn) */
  note: string | null;
  log: { date: string; subject: string; status: string; reason: string }[];
  /** null: vùng mua của hệ thống chưa mở cho tài khoản này (WYCKOFF_SYSTEM_PLANS) hoặc hạng chưa có tính năng */
  /** Vùng mua của hệ thống đã mở cho tài khoản này chưa; gửi cả trong bản khóa để không quảng cáo thứ chưa có */
  plans_open: boolean;
  plans: { items: SystemPlan[]; reason: string | null } | null;
  /** false với chỉ số: không lập kế hoạch */
  can_plan: boolean;
  my_plan: MyReadingPlan | null;
}

export interface PlanNotify { confirm: boolean; stop: boolean; change: boolean }

/** Kế hoạch của bạn đã lưu (wyckoff/reading_plans.py); các mức đã theo giá điều chỉnh, `note` là câu máy chủ soạn */
export interface MyReadingPlan {
  symbol: string; entry: number; stop: number; risk_pct: number; confirm: number | null; notify: PlanNotify;
  saved: string; as_of: string; close: number; status: "open" | "confirm" | "stop"; note: string;
}

export interface PositionSize {
  quantity: number; value_vnd: number; value_pct: number | null; loss_vnd: number; budget_vnd: number;
  floor_price: number; floor_loss_vnd: number; floor_loss_pct: number | null; fee_pct: number; sell_tax_pct: number;
}

/** Biểu đồ đang vẽ lớp nào: theo bước, và lớp con của bước 1, 2, 6 */
export type ChartMode = "history" | "index" | "rs" | "events" | "cause" | "supply" | "effort" | "composite" | "wait" | "plan";
