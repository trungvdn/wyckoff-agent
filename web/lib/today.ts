// Trang "Hôm nay": gom số liệu đã có từ API (thị trường, danh mục, kết quả quét, bộ lọc đã lưu).
// Không tính chỉ báo mới: chỉ chọn và so hai phiên quét bằng đúng hàm lọc của trang Lọc cổ phiếu.
import { fmtInt, fmtPct2, fmtPrice, fmtRatio } from "./format";
import { matches, normalizeFilters } from "./screener";
import type { HoldingChange, HoldingRow, LevelKind, RuleItem, SavedFilter, ScanRow, StageGroup, WatchOk, WatchRow } from "./types";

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
  return price(r.trigger ?? r.threshold);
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

/** Giờ hiện tại ở Việt Nam (0–23), không phụ thuộc múi giờ của máy chủ. */
export function vnHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" }).format(now));
}

/** Ngày hiện tại ở Việt Nam, ISO "2026-11-28". */
export function vnToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

/** Giờ phút hiện tại ở Việt Nam, "11:47". */
export function vnClock(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

/** Lời chào theo giờ Việt Nam: sáng tới 10:59, trưa tới 12:59, chiều tới 17:59, còn lại tối. */
export function greeting(hour: number): string {
  if (hour >= 4 && hour < 11) return "Chào buổi sáng";
  if (hour >= 11 && hour < 13) return "Chào buổi trưa";
  if (hour >= 13 && hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

/** Tên trong lời chào: tên đăng nhập, là email thì lấy phần trước "@"; không có thì null. */
export function greetName(username: string | null | undefined): string | null {
  const s = (username ?? "").trim();
  if (!s) return null;
  const at = s.indexOf("@");
  return at > 0 ? s.slice(0, at) : s;
}

/** Số ngày lịch từ `from` tới `to` (ISO ngày), âm khi `to` đã qua. */
export function daysBetween(from: string, to: string): number {
  const d = (s: string) => {
    const [y, m, dd] = s.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  return Math.round((d(to) - d(from)) / 86_400_000);
}

/** Nhóm giai đoạn hiện ở thẻ Mã mới khớp bộ lọc Wyckoff của trang Hôm nay. */
export const STAGE_GROUPS: { key: string; label: string; groups: StageGroup[] }[] = [
  { key: "acc", label: "Accumulation", groups: ["Accumulation", "Re-accumulation"] },
  { key: "markup", label: "Markup", groups: ["Markup"] },
];

/** Mã vừa vào từng nhóm giai đoạn: thuộc nhóm ở phiên quét mới nhất, phiên quét trước chưa thuộc (hoặc chưa có trong lượt quét).
 *  `previous` null: chưa có phiên để so, trả danh sách rỗng. Thứ tự theo mã, không xếp hạng. */
export function stageEntries(latest: ScanRow[], previous: ScanRow[] | null): { key: string; label: string; rows: ScanRow[]; total: number }[] {
  return STAGE_GROUPS.map((g) => {
    const inGroup = (r: ScanRow) => g.groups.includes(r.stage_group);
    const now = latest.filter(inGroup);
    const before = previous ? new Set(previous.filter(inGroup).map((r) => r.symbol)) : null;
    const rows = before ? now.filter((r) => !before.has(r.symbol)).sort((a, b) => a.symbol.localeCompare(b.symbol)) : [];
    return { key: g.key, label: g.label, rows, total: now.length };
  });
}

/** Gộp mã mới của nhiều nhóm (giai đoạn, bộ lọc đã lưu) thành một danh sách: mỗi mã một lần, kèm tên các nhóm vừa vào,
 *  theo thứ tự mã (không xếp hạng). */
export function mergeFresh(lists: { label: string; rows: ScanRow[] }[]): { row: ScanRow; labels: string[] }[] {
  const by = new Map<string, { row: ScanRow; labels: string[] }>();
  for (const l of lists) {
    for (const r of l.rows) {
      const hit = by.get(r.symbol);
      if (hit) { if (!hit.labels.includes(l.label)) hit.labels.push(l.label); }
      else by.set(r.symbol, { row: r, labels: [l.label] });
    }
  }
  return [...by.values()].sort((a, b) => a.row.symbol.localeCompare(b.row.symbol));
}

/** Mã theo dõi biến động giá mạnh nhất phiên cuối (theo trị tuyệt đối), chỉ để mô tả, không phải xếp hạng tốt xấu. */
export function topMovers(rows: WatchRow[], n: number): WatchOk[] {
  return rows
    .filter((r): r is WatchOk => r.error == null)
    .sort((a, b) => Math.abs(b.day_pct) - Math.abs(a.day_pct) || a.symbol.localeCompare(b.symbol))
    .slice(0, n);
}
