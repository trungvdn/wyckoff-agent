// Phần tính hiển thị của tab Quy tắc bán (docs/paper-trading.md#tab-quy-tắc-bán): nhóm trạng thái của mã, thứ tự quy tắc,
// chữ của từng dòng. Đạt, gần đạt, mức kích hoạt, khoảng cách % do server chấm (`/api/paper/rules`); ở đây chỉ chọn chữ.
import { fmtBoardPrice, fmtDate, fmtDec2, fmtRate } from "@/lib/format";
import { ruleNowText, ruleThresholdText } from "@/lib/today";
import type { PaperRulesPosition, RuleCatalogGroup, RuleItem } from "@/lib/types";
import { exitPnlVnd } from "../estimate";

/** Phần vị thế cần để đọc quy tắc, dùng chung với tab Danh mục. */
export type RuleHost = Pick<PaperRulesPosition, "rules" | "held" | "close" | "as_of" | "avg_cost" | "quantity">;

/** 0 đã đạt, 1 gần đạt, 2 đang theo dõi, 3 chưa thiết lập: mỗi mã thuộc đúng một nhóm. */
export type Rank = 0 | 1 | 2 | 3;
export type RuleFilter = "all" | Rank;

export const RANK_LABEL: Record<Rank, string> = { 0: "Đã đạt", 1: "Gần đạt", 2: "Đang theo dõi", 3: "Chưa thiết lập" };
/** Màu chữ và chấm của nhóm; quy tắc đã đạt thì theo bên chốt (`metTone`). */
export const RANK_TONE: Record<Rank, string> = { 0: "text-neg", 1: "text-event", 2: "text-attn", 3: "text-muted" };
export const metTone = (r: RuleItem) => (r.side === "profit" ? "text-pos" : "text-neg");

const ruleRank = (r: RuleItem): 0 | 1 | 2 => (r.met ? 0 : r.near ? 1 : 2);

export function rankOf(p: Pick<RuleHost, "rules">): Rank {
  return p.rules.length === 0 ? 3 : (Math.min(...p.rules.map(ruleRank)) as Rank);
}

export const matches = (p: PaperRulesPosition, f: RuleFilter) => f === "all" || rankOf(p) === f;

/** Theo nhóm trạng thái rồi theo mã (A–Z), không theo lãi lỗ; không đổi mảng gốc. */
export function sortPositions(ps: PaperRulesPosition[]): PaperRulesPosition[] {
  return [...ps].sort((a, b) => rankOf(a) - rankOf(b) || a.symbol.localeCompare(b.symbol));
}

/** Mức kích hoạt bằng giá (nghìn đồng): chỉ quy tắc tính theo giá hoặc %, đã chấm trên vị thế đang giữ; còn lại null. */
export function triggerOf(r: RuleItem, held: boolean): number | null {
  if (!held || r.error || r.note || (r.now_type !== "price" && r.now_type !== "pct")) return null;
  return r.trigger ?? r.threshold ?? null;
}

const dong = (k: number) => Math.round(k * 1000);

/** Khoảng cách từ giá đóng cửa tới mức kích hoạt, % (trị tuyệt đối), để xếp quy tắc gần nhất lên trước. */
function distance(r: RuleItem, p: RuleHost): number {
  if (r.gap_pct != null) return Math.abs(r.gap_pct);
  const t = triggerOf(r, p.held);
  return t == null || !p.close ? Infinity : Math.abs(t / p.close - 1) * 100;
}

/** Đạt, gần đạt, chưa đạt; cùng nhóm thì gần giá đóng cửa hơn lên trước. */
export function sortRules(p: RuleHost): RuleItem[] {
  return [...p.rules].sort((a, b) => {
    const [x, y] = [distance(a, p), distance(b, p)];
    return ruleRank(a) - ruleRank(b) || (x === y ? 0 : x - y);
  });
}

/** Tên ngắn: loại theo % thì `Chốt lỗ -5%`, `Chốt lãi +10%`; loại khác giữ tên server đặt. */
export function ruleName(r: RuleItem): string {
  if (r.value != null && r.kind === "loss_pct") return `Chốt lỗ -${fmtRate(Math.abs(r.value))}`;
  if (r.value != null && r.kind === "profit_pct") return `Chốt lãi +${fmtRate(Math.abs(r.value))}`;
  return r.label;
}

/** Dòng phụ dưới tên: quy tắc tính từ đâu; loại người dùng tự chọn bên chốt thì ghi thêm bên đó. */
function basisOf(r: RuleItem, catalog: RuleCatalogGroup[]): string {
  if (r.kind === "loss_pct" || r.kind === "profit_pct") return "Theo giá vốn";
  const side = r.side === "profit" ? "Chốt lãi" : "Chốt lỗ";
  const line = r.kind === "below_sma_n" ? `SMA${r.period}` : catalog.flatMap((g) => g.kinds).find((k) => k.kind === r.kind)?.line;
  if (line && r.reference != null) return `${side} · ${line} ${fmtBoardPrice(r.reference)}`;
  if (r.kind === "trailing_pct" && r.reference != null) {
    return `${side} · Đỉnh ${fmtBoardPrice(r.reference)}${r.reference_date ? ` ngày ${fmtDate(r.reference_date)}` : ""}`;
  }
  if (r.kind === "pl_below") return `${side} · Theo giá vốn`;
  return r.detail ? `${side} · ${r.detail}` : side;
}

export interface RuleRow {
  rule: RuleItem;
  name: string;
  basis: string;
  badge: { text: string; tone: string; title?: string };
  /** `≤ 24.00`, `≥ 20 phiên`; chưa có mức thì `—` */
  level: string;
  /** Dòng phụ dưới ngưỡng: `Còn 14,41%`, `Thấp hơn 0.40`, `Chạm ngưỡng` */
  gap: string;
  trigger: number | null;
  /** Lãi lỗ nếu bán cả vị thế ở mức kích hoạt, chưa trừ phí và thuế bán */
  pnl: number | null;
}

export function ruleRow(r: RuleItem, p: RuleHost, catalog: RuleCatalogGroup[]): RuleRow {
  const trigger = triggerOf(r, p.held);
  const blocked = r.error ?? r.note;
  const badge = blocked ? { text: "Chưa tính được", tone: "text-muted" }
    : r.met ? { text: "Đã đạt", tone: metTone(r), title: r.since ? `Đạt từ phiên ${fmtDate(r.since)}` : undefined }
    : r.near ? { text: "Gần đạt", tone: RANK_TONE[1] }
    : { text: "Chưa đạt", tone: RANK_TONE[2] };
  let level = "—";
  let gap = "";
  if (blocked) gap = blocked;
  else if (trigger != null) {
    // `trigger` đã làm tròn theo bước giá là giá đầu tiên làm quy tắc đạt nên loại "dưới" cũng đạt khi đóng cửa bằng mức
    // đó (≤); không biết sàn thì hiện `threshold` gốc, loại "dưới" cần thấp hơn hẳn (<)
    const up = r.kind === "profit_pct";
    const strict = r.trigger == null && r.kind !== "loss_pct" && r.kind !== "trailing_pct";
    level = `${up ? "≥" : strict ? "<" : "≤"} ${fmtBoardPrice(trigger)}`;
    if (!r.met) gap = r.gap_pct != null ? `Còn ${fmtDec2(Math.abs(r.gap_pct))}%` : r.detail ?? "";
    else if (p.close != null) {
      const d = dong(p.close) - dong(trigger);
      gap = d === 0 ? "Chạm ngưỡng" : `${d < 0 ? "Thấp" : "Cao"} hơn ${fmtBoardPrice(Math.abs(d) / 1000)}`;
    }
  } else if (r.threshold != null || r.threshold_text) {
    level = ruleThresholdText(r, fmtBoardPrice);
    gap = r.now == null ? "" : `Hiện tại ${ruleNowText(r, fmtBoardPrice)}`;
  } else if (p.as_of == null || r.now_type == null) gap = "Chờ phiên đóng cửa";
  return {
    rule: r, name: ruleName(r), basis: basisOf(r, catalog), badge, level, gap, trigger,
    pnl: trigger == null || p.avg_cost == null || p.quantity <= 0 ? null : exitPnlVnd(trigger, p.avg_cost, p.quantity),
  };
}
