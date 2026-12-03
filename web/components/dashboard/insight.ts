// Mô hình phân tích thống nhất của trang Phương pháp Wyckoff (vòng 2, 03/12/2026).
//
// Mọi khối (Wyckoff Intelligence, Kết luận nhanh, chú thích biểu đồ, Event Explorer, Kịch bản, Đa khung, Cung cầu, Báo
// cáo, Investment Summary) đọc kết luận từ `modelOf(d)` thay vì tự ghép từ `Analysis`, để cùng một sự kiện không vừa là
// bằng chứng ủng hộ ở chỗ này vừa "bị bác bỏ" ở chỗ khác.
//
// Nguồn: chỉ dữ liệu engine đã trả. Không chấm điểm mới, không xác suất. Hai lớp của engine được ghép như sau:
// - Nhật ký causal (`events`, `confidence.factors`, điều kiện giả thuyết) ghi điều đã biết tại từng thời điểm.
// - Lớp đánh giá lại (`status` của sự kiện, `revision_changes`, `level` của giả thuyết) dùng dữ liệu về sau.
// Một bằng chứng của nhật ký causal nhắc tới sự kiện mà lớp đánh giá lại đã bác bỏ thì chuyển sang "bằng chứng lịch sử",
// không còn là bằng chứng hiện tại. Điểm tin cậy của engine giữ nguyên, chỉ ghi chú số yếu tố dựa trên sự kiện đã bác bỏ.
import { fmtDate, fmtPct, fmtPrice } from "@/lib/format";
import type { Analysis, ConfidenceFactor, Level, RevisionChange, StageInfo, WyckoffEvent } from "@/lib/types";
import { baseKind, byDate, currentRange, distancePct } from "./wyckoffUi";

export type InsightTone = "pos" | "neg" | "event" | "dist" | "none";
export const TONE_TEXT: Record<InsightTone, string> = { pos: "text-pos", neg: "text-neg", event: "text-event", dist: "text-stage-dist", none: "text-fg" };

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------------------------------------------------------------
// Trạng thái sự kiện chuẩn hóa

/** Năm trạng thái dùng thống nhất trên trang:
 *  - detected: engine phát hiện, chưa đủ dữ liệu về sau để đánh giá (status `potential`).
 *  - developing: đang hình thành theo lớp đánh giá lại (`revision_changes` mới nhất là `developing`).
 *  - confirmed: dữ liệu về sau xác nhận.
 *  - invalidated: từng có hiệu lực (đã ghi nhận ở nhật ký causal) rồi bị bác bỏ ở phiên sau.
 *  - rejected: bị bác bỏ mà không rõ thời điểm (không có dòng đánh giá lại tương ứng). */
export type EventState = "detected" | "developing" | "confirmed" | "invalidated" | "rejected";

export const STATE_LABEL: Record<EventState, string> = {
  detected: "Phát hiện",
  developing: "Đang hình thành",
  confirmed: "Xác nhận",
  invalidated: "Vô hiệu sau ghi nhận",
  rejected: "Bác bỏ",
};
export const STATE_SHORT: Record<EventState, string> = { detected: "Phát hiện", developing: "Đang hình thành", confirmed: "Xác nhận", invalidated: "Vô hiệu", rejected: "Bác bỏ" };
export const STATE_TEXT: Record<EventState, string> = { detected: "text-muted", developing: "text-event", confirmed: "text-pos", invalidated: "text-neg", rejected: "text-neg" };
export const STATE_DOT: Record<EventState, string> = {
  detected: "border border-dashed border-muted bg-transparent",
  developing: "border border-event bg-event/40",
  confirmed: "bg-pos",
  invalidated: "border border-neg bg-neg/40",
  rejected: "bg-neg",
};
export const STATE_HELP: Record<EventState, string> = {
  detected: "Engine phát hiện theo định nghĩa, chưa có đủ phiên về sau để đánh giá lại.",
  developing: "Lớp đánh giá lại thấy sự kiện đang được củng cố, chưa đạt đủ điều kiện xác nhận.",
  confirmed: "Dữ liệu về sau xác nhận sự kiện.",
  invalidated: "Sự kiện từng được ghi nhận, sau đó giá đi ngược điều kiện nên bị vô hiệu. Giữ trong lịch sử, không dùng làm bằng chứng hiện tại.",
  rejected: "Dữ liệu về sau bác bỏ sự kiện. Giữ trong lịch sử, không dùng làm bằng chứng hiện tại.",
};
export const isValidState = (s: EventState) => s !== "invalidated" && s !== "rejected";

export interface ModelEvent {
  e: WyckoffEvent;
  kind: string; // loại gốc (baseKind)
  state: EventState;
  valid: boolean;
  /** Ngày trạng thái hiện tại có hiệu lực (ngày bác bỏ, ngày xác nhận); null khi engine không ghi. */
  stateDate: string | null;
  stateReason: string | null;
  /** Các lần đánh giá lại của sự kiện, cũ đến mới. Không bao giờ xóa: sự kiện bị bác bỏ vẫn giữ lịch sử. */
  history: RevisionChange[];
}

function eventHistory(d: Analysis, e: WyckoffEvent): RevisionChange[] {
  const k = baseKind(e.kind);
  const day = fmtDate(e.date);
  const seen = new Set<string>();
  return d.revision_changes
    .filter((c) => c.subject.startsWith(k) && c.subject.includes(day))
    .filter((c) => {
      const key = `${c.date}|${c.status}|${c.reason}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function modelEvent(d: Analysis, e: WyckoffEvent): ModelEvent {
  const history = eventHistory(d, e);
  const last = history.at(-1) ?? null;
  let state: EventState;
  let stateDate: string | null = null;
  let stateReason: string | null = null;
  if (e.status === "confirmed") {
    state = "confirmed";
    stateDate = [...history].reverse().find((c) => c.status === "confirmed")?.date ?? e.confirmed_date;
    stateReason = [...history].reverse().find((c) => c.status === "confirmed")?.reason ?? null;
  } else if (e.status === "rejected") {
    const rej = [...history].reverse().find((c) => c.status === "rejected") ?? null;
    stateDate = rej?.date ?? null;
    stateReason = rej?.reason ?? null;
    // Đã ghi nhận ở nhật ký causal (confirmed_date) trước ngày bị bác bỏ: sự kiện từng có hiệu lực rồi mới vô hiệu
    state = rej && e.confirmed_date && e.confirmed_date < rej.date ? "invalidated" : "rejected";
  } else {
    state = last?.status === "developing" ? "developing" : "detected";
    stateDate = last?.status === "developing" ? last.date : null;
    stateReason = last?.status === "developing" ? last.reason : null;
  }
  return { e, kind: baseKind(e.kind), state, valid: isValidState(state), stateDate, stateReason, history };
}

// ---------------------------------------------------------------------------------------------------------------------
// Bằng chứng

export type EvidenceSource = "condition" | "factor" | "strength" | "warning" | "event" | "scenario" | "hypothesis" | "level";

export interface EvidenceItem {
  text: string;
  detail?: string | null;
  source: EvidenceSource;
  /** Sự kiện được nhắc tới (để bấm mở trên biểu đồ). */
  event?: ModelEvent | null;
  /** Lý do chuyển thành bằng chứng lịch sử. */
  why?: string | null;
}

const KINDS = ["PSY", "PS", "SC", "AR", "ST", "Spring", "Test", "SOS", "LPS", "JAC", "BU", "BC", "UTAD", "UT", "SOW", "LPSY"];
const KIND_RE = new RegExp(`\\b(${KINDS.join("|")})\\b`, "g");
const DATE_RE = /\b(\d{2}\/\d{2}\/\d{4})\b/g;

/** Sự kiện mà một dòng bằng chứng nhắc tới: theo khóa yếu tố (`lps`, `sos_reclaim`), tên loại và ngày trong câu. */
function referencedEvents(events: ModelEvent[], text: string, key?: string): ModelEvent[] {
  const kinds = new Set<string>(text.match(KIND_RE) ?? []);
  const fromKey = key?.split("_")[0];
  const keyKind = fromKey ? KINDS.find((k) => k.toLowerCase() === fromKey) : undefined;
  if (keyKind) kinds.add(keyKind);
  const dates = new Set(text.match(DATE_RE) ?? []);
  const out: ModelEvent[] = [];
  for (const k of kinds) {
    const same = events.filter((m) => m.kind === k);
    if (!same.length) continue;
    const dated = same.filter((m) => dates.has(fmtDate(m.e.date)));
    // Không ghi ngày: lấy sự kiện cùng loại mới nhất (bằng chứng luôn nói về sự kiện gần nhất của loại đó)
    out.push(...(dated.length ? dated : [same.at(-1) as ModelEvent]));
  }
  return out;
}

function staleReason(refs: ModelEvent[]): { why: string; event: ModelEvent } | null {
  const bad = refs.find((m) => !m.valid);
  if (!bad) return null;
  return { event: bad, why: `${bad.kind} ${fmtDate(bad.e.date)} đã ${bad.state === "invalidated" ? "bị vô hiệu" : "bị bác bỏ"}${bad.stateDate ? ` ngày ${fmtDate(bad.stateDate)}` : ""}` };
}

// ---------------------------------------------------------------------------------------------------------------------
// Giả thuyết, điều kiện, mức giá

type Verdict = NonNullable<StageInfo["accumulation"]>;
type Condition = Verdict["conditions"][number];

export interface Hypothesis {
  side: "accumulation" | "distribution";
  name: string;
  level: Verdict["level"];
  active: boolean;
  reason: string;
  since: string;
}

export interface ModelCondition extends Condition {
  /** Điều kiện đạt nhưng không còn là bằng chứng hiện tại (giả thuyết bị bác bỏ, hoặc dựa trên sự kiện bị bác bỏ). */
  historical: string | null;
}

export interface Invalidation {
  level: Level;
  /** Phần trăm từ giá đóng cửa cuối tới mức (âm: mức nằm dưới giá). */
  dist: number | null;
  /** Điều kiện vô hiệu đã xảy ra ở giá đóng cửa cuối. */
  triggered: boolean;
  op: "<" | ">" | null;
}

function parseOp(cond: string): "<" | ">" | null {
  const m = /close\s*([<>])/.exec(cond);
  return m ? (m[1] as "<" | ">") : null;
}

function invalidations(d: Analysis): Invalidation[] {
  const last = d.bars.at(-1)?.c ?? null;
  return d.levels
    .filter((l) => l.type === "invalidate" && l.price != null)
    .map((level) => {
      const op = parseOp(level.condition);
      const p = level.price as number;
      const triggered = last != null && op != null && (op === "<" ? last < p : last > p);
      return { level, dist: distancePct(p, last), triggered, op };
    });
}

// ---------------------------------------------------------------------------------------------------------------------
// Định nghĩa chỉ số (tooltip)

export interface MetricDef {
  term: string;
  definition: string;
  source: string;
  method: string;
  unit: string;
}

export const METRIC_DEFS = {
  phase: {
    term: "Pha Wyckoff",
    definition: "Giai đoạn thị trường (trong range, Markup, Markdown, chuyển tiếp) và pha A–E của cấu trúc.",
    source: "Engine Wyckoff: `stage`, `phase` của /api/analysis.",
    method: "Theo quy tắc nhận diện range, sự kiện và vòng đời giai đoạn; không do LLM đặt.",
    unit: "Nhãn",
  },
  trend: {
    term: "Xu hướng",
    definition: "Market State (trạng thái xu hướng) và Market Structure (cấu trúc đỉnh đáy) của cổ phiếu.",
    source: "Engine: `stage.market`, lý do giai đoạn.",
    method: "Giá so với SMA, chuỗi đỉnh đáy, vòng đời Markup / Markdown. Khi chuyển tiếp, ghi lý do engine mất xu hướng.",
    unit: "Nhãn",
  },
  quality: {
    term: "Chất lượng cấu trúc",
    definition: "Bao nhiêu điều kiện của cấu trúc hiện tại (tích lũy, phân phối, Markup, Markdown) đã đạt.",
    source: "Engine: `stage.evidence` hoặc `trend_conditions`.",
    method: "Số điều kiện đạt / tổng điều kiện. Chỉ chấm khi đang trong range có giả thuyết còn hiệu lực hoặc đang có xu hướng.",
    unit: "Điều kiện đạt / tổng",
  },
  event: {
    term: "Sự kiện mới nhất",
    definition: "Sự kiện Wyckoff gần nhất còn hiệu lực (phát hiện, đang hình thành hoặc đã xác nhận).",
    source: "Engine: `events` kèm lớp đánh giá lại.",
    method: "Bỏ qua sự kiện đã bị bác bỏ hoặc vô hiệu; các sự kiện đó vẫn nằm trong Event Explorer.",
    unit: "Loại sự kiện, ngày",
  },
  confidence: {
    term: "Độ tin cậy phân tích",
    definition: "Mức chắc chắn của nhận định pha theo các yếu tố cộng trừ điểm của engine. Không phải xác suất giá tăng.",
    source: "Engine: `confidence` (nhật ký causal tại phiên cuối).",
    method: "Cộng điểm từng yếu tố (có SC, SOS, LPS, bối cảnh, thị trường, RS...) rồi xếp mức thấp / trung bình / cao.",
    unit: "Điểm (thang cộng trừ, không phải %)",
  },
  risk: {
    term: "Rủi ro cấu trúc",
    definition: "Khoảng cách từ giá đóng cửa cuối tới mức giá làm giả thuyết hiện tại mất hiệu lực.",
    source: "Engine: `levels` loại vô hiệu.",
    method: "(mức vô hiệu / giá đóng cửa − 1) × 100. Âm: giá phải giảm để chạm mức; dương: phải tăng. Điều kiện đã xảy ra thì ghi Đã kích hoạt. Engine không chấm Thấp / Cao.",
    unit: "% so với giá đóng cửa",
  },
  rs: {
    term: "Sức mạnh tương đối (RS)",
    definition: "Cổ phiếu tăng giảm mạnh hơn hay yếu hơn chỉ số tham chiếu trong 60 phiên.",
    source: "Engine: `market.rs_change_60d_pct`, đường `rs` của nến.",
    method: "Thay đổi 60 phiên của tỷ số giá cổ phiếu / chỉ số. RS dương khi thị trường giảm chỉ nói cổ phiếu giảm ít hơn, không phải cổ phiếu đang tăng.",
    unit: "%",
  },
} satisfies Record<string, MetricDef>;

export type MetricKey = keyof typeof METRIC_DEFS;

export interface Metric {
  value: string;
  sub?: string | null;
  /** Dòng phụ thứ hai (ghi chú nhất quán: sự kiện bác bỏ về sau, yếu tố dựa trên sự kiện bác bỏ). */
  note?: string | null;
  tone: InsightTone;
  hint: string;
}

/** Ô không có số: lý do cụ thể thay cho "Chưa có dữ liệu" chung chung. */
export interface Unavailable {
  na: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mô hình

/** Hướng theo nhãn engine. `unclear`: đang chuyển tiếp, engine ghi "chưa có xu hướng rõ" (không coi là đi ngang). */
export type Direction = "up" | "down" | "flat" | "unclear";
export const DIRECTION_LABEL = { up: "Tăng", down: "Giảm", flat: "Đi ngang", unclear: "Chưa rõ hướng" } as const;

export interface WyckoffModel {
  events: ModelEvent[];
  byId: Map<string, ModelEvent>;
  latest: ModelEvent | null;
  /** Sự kiện bị bác bỏ / vô hiệu xảy ra sau sự kiện hiệu lực mới nhất. */
  invalidAfterLatest: ModelEvent[];
  hypothesis: Hypothesis | null;
  conditions: ModelCondition[];
  direction: Direction;
  state: string;
  support: EvidenceItem[];
  historical: EvidenceItem[];
  counter: EvidenceItem[];
  watch: EvidenceItem[];
  confirm: Level | null;
  invalidation: Invalidation | null;
  invalidations: Invalidation[];
  /** Yếu tố tin cậy dương dựa trên sự kiện đã bị bác bỏ (điểm engine giữ nguyên). */
  staleFactors: (ConfidenceFactor & { why: string })[];
  /** Mục tiêu P&F đếm tới sự kiện đã bị bác bỏ. */
  targetNote: string | null;
  metrics: Record<Exclude<MetricKey, "rs">, Metric | Unavailable>;
}

export const isMetric = (m: Metric | Unavailable | null | undefined): m is Metric => !!m && "value" in m;

/** Giả thuyết cấu trúc (tích lũy / phân phối) của range hiện tại hoặc vừa rời, kể cả khi đã bị bác bỏ. */
function hypothesisOf(s: StageInfo): Hypothesis | null {
  const side = s.primary;
  const v = side === "distribution" ? s.distribution : s.accumulation;
  if (!v) return null;
  const name = v.label ?? v.structure_type ?? (side === "distribution" ? "Distribution" : "Accumulation");
  return { side, name, level: v.level, active: v.level !== "rejected", reason: v.reason, since: v.since };
}

function directionOfStage(s: StageInfo): Direction {
  if (s.stage === "Markup") return "up";
  if (s.stage === "Markdown") return "down";
  if (s.view === "range") return "flat";
  const st = (s.market.state ?? "").toLowerCase();
  if (st.includes("up") || st.includes("markup")) return "up";
  if (st.includes("down") || st.includes("markdown")) return "down";
  return s.view === "transition" ? "unclear" : "flat";
}

const cache = new WeakMap<Analysis, WyckoffModel>();

/** Mô hình thống nhất, tính một lần cho mỗi `Analysis` (WeakMap), mọi khối dùng chung. */
export function modelOf(d: Analysis): WyckoffModel {
  const hit = cache.get(d);
  if (hit) return hit;
  const m = build(d);
  cache.set(d, m);
  return m;
}

function build(d: Analysis): WyckoffModel {
  const s = d.stage;
  const events = byDate(d.events).map((e) => modelEvent(d, e));
  const byId = new Map(events.map((m) => [m.e.id, m]));
  const valid = events.filter((m) => m.valid);
  const latest = valid.at(-1) ?? null;
  const invalidAfterLatest = events.filter((m) => !m.valid && (!latest || m.e.date > latest.e.date));
  const hypothesis = hypothesisOf(s);
  const inRange = s.view === "range";

  // Điều kiện: trong range lấy của giả thuyết chính, có xu hướng lấy điều kiện Markup / Markdown. Đang chuyển tiếp thì
  // điều kiện của giả thuyết vừa rời vẫn hiện ở báo cáo nhưng đều là lịch sử.
  const rawConds: Condition[] = inRange || s.view === "transition"
    ? (s.primary === "distribution" ? s.distribution : s.accumulation)?.conditions ?? []
    : s.trend_conditions;
  const hypoDead = hypothesis != null && !hypothesis.active;
  const conditions: ModelCondition[] = rawConds.map((c) => {
    if (!c.met) return { ...c, historical: null };
    if (s.view === "transition" || hypoDead) {
      return { ...c, historical: hypoDead ? `Giả thuyết ${hypothesis?.name} đã bị bác bỏ` : "Thuộc cấu trúc đã rời" };
    }
    const st = staleReason(referencedEvents(events, `${c.label} ${c.detail}`));
    return { ...c, historical: st?.why ?? null };
  });

  const support: EvidenceItem[] = [];
  const historical: EvidenceItem[] = [];
  const counter: EvidenceItem[] = [];
  const watch: EvidenceItem[] = [];

  for (const c of conditions) {
    if (!c.met) {
      if (!c.historical && !(s.view === "transition" || hypoDead)) watch.push({ text: c.label, detail: c.detail, source: "condition" });
      continue;
    }
    (c.historical ? historical : support).push({ text: c.label, detail: c.detail, source: "condition", why: c.historical });
  }

  const staleFactors: WyckoffModel["staleFactors"] = [];
  for (const f of d.confidence.factors) {
    const refs = referencedEvents(events, `${f.factor} ${f.evidence}`, f.key);
    const st = staleReason(refs);
    if (f.points > 0) {
      if (st) {
        staleFactors.push({ ...f, why: st.why });
        historical.push({ text: f.factor, detail: f.evidence, source: "factor", event: st.event, why: st.why });
      } else {
        support.push({ text: f.factor, detail: f.evidence, source: "factor", event: refs[0] ?? null });
      }
    } else if (f.points < 0 && f.key !== "warning") {
      counter.push({ text: f.factor, detail: f.evidence, source: "factor" });
    }
  }

  for (const g of s.strength?.signals ?? []) {
    if (g.points > 0) support.push({ text: g.title, detail: g.text, source: "strength" });
    else if (g.points < 0) counter.push({ text: g.title, detail: g.text, source: "strength" });
  }

  for (const w of d.warnings) counter.unshift({ text: w, source: "warning" });
  if (hypoDead && hypothesis) counter.push({ text: `Giả thuyết ${hypothesis.name} bị bác bỏ`, detail: hypothesis.reason, source: "hypothesis" });
  for (const m of invalidAfterLatest) {
    counter.push({ text: `${m.kind} ${fmtDate(m.e.date)} ${m.state === "invalidated" ? "bị vô hiệu" : "bị bác bỏ"}`, detail: m.stateReason, source: "event", event: m });
  }

  const invs = invalidations(d);
  const triggered = invs.find((x) => x.triggered) ?? null;
  const pending = invs.filter((x) => !x.triggered).sort((a, b) => Math.abs(a.dist ?? 0) - Math.abs(b.dist ?? 0));
  const invalidation = triggered ?? pending[0] ?? null;
  if (triggered) counter.push({ text: `Điều kiện vô hiệu đã xảy ra: ${triggered.level.label}`, detail: triggered.level.condition, source: "level" });

  const current = d.scenarios.items.find((x) => x.current);
  for (const ev of current?.evidence ?? []) if (ev.seen === false) watch.push({ text: ev.text, source: "scenario" });
  if (!watch.length && !current) {
    // Chưa kịch bản nào được engine chọn: các diễn biến cần thấy để một kịch bản hình thành
    for (const sc of d.scenarios.items) {
      const need = sc.evidence.filter((x) => x.seen !== true).map((x) => x.text.toLowerCase());
      if (need.length) watch.push({ text: sc.title, detail: need.join("; "), source: "scenario" });
    }
  }

  const confirm = d.levels.find((l) => l.type === "confirm" && l.price != null) ?? null;
  const state = inRange
    ? (s.primary === "distribution" ? s.distribution : s.accumulation)?.reason || d.phase.reason || s.title
    : s.reason ? `${s.title}: ${s.reason}` : s.title;

  // Mục tiêu P&F đếm tới sự kiện đã bác bỏ
  let targetNote: string | null = null;
  const t = d.target;
  if (t?.count_to_event) {
    const ref = events.filter((m) => m.kind === t.count_to_event && m.e.date <= (t.count_to ?? m.e.date)).at(-1);
    if (ref && !ref.valid) targetNote = `Mục tiêu P&F lên đếm tới ${ref.kind} ${fmtDate(ref.e.date)}, sự kiện này đã ${ref.state === "invalidated" ? "bị vô hiệu" : "bị bác bỏ"}: chỉ còn giá trị tham khảo.`;
  }

  const model: WyckoffModel = {
    events, byId, latest, invalidAfterLatest, hypothesis, conditions,
    direction: directionOfStage(s), state,
    support: uniq(support), historical: uniq(historical), counter: uniq(counter), watch: uniq(watch),
    confirm, invalidation, invalidations: invs, staleFactors, targetNote,
    metrics: {} as WyckoffModel["metrics"],
  };
  model.metrics = {
    phase: phaseOf(d),
    trend: trendOf(d, model),
    quality: qualityOf(d, model),
    event: eventOf(model),
    confidence: confidenceOf(d, model),
    risk: riskOf(d, model),
  };
  return model;
}

function uniq(xs: EvidenceItem[]): EvidenceItem[] {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true)));
}

// ---------------------------------------------------------------------------------------------------------------------
// Chỉ số

function phaseOf(d: Analysis): Metric {
  const s = d.stage;
  const inRange = s.view === "range";
  const phase = inRange
    ? (s.primary === "distribution" && s.distribution_phase ? s.distribution_phase.title : d.phase.title)
    : s.trend_state ?? (s.view === "transition" ? s.structure_type : null);
  const tone: InsightTone = s.stage === "Markup" ? "pos" : s.stage === "Markdown" ? "neg" : inRange ? (s.primary === "distribution" ? "dist" : "event") : "none";
  return { value: s.title, sub: [phase, s.since ? `từ ${fmtDate(s.since)}` : null].filter(Boolean).join(" · ") || null, tone, hint: METRIC_DEFS.phase.definition };
}

function trendOf(d: Analysis, m: WyckoffModel): Metric | Unavailable {
  const s = d.stage;
  const state = s.market.state ?? s.stage;
  const tone: InsightTone = m.direction === "up" ? "pos" : m.direction === "down" ? "neg" : "none";
  if (state) return { value: state, sub: s.market.structure ?? null, tone, hint: METRIC_DEFS.trend.definition };
  if (s.view === "transition") return { value: "Không xác định", sub: s.reason || null, tone: "none", hint: METRIC_DEFS.trend.definition };
  if (s.view === "range") return { value: "Đi ngang", sub: "Trong trading range", tone: "none", hint: METRIC_DEFS.trend.definition };
  return { na: "Engine chưa trả trạng thái xu hướng" };
}

function qualityOf(d: Analysis, m: WyckoffModel): Metric | Unavailable {
  const s = d.stage;
  const hint = METRIC_DEFS.quality.definition;
  if (s.view === "transition") return { na: m.hypothesis && !m.hypothesis.active ? `Không chấm: giả thuyết ${m.hypothesis.name} đã bị bác bỏ, chưa có cấu trúc mới` : "Không chấm khi đang chuyển tiếp, chưa có cấu trúc" };
  if (m.hypothesis && !m.hypothesis.active && s.view === "range") return { na: `Không chấm: giả thuyết ${m.hypothesis.name} đã bị bác bỏ` };
  const e = s.evidence;
  const stale = m.conditions.filter((c) => c.met && c.historical).length;
  const note = stale ? `${stale} điều kiện đạt dựa trên sự kiện đã bị bác bỏ` : null;
  if (e) return { value: cap(e.level), sub: `${e.met}/${e.total} điều kiện đạt`, note, tone: e.level === "cao" ? "pos" : e.level === "thấp" ? "neg" : "event", hint };
  const conds = s.trend_conditions;
  if (!conds.length) return { na: "Engine chưa có điều kiện cho trạng thái này" };
  const met = conds.filter((c) => c.met).length;
  const ratio = met / conds.length;
  return { value: `${met}/${conds.length} điều kiện`, sub: `Điều kiện ${s.stage ?? "xu hướng"}`, note, tone: ratio >= 0.75 ? "pos" : ratio >= 0.5 ? "event" : "neg", hint };
}

function eventOf(m: WyckoffModel): Metric | Unavailable {
  const x = m.latest;
  if (!x) return { na: m.events.length ? "Mọi sự kiện của cấu trúc đã bị bác bỏ" : "Chưa có sự kiện Wyckoff" };
  const later = m.invalidAfterLatest;
  return {
    value: x.e.kind,
    sub: `${fmtDate(x.e.date)} · ${STATE_LABEL[x.state]}`,
    note: later.length ? `Sau đó: ${later.map((l) => l.kind).join(", ")} ${later.length > 1 ? "đều " : ""}bị bác bỏ` : null,
    // Sự kiện phía cung (BC, UT, UTAD, SOW, LPSY...) xác nhận là tín hiệu yếu: tô đỏ, phía cầu tô xanh
    tone: x.state === "confirmed" ? (/^(PSY|BC|UTAD|UT|SOW|LPSY)/.test(x.kind) ? "neg" : "pos") : x.state === "developing" ? "event" : "none",
    hint: x.e.text,
  };
}

function confidenceOf(d: Analysis, m: WyckoffModel): Metric | Unavailable {
  const c = d.confidence;
  if (c.score == null || c.level === "không áp dụng") return { na: "Engine không chấm độ tin cậy ở trạng thái này" };
  const stale = m.staleFactors.length;
  return {
    value: cap(c.level),
    sub: `Điểm ${c.score > 0 ? "+" : ""}${c.score} · ${c.factors.length} yếu tố`,
    note: stale ? `${stale} yếu tố cộng điểm dựa trên sự kiện đã bị bác bỏ` : null,
    tone: c.level === "cao" ? "pos" : c.level === "thấp" ? "neg" : "event",
    hint: METRIC_DEFS.confidence.definition,
  };
}

function riskOf(d: Analysis, m: WyckoffModel): Metric | Unavailable {
  const inv = m.invalidation;
  if (!inv) return { na: "Engine chưa đặt mức vô hiệu cho trạng thái này" };
  const last = d.bars.at(-1)?.c ?? null;
  const p = fmtPrice(inv.level.price);
  if (inv.triggered) {
    return {
      value: "Đã kích hoạt",
      sub: `Close ${fmtPrice(last)} ${inv.op} ${p} · ${inv.level.label}`,
      tone: "neg",
      hint: "Điều kiện vô hiệu của giả thuyết đã xảy ra ở phiên cuối: giả thuyết không còn hiệu lực.",
    };
  }
  const dir = inv.dist == null ? "" : inv.dist < 0 ? "giảm" : "tăng";
  return {
    value: inv.dist != null ? fmtPct(inv.dist) : p,
    sub: `Cách mức vô hiệu ${p} · ${inv.level.label}`,
    note: dir ? `Giá cần ${dir} ${fmtPct(Math.abs(inv.dist as number)).replace("+", "")} để chạm mức vô hiệu` : null,
    tone: "neg",
    hint: METRIC_DEFS.risk.definition,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Hàm cũ, giữ tên cho các khối đang dùng; đều đọc từ mô hình

const asMetric = (x: Metric | Unavailable): Metric | null => (isMetric(x) ? x : null);

/** Giả thuyết đang hiện (trong range) hoặc null khi đang có xu hướng. */
export function verdictOf(d: Analysis) {
  const s = d.stage;
  if (s.view !== "range") return null;
  return s.primary === "distribution" ? s.distribution : s.accumulation;
}

/** Điều kiện của trạng thái hiện tại kèm cờ lịch sử. */
export const conditionsOf = (d: Analysis) => modelOf(d).conditions;
export const directionOf = (d: Analysis) => modelOf(d).direction;
export const phaseMetric = (d: Analysis) => modelOf(d).metrics.phase as Metric;
export const trendMetric = (d: Analysis) => asMetric(modelOf(d).metrics.trend);
export const qualityMetric = (d: Analysis) => asMetric(modelOf(d).metrics.quality);
export const eventMetric = (d: Analysis) => asMetric(modelOf(d).metrics.event);
export const confidenceMetric = (d: Analysis) => asMetric(modelOf(d).metrics.confidence);
export const riskMetric = (d: Analysis) => asMetric(modelOf(d).metrics.risk);
export const latestEvent = (d: Analysis) => modelOf(d).latest?.e ?? null;
export const nearestInvalidation = (d: Analysis) => modelOf(d).invalidation;
export const firstConfirm = (d: Analysis) => modelOf(d).confirm;

/** Vị trí giá đóng cửa cuối so với trading range hiện tại. */
export function positionText(d: Analysis): { text: string; tone: InsightTone } | null {
  const cr = currentRange(d);
  const last = d.bars.at(-1);
  if (!cr || !last) return null;
  const r = cr.range;
  const tag = `TR#${r.id}`;
  if (last.c > r.resistance) return { text: `Trên kháng cự ${tag} (${fmtPrice(r.resistance)})`, tone: "pos" };
  if (last.c < r.support) return { text: `Dưới hỗ trợ ${tag} (${fmtPrice(r.support)})`, tone: "neg" };
  return { text: `Trong ${tag} · ${fmtPrice(r.support)}–${fmtPrice(r.resistance)}`, tone: "none" };
}

/** Giải thích ngắn thuật ngữ Wyckoff cho tooltip và bảng Chi tiết sự kiện (nội dung giáo dục, không phải dữ liệu). */
export const GLOSSARY: Record<string, string> = {
  PS: "Preliminary Support: lực cầu đầu tiên xuất hiện sau đà giảm dài, báo hiệu đà giảm có thể sắp dừng.",
  SC: "Selling Climax: phiên bán tháo cao trào, khối lượng và biên độ lớn, thường mở đầu vùng tích lũy.",
  AR: "Automatic Rally: nhịp hồi tự động sau SC khi lực bán cạn, đỉnh AR thường thành kháng cự của range.",
  ST: "Secondary Test: giá quay lại kiểm tra vùng SC với khối lượng thấp hơn, xác nhận lực bán đã giảm.",
  Spring: "Spring: cú xuyên thủng hỗ trợ ngắn rồi lấy lại range, rũ bỏ người bán cuối cùng (pha C).",
  Test: "Test: phiên kiểm tra lại vùng Spring hoặc đáy với khối lượng thấp, cho thấy nguồn cung đã cạn.",
  SOS: "Sign of Strength: nhịp tăng mạnh với khối lượng lớn vượt kháng cự hoặc vùng giữa range, dấu hiệu cầu chiếm ưu thế.",
  LPS: "Last Point of Support: nhịp điều chỉnh nông, khối lượng thấp sau SOS, giá giữ trên hỗ trợ mới.",
  JAC: "Jump Across the Creek: giá vượt hẳn kháng cự của range.",
  BU: "Back Up: giá quay lại kiểm tra vùng kháng cự cũ sau khi vượt lên.",
  PSY: "Preliminary Supply: lực cung đầu tiên xuất hiện sau đà tăng dài.",
  BC: "Buying Climax: phiên mua cao trào, khối lượng lớn, thường mở đầu vùng phân phối.",
  UT: "Upthrust: cú vượt kháng cự ngắn rồi quay lại range, bẫy người mua.",
  UTAD: "Upthrust After Distribution: cú vượt đỉnh range ở pha C của phân phối rồi thất bại.",
  SOW: "Sign of Weakness: nhịp giảm mạnh với khối lượng lớn xuyên hỗ trợ, dấu hiệu cung chiếm ưu thế.",
  LPSY: "Last Point of Supply: nhịp hồi yếu, khối lượng thấp sau SOW.",
};

export const glossaryOf = (kind: string) => GLOSSARY[kind.split(" ")[0].replace(/[?(].*$/, "")] ?? null;

/** Ba khái niệm hay bị nhầm, hiện ở chú thích "Cách đọc" của khối Intelligence. */
export const READING_NOTES: { term: string; text: string }[] = [
  { term: "Độ tin cậy phân tích", text: METRIC_DEFS.confidence.definition },
  { term: "Chất lượng cấu trúc", text: `${METRIC_DEFS.quality.definition} Đủ điều kiện không có nghĩa giá sẽ tăng.` },
  { term: "Bằng chứng lịch sử", text: "Bằng chứng từng đúng nhưng dựa trên sự kiện hoặc giả thuyết đã bị bác bỏ: chỉ để tham khảo, không tính là bằng chứng hiện tại." },
  { term: "Xác suất giá tăng", text: "Engine không tính. Không có ô nào trên trang này là xác suất hay dự báo giá." },
];
