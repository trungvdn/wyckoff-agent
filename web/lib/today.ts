// Trang "Hôm nay": gom số liệu đã có từ API (thị trường, danh mục, kết quả quét, bộ lọc đã lưu).
// Không tính chỉ báo mới: chỉ chọn và so hai phiên quét bằng đúng hàm lọc của trang Lọc cổ phiếu.
import { fmtInt, fmtPct2, fmtPrice, fmtRatio } from "./format";
import { matches, normalizeFilters } from "./screener";
import type { HoldingChange, HoldingRow, LevelKind, RuleItem, SavedFilter, ScanRow } from "./types";

export interface FilterDiff {
  id: number;
  name: string;
  total: number; // số mã khớp ở phiên mới nhất
  fresh: ScanRow[]; // khớp ở phiên mới nhất, phiên trước chưa khớp (gồm mã phiên trước chưa có trong lượt quét)
}

/** Mỗi bộ lọc đã lưu: số mã khớp và các mã mới khớp so với phiên quét trước. `previous` null: chưa có phiên để so. */
export function filterDiffs(latest: ScanRow[], previous: ScanRow[] | null, saved: SavedFilter[]): FilterDiff[] {
  return saved.map((s) => {
    const f = normalizeFilters(s.filters);
    const now = latest.filter((r) => matches(r, f));
    const before = previous ? new Set(previous.filter((r) => matches(r, f)).map((r) => r.symbol)) : null;
    const fresh = before ? now.filter((r) => !before.has(r.symbol)) : [];
    return { id: s.id, name: s.name, total: now.length, fresh };
  });
}

const ATTENTION_ORDER = { loss: 0, profit: 1, near: 2 } as const;

/** Mã cần chú ý theo quy tắc bán: đủ chốt lỗ, đủ chốt lãi, rồi gần đủ; trong mỗi nhóm mã vừa đủ ở phiên cuối lên trước. */
export function attentionRows(rows: HoldingRow[]): HoldingRow[] {
  const fresh = (r: HoldingRow) => (r.exit.loss.fresh || r.exit.profit.fresh ? 0 : 1);
  return rows
    .filter((r) => r.attention != null)
    .sort((a, b) => ATTENTION_ORDER[a.attention!] - ATTENTION_ORDER[b.attention!] || fresh(a) - fresh(b) || a.symbol.localeCompare(b.symbol));
}

/** Các quy tắc làm nhóm đủ điều kiện: quy tắc "đạt là đủ" đã đạt, hoặc toàn bộ quy tắc của nhóm (giống tin Telegram). */
export function readyRules(row: HoldingRow, side: RuleItem["side"]): RuleItem[] {
  return row.rules.filter((r) => r.side === side && r.in_ready);
}

/** Quy tắc trong một bộ (#38): tên bộ ở đầu, giống tin Telegram. */
const setPrefix = (r: RuleItem) => (r.set_name ? `[${r.set_name}] ` : "");

export function nearRules(row: HoldingRow, side: RuleItem["side"]): RuleItem[] {
  return row.rules.filter((r) => r.side === side && r.near && !r.met);
}

/** "Lãi đạt 10%: +12,30% (ngưỡng 10,00)"; quy tắc dạng chữ chỉ ghi nhãn; số phiên, khối lượng, RS ghi theo `detail`
 * (giống tin Telegram, `alerts.py::_rule_detail`). */
export function ruleDetail(r: RuleItem): string {
  return setPrefix(r) + ruleDetailBare(r);
}

function ruleDetailBare(r: RuleItem): string {
  if (r.now_type === "text") return r.label;
  if (r.threshold == null || r.now_type === "sessions" || r.now_type === "ratio" || r.now == null) return r.detail ? `${r.label}: ${r.detail}` : r.label;
  const now = r.now_type === "pct" ? fmtPct2(r.now as number) : fmtPrice(r.now as number);
  return `${r.label}: ${now} (ngưỡng ${fmtPrice(r.threshold)})${r.detail ? ` · ${r.detail}` : ""}`;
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
  return price(r.threshold);
}

export function nearDetail(r: RuleItem): string {
  return setPrefix(r) + nearDetailBare(r);
}

function nearDetailBare(r: RuleItem): string {
  if (r.now_type === "text") return r.now == null ? r.label : `${r.label}, đang ${r.now}`;
  if (r.gap_pct != null) return `${r.label}, giá còn cách ${fmtPct2(r.gap_pct)}`;
  return r.detail ? `${r.label}: ${r.detail}` : r.label;
}

const LEVEL_NAME: Record<LevelKind, string> = { support: "hỗ trợ", resistance: "kháng cự", confirm: "xác nhận", invalidate: "vô hiệu" };

/** Một thay đổi so với phiên trước, viết thành câu. */
export function changeText(c: HoldingChange): string {
  if (c.kind !== "level") return `${c.kind === "stage" ? "Giai đoạn" : "Pha"}: ${c.from} → ${c.to}`;
  const dir = c.direction === "below" ? "xuống dưới" : "lên trên";
  return `Đóng cửa ${fmtPrice(c.close)} cắt ${dir} mức ${LEVEL_NAME[c.level]} ${fmtPrice(c.price)} (phiên trước ${fmtPrice(c.prev_close)})`;
}

export const changedRows = (rows: HoldingRow[]) => rows.filter((r) => r.changes && r.changes.length > 0);
