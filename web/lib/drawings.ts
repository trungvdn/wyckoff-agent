// Nét vẽ của người dùng trên biểu đồ trang Phương pháp Wyckoff, lưu theo tài khoản (docs/handoff-dashboard.md#công-cụ-vẽ): phần tính thuần
// (dời nét theo giá điều chỉnh, phần thay đổi cần gửi, nét cũ của trình duyệt). Không import gì lúc chạy để test bằng `node --test`.
import type { Timeframe } from "./types";

export type DrawKind = "hline" | "slope" | "ruler" | "range" | "text";
/** Giá đóng cửa của phiên `t`, đã xong lúc vẽ */
export interface DrawRef { t: string; c: number }
export interface DrawPoint { t: string; price: number; ref?: DrawRef }
export const TEXT_SIZES = ["s", "m", "l"] as const;
export const TEXT_COLORS = ["fg", "gold", "blue", "green", "red"] as const;
/** Kiểu của chữ; bỏ trống là cỡ vừa, màu chữ thường, không khung nền */
export interface TextStyle { size?: (typeof TEXT_SIZES)[number]; color?: (typeof TEXT_COLORS)[number]; box?: true }
/** Nét vẽ neo theo ngày và giá nên còn đúng chỗ khi có phiên mới; đường ngang chỉ có một điểm, khung Trading Range lưu hai góc đối diện, `plain` là tắt nhãn số liệu.
 *  Chữ: `a` là góc trên bên trái, `dx` là khoảng lệch khỏi nến tính bằng số nến (chữ nằm bên phải nến cuối, hoặc giữa hai nến). */
export interface Drawing extends TextStyle { id: string; kind: DrawKind; a: DrawPoint; b?: DrawPoint; plain?: true; text?: string; dx?: number }
/** Nét đã đổi; null là đã xóa */
export type Pending = ReadonlyMap<string, Drawing | null>;
export interface DrawingChanges { tf: Timeframe; put: Drawing[]; remove: string[] }

export const TEXT_MAX = 200;
const DX_MAX = 500;
export const PAGE_MAX = 50;          // wyckoff/chart_drawings.py
const SAME = 0.003;                  // lệch dưới 0,3% là do làm tròn giá, không phải điều chỉnh quyền

type Bars = readonly { t: string; c: number }[];
type IndexOf = (day: string) => number;

/** Mã của nét, chỉ cần khác nhau trong một mã cổ phiếu. */
export const newDrawingId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;

const exact = (bars: Bars, day: string) => bars.find((b) => b.t === day);

function anchorPoint(bars: Bars, p: DrawPoint, indexOf: IndexOf): DrawPoint {
  const i = indexOf(p.t);
  // Phiên liền trước chắc chắn đã đóng; nến cuối (nhất là nến tuần) còn đổi giá đóng cửa
  const bar = i < 0 ? undefined : bars[Math.max(i - 1, 0)];
  return { t: p.t, price: p.price, ...(bar ? { ref: { t: bar.t, c: bar.c } } : p.ref && { ref: p.ref }) };
}
/** Nét đang hiện -> nét để lưu: kèm giá tham chiếu của từng điểm. */
export const anchor = (bars: Bars, x: Drawing, indexOf: IndexOf): Drawing =>
  ({ ...x, a: anchorPoint(bars, x.a, indexOf), ...(x.b && { b: anchorPoint(bars, x.b, indexOf) }) });

function settlePoint(bars: Bars, p: DrawPoint, indexOf: IndexOf): DrawPoint {
  const i = indexOf(p.t), now = p.ref && exact(bars, p.ref.t);
  const f = p.ref && now ? now.c / p.ref.c : 1;
  return { t: i < 0 ? p.t : bars[i].t, price: Math.abs(f - 1) < SAME ? p.price : Math.max(Math.round(p.price * f * 100) / 100, 0.01) };
}
/** Nét đã lưu -> nét để hiện: đưa về đúng nến, dời giá khi giá cũ đã bị điều chỉnh. */
export const settle = (bars: Bars, x: Drawing, indexOf: IndexOf): Drawing =>
  ({ ...x, a: settlePoint(bars, x.a, indexOf), ...(x.b && { b: settlePoint(bars, x.b, indexOf) }) });

/** Nét chuyển từ bản cũ chưa có giá tham chiếu. */
export const unanchored = (x: Drawing) => !x.a.ref || (x.b !== undefined && !x.b.ref);

/** Phần khác nhau giữa hai danh sách; nét không đổi thì cùng một đối tượng. */
export function changesOf(before: readonly Drawing[], after: readonly Drawing[]): Map<string, Drawing | null> {
  const ids = new Set(after.map((x) => x.id)), out = new Map<string, Drawing | null>();
  for (const x of before) if (!ids.has(x.id)) out.set(x.id, null);
  for (const x of after) if (!before.includes(x)) out.set(x.id, x);
  return out;
}

/** Áp phần chưa lưu lên danh sách: sửa tại chỗ, nét mới xếp cuối. */
export function merge(list: readonly Drawing[], pending: Pending): Drawing[] {
  const ids = new Set(list.map((x) => x.id));
  const kept = list.flatMap((x) => { const v = pending.get(x.id); return v === undefined ? [x] : v ?? []; });
  return [...kept, ...[...pending].flatMap(([id, v]) => (v && !ids.has(id) ? [v] : []))];
}

const isPrice = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;
const isDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
const isId = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9-]{6,40}$/.test(x);      // DrawId ở wyckoff/web/app.py
const TWO = ["slope", "ruler", "range"];

function readPoint(p: Partial<DrawPoint> | undefined): DrawPoint | null {
  if (!p || !isDay(p.t) || !isPrice(p.price)) return null;
  return { t: p.t, price: p.price, ...(p.ref && isDay(p.ref.t) && isPrice(p.ref.c) && { ref: { t: p.ref.t, c: p.ref.c } }) };
}
/** Chữ người dùng gõ: bỏ khoảng trắng thừa hai đầu, tối đa `TEXT_MAX` ký tự. */
export const cleanText = (raw: string) => raw.replace(/\r\n?/g, "\n").trim().slice(0, TEXT_MAX).trimEnd();
/** Chỗ thả chữ theo trục nến (có phần lẻ) -> nến neo và khoảng lệch; ngoài dữ liệu thì neo vào nến đầu hoặc cuối. */
export function textSpot(at: number, last: number): { i: number; dx: number } {
  const i = Math.min(Math.max(Math.round(at), 0), last);
  return { i, dx: Math.round(Math.min(Math.max(at - i, -DX_MAX), DX_MAX) * 1000) / 1000 };
}
function readText(x: Partial<Drawing>): Partial<Drawing> | null {
  const text = typeof x.text === "string" ? cleanText(x.text) : "";
  if (!text) return null;
  return {
    text, dx: typeof x.dx === "number" && Math.abs(x.dx) <= DX_MAX ? x.dx : 0,
    ...(x.size && TEXT_SIZES.includes(x.size) && { size: x.size }), ...(x.color && TEXT_COLORS.includes(x.color) && { color: x.color }), ...(x.box === true && { box: true as const }),
  };
}

/** Nét lưu trong trình duyệt: bản cũ chưa có mã thì đặt mã theo nội dung, chuyển lại lần nữa không thành nét mới. Phần tử hỏng thì bỏ. */
export function readDrawings(raw: string | null, hash: (text: string) => string): Drawing[] {
  let list: unknown;
  try { list = raw ? JSON.parse(raw) : []; } catch { return []; }
  if (!Array.isArray(list)) return [];
  return (list as (Partial<Drawing> | null)[]).flatMap((x) => {
    const a = readPoint(x?.a), b = readPoint(x?.b);
    if (x?.kind === "text") {
      const style = readText(x);
      return a && style && isId(x.id) ? [{ id: x.id, kind: x.kind, a, ...style }] : [];
    }
    if (!x?.kind || !a || (x.kind !== "hline" && (!TWO.includes(x.kind) || !b))) return [];
    const id = isId(x.id) ? x.id : `cu-${hash(JSON.stringify([x.kind, a, b]))}`;
    return [{ id, kind: x.kind, a, ...(x.kind !== "hline" && b && { b }), ...(x.plain === true && { plain: true as const }) }];
  }).slice(-PAGE_MAX);
}

/** Bản nằm tạm trong trình duyệt của một trang -> phần chưa lưu, gồm cả nét đã xóa (`{id, gone: true}`). */
export function readPending(raw: string | null, hash: (text: string) => string): Map<string, Drawing | null> {
  const out = new Map<string, Drawing | null>(readDrawings(raw, hash).map((x) => [x.id, x]));
  try {
    for (const x of raw ? (JSON.parse(raw) as ({ id?: unknown; gone?: unknown } | null)[]) : []) if (x?.gone === true && typeof x.id === "string") out.set(x.id, null);
  } catch { /* bản hỏng: coi như trống */ }
  return out;
}
export const writePending = (p: Pending): string | null => (p.size ? JSON.stringify([...p].map(([id, v]) => v ?? { id, gone: true })) : null);
/** Phần chưa lưu -> thân gửi lên máy chủ. */
export const toChanges = (tf: Timeframe, p: Pending): DrawingChanges =>
  ({ tf, put: [...p.values()].flatMap((v) => v ?? []), remove: [...p].flatMap(([id, v]) => (v ? [] : [id])) });

/** Các khóa nét vẽ của tài khoản `who` trong trình duyệt. */
export function localPages(keys: readonly string[], who: string): { key: string; symbol: string; tf: Timeframe }[] {
  const prefix = `wyckoff:pro:${who}:draw:`;
  return keys.flatMap((key) => {
    const m = key.startsWith(prefix) ? /^([A-Z0-9]{3,10}):(1D|1W)$/.exec(key.slice(prefix.length)) : null;
    return m ? [{ key, symbol: m[1], tf: m[2] as Timeframe }] : [];
  });
}
