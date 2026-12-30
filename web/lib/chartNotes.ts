// Ghi chú trên biểu đồ trang Phương pháp Wyckoff (#113, docs/handoff-dashboard.md#ghi-chú-trên-biểu-đồ): kiểu dữ liệu và phần tính thuần
// (nến của ghi chú, chỗ đặt, tìm kiếm, ghi chú cũ của trình duyệt). Không import gì lúc chạy để test bằng `node --test`.
import type { Timeframe } from "./types";

/** Chỗ người dùng kéo tới: số nến lệch so với nến của phiên, giá mép trên chia cho giá đóng cửa của nến đó */
export interface NoteSpot { bars: number; ratio: number }
export type NoteSpots = Partial<Record<Timeframe, NoteSpot>>;
export interface ChartNote { id: number; day: string; text: string; pos: NoteSpots; collapsed: boolean; created: string; updated: string }
export interface NewNote { day: string; text: string; pos?: NoteSpots; collapsed?: boolean; created?: string }
export type NotePatch = Partial<Pick<ChartNote, "day" | "text" | "pos" | "collapsed">>;
export interface LocalNote { symbol: string; day: string; text: string }

export const NOTE_MAX_CHARS = 2000;
export const IMPORT_BATCH = 200;

/** Nến của phiên `day`. Khung ngày: đúng ngày, không thì phiên liền trước. Khung tuần: nến mang ngày phiên cuối tuần nên lấy nến đầu tiên
 *  từ ngày đó trở đi. Mới hơn dữ liệu thì nến cuối; cũ hơn dữ liệu thì -1. */
export function noteIndex(bars: { t: string }[], day: string, tf: Timeframe): number {
  let lo = 0, hi = bars.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].t < day) lo = mid + 1; else hi = mid;
  }
  if (!bars.length) return -1;
  if (lo === bars.length) return lo - 1;
  if (bars[lo].t === day) return lo;
  // Nến tuần đầu tiên của dữ liệu cũng gồm vài ngày trước nhãn của nó
  if (tf === "1W") return lo > 0 || Date.parse(bars[0].t) - Date.parse(day) < 5 * 864e5 ? lo : -1;
  return lo - 1;
}

export interface Size { w: number; h: number }
export interface Point { x: number; y: number }
export const NOTE_GAP = 26;       // px giữa nến và ghi chú chưa kéo: chừa chỗ cho nhãn sự kiện
export const EDGE = 4;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/** Giữ ghi chú nằm trọn trong vùng giá. */
export const clampSpot = (p: Point, box: Size, pane: Size): Point => ({ x: clamp(p.x, EDGE, pane.w - box.w - EDGE), y: clamp(p.y, EDGE, pane.h - box.h - EDGE) });

/** Chỗ mặc định của ghi chú chưa kéo: ngay trên nến, không đủ chỗ thì dưới nến, tránh các ghi chú đã đặt (`taken`). Vùng giá đã kín thì xếp so le. */
export function defaultSpot(at: { x: number; high: number; low: number }, box: Size, pane: Size, taken: readonly (Point & Size)[]): Point {
  const above = at.high - NOTE_GAP - box.h, below = at.low + NOTE_GAP, middle = (at.high + at.low) / 2;
  const hits = (p: Point) => taken.filter((t) => p.x < t.x + t.w && t.x < p.x + box.w && p.y < t.y + t.h && t.y < p.y + box.h).length;
  const fits = (p: Point) => p.y >= EDGE && p.y + box.h <= pane.h - EDGE && !hits(p);
  const x = clampSpot({ x: at.x - box.w / 2, y: 0 }, box, pane).x;
  const distance = (p: Point) => Math.abs(p.y + box.h / 2 - middle);
  const beside = taken.flatMap((t) => [{ x, y: t.y - box.h - EDGE }, { x, y: t.y + t.h + EDGE }])
    .filter((p) => p.y + box.h <= at.high || p.y >= at.low)              // không che nến của chính nó
    .sort((p, q) => distance(p) - distance(q));
  const free = [{ x, y: above }, { x, y: below }, ...beside].find(fits);
  if (free) return free;
  const base = { x, y: above >= EDGE || below + box.h > pane.h - EDGE ? above : below }, step = hits(base) * 18;
  return { x: x + step, y: base.y + step };
}

/** Điểm trên mép ghi chú gần nến nhất, đầu của đường nối. */
export const edgeToward = (p: Point, box: Size, to: Point): Point => ({ x: clamp(to.x, p.x, p.x + box.w), y: clamp(to.y, p.y, p.y + box.h) });

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Tìm trong nội dung và ngày dd/mm/yyyy, không phân biệt dấu và hoa thường. */
export function searchNotes(notes: ChartNote[], query: string): ChartNote[] {
  const q = plain(query.trim());
  return !q ? notes : notes.filter((n) => plain(`${n.text} ${n.day.split("-").reverse().join("/")}`).includes(q));
}

/** Phiên mới trước; cùng phiên thì viết sau đứng trước. */
export const sortNotes = (notes: ChartNote[]) => [...notes].sort((a, b) => b.day.localeCompare(a.day) || b.created.localeCompare(a.created) || b.id - a.id);

/** Ghi chú bản cũ lưu ở trình duyệt với khóa `wyckoff:pro:<tài khoản>:note:<mã>:<phiên>`; khóa lạ hoặc nội dung trống thì bỏ qua. */
export function localNotes(entries: [string, string][], who: string): (LocalNote & { key: string })[] {
  const prefix = `wyckoff:pro:${who}:note:`;
  return entries.flatMap(([key, raw]) => {
    const m = key.startsWith(prefix) ? /^([A-Z0-9]{3,10}):(\d{4}-\d{2}-\d{2})$/.exec(key.slice(prefix.length)) : null;
    const text = raw.trim().slice(0, NOTE_MAX_CHARS);
    return m && text ? [{ key, symbol: m[1], day: m[2], text }] : [];
  });
}
