// Lịch sử bộ lọc của trang Lọc cổ phiếu: giải nén GET /api/scan/history, đếm số mã khớp từng phiên quét, tìm mã mới khớp và mã
// không còn khớp (docs/screener.md#lịch-sử-bộ-lọc). Module thuần: hàm lọc truyền vào qua `match` để test không cần import runtime.
import type { FilterRow } from "./screener";
import type { ScanHistoryData } from "./types";

export interface HistorySession {
  asOf: string;
  /** Số thứ tự bộ quy tắc Wyckoff; null là lượt quét cũ không ghi lại */
  rules: number | null;
  /** Số thứ tự bộ ngưỡng mẫu hình LTSR; null là lượt quét chưa có mẫu hình này */
  ltsr: number | null;
  rows: FilterRow[];
}
type Match = (r: FilterRow) => boolean;

const TEXT_COLS = ["stage_group", "stage_status", "phase", "ltsr_state"];

/** `held`: mã đang giữ hiện nay (lượt quét dùng chung cho mọi người nên không ghi mã đang giữ). Phiên cũ trước mới sau. */
export function unpackHistory(d: ScanHistoryData, held: ReadonlySet<string>): HistorySession[] {
  return d.sessions.map((s) => {
    const cols = Object.entries(s.cols);
    return {
      asOf: s.as_of,
      rules: s.rules,
      ltsr: s.ltsr ?? null,
      rows: s.at.map((at, i) => {
        const symbol = d.symbols[at];
        const row: Record<string, unknown> = {
          symbol, held: held.has(symbol), exchange: d.exchange[at], sector: d.sector[at],
          events: s.events[i].map(([kind, ago, sure]) => ({ kind: d.words[kind], ago, status: sure ? "confirmed" : "potential" })),
        };
        for (const [key, xs] of cols) {
          const x = xs[i];
          row[key] = x != null && TEXT_COLS.includes(key) ? d.words[x] : x;
        }
        return row as unknown as FilterRow;
      }),
    };
  });
}

export const countMatches = (rows: FilterRow[], match: Match) => rows.reduce((n, r) => n + (match(r) ? 1 : 0), 0);

type Versions = Pick<HistorySession, "rules" | "ltsr">;
/** Hai phiên so được với nhau: bộ lọc không dựa vào nhận định Wyckoff, hoặc hai lượt quét chạy cùng bộ quy tắc; có điều kiện LTSR thì
 *  còn phải cùng bộ ngưỡng LTSR. */
export const comparable = (a: Versions, b: Versions, needsRules: boolean, needsLtsr = false) =>
  (!needsRules || (a.rules != null && a.rules === b.rules)) && (!needsLtsr || (a.ltsr != null && a.ltsr === b.ltsr));

export interface Moves {
  /** Khớp ở phiên này, không khớp ở phiên trước */
  entered: string[];
  /** Khớp ở phiên trước, không còn khớp */
  left: string[];
}
/** Chỉ tính mã có mặt trong cả hai lượt quét: mã vừa được thêm vào danh sách quét không phải là mã mới khớp. Xếp theo GTGD. */
export function compareSessions(now: FilterRow[], before: FilterRow[], match: Match): Moves {
  const was = new Map(before.map((r) => [r.symbol, match(r)]));
  const out: Moves = { entered: [], left: [] };
  for (const r of [...now].sort((a, b) => b.value20 - a.value20)) {
    const old = was.get(r.symbol);
    if (old === undefined) continue;
    const is = match(r);
    if (is && !old) out.entered.push(r.symbol);
    if (!is && old) out.left.push(r.symbol);
  }
  return out;
}

// ---- Nhãn mã trên bản đồ

export interface MapPoint { symbol: string; x: number; y: number; r: number }
/** Nhãn đặt bên phải chấm, theo thứ tự `points` (chấm lớn trước). Bỏ nhãn đè lên nhãn khác, đè chấm khớp đủ lớn hoặc tràn mép phải. */
export function placeLabels(points: MapPoint[], right: number, limit = 26): { symbol: string; x: number; y: number }[] {
  const boxes: { a: number; b: number; c: number; d: number; symbol: string; x: number; y: number }[] = [];
  for (const p of points) {
    if (boxes.length >= limit) break;
    const a = p.x + p.r + 3, c = a + p.symbol.length * 8 + 4, b = p.y - 8, d = p.y + 6;
    if (c > right) continue;
    if (boxes.some((o) => a < o.c && c > o.a && b < o.d && d > o.b)) continue;
    if (points.some((o) => o !== p && o.r > 5.5 && o.x + o.r > a && o.x - o.r < c && o.y + o.r > b && o.y - o.r < d)) continue;
    boxes.push({ a, b, c, d, symbol: p.symbol, x: a, y: p.y + 4 });
  }
  return boxes.map(({ symbol, x, y }) => ({ symbol, x, y }));
}
