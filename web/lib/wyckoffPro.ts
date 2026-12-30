// Phần tính thuần của trang Phương pháp Wyckoff (components/wyckoff-pro/): nến trực tiếp, giá ở thanh mã, nhãn trạng thái dữ
// liệu, ghi chú, cảnh báo giá và nét vẽ lưu trên máy. Số liệu phân tích lấy nguyên từ API (`Analysis.pro`).
import { sameIsoWeek } from "@/components/dashboard/chartTime";
import { getSession } from "./api";
import { fmtDate, fmtTime } from "./format";
import type { Analysis, LtsrEvent, LtsrPattern, ProTone, RealtimeBar, RealtimeCandle, VolumeMarkKind } from "./types";

export type Span = { from: number; to: number };
export type LayerKey = "range" | "events" | "volume" | "phase" | "pattern" | "rsi" | "macd";
export type ProLayers = Record<LayerKey, boolean>;
export type Phase = "A" | "B" | "C" | "D" | "E";
export const PHASES: Phase[] = ["A", "B", "C", "D", "E"];
/** Token màu của một pha tại nến `i`. Pha E là xu hướng mới: xanh khi giai đoạn đang tăng, đỏ khi đang giảm. */
export function phaseColor(d: Analysis, phase: Phase, i: number): string {
  const stage = phase === "E" ? d.stage_segments.find((s) => s.i0 <= i && i <= s.i1)?.kind : undefined;
  return stage?.startsWith("up") ? "pos" : `pro-phase-${phase.toLowerCase()}`;
}

export const isPhase = (x: string | null | undefined): x is Phase => PHASES.includes(x as Phase);

const TONES: Record<ProTone, string[]> = {
  climax: ["PS", "SC", "PSY", "BC"], neutral: ["AR", "ST", "Test", "AR(d)", "ST(d)"], demand: ["Spring", "SOS", "LPS"], supply: ["UT", "UTAD", "SOW", "LPSY"],
};

/** Nhóm màu của một loại sự kiện, cùng nhóm với `EVENT_NAMES` ở wyckoff/web/wyckoff_pro.py. */
export function toneOf(kind: string): ProTone {
  const base = kind.replace(" nội bộ", "");
  return (Object.keys(TONES) as ProTone[]).find((t) => TONES[t].includes(base)) ?? "neutral";
}

/** Màu chữ theo dấu: tăng, giảm, đứng giá. */
export const signTone = (x: number | null | undefined) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");

/** Nến của một ngày: khớp đúng ngày, không thì nến cuối cùng trước ngày đó (khung tuần); -1 nếu ngoài dữ liệu. */
export function barIndexOf(bars: { t: string }[], iso: string): number {
  let lo = 0, hi = bars.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].t <= iso) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/** Màu mốc của mẫu hình LTSR (token `--color-ltsr-*`). */
export const PATTERN_COLOR: Record<string, string> = { T: "ltsr-test", SO: "ltsr-sell", R: "ltsr-reject", ST: "ltsr-retest", C: "ltsr-confirm", F: "ltsr-fail" };
/** Màu ký hiệu trên cột khối lượng (wyckoff/volume_marks.py). */
export const VOLUME_MARK_COLOR: Record<VolumeMarkKind, string> = {
  surge: "pos", selloff: "neg", buying_climax: "vol-buy-climax", selling_climax: "vol-sell-climax", effort: "muted",
};
/** Chú giải ký hiệu ở tab Mẫu hình, theo thứ tự xuất hiện; ngưỡng cụ thể ở docs/ltsr.md nên không ghi số ở đây. */
export const PATTERN_LEGEND: { mark: string; name: string; text: string }[] = [
  { mark: "T", name: "Kiểm tra cung", text: "Phiên khối lượng thấp, biên độ hẹp gần vùng hỗ trợ." },
  { mark: "SO", name: "Bán mạnh", text: "Phiên giảm trong vài phiên sau T, khối lượng và biên độ lớn hơn hẳn." },
  { mark: "R", name: "Từ chối giảm", text: "Lực bán không tiếp diễn, giá giữ được hoặc hồi lên." },
  { mark: "ST", name: "Kiểm tra lại", text: "Giá về gần đáy SO, khối lượng nhỏ hơn. Có lần không có bước này." },
  { mark: "C", name: "Xác nhận", text: "Phiên tăng có lực cầu, vượt mức xác nhận." },
];
/** Số thứ tự nhãn LTSR trên biểu đồ bắt đầu từ đây để không trùng `chart_events` */
export const PATTERN_ID = 100_000;
export interface PatternMark { id: number; i: number; mark: string; event: LtsrEvent }
/** Các mốc vẽ được của một mẫu hình; nhiều mốc cùng phiên thì gộp chữ, giữ nội dung của mốc sau. */
export function patternMarks(d: Pick<Analysis, "bars">, p: LtsrPattern | null): PatternMark[] {
  const out: PatternMark[] = [];
  p?.events.forEach((event, k) => {
    const i = event.mark ? barIndexOf(d.bars, event.date) : -1;
    if (i < 0) return;
    const at = out.findIndex((m) => m.i === i);
    if (at >= 0) out[at] = { id: PATTERN_ID + k, i, mark: `${out[at].mark}·${event.mark}`, event };
    else out.push({ id: PATTERN_ID + k, i, mark: event.mark!, event });
  });
  return out;
}

export interface Live { bar: RealtimeCandle; index: number; time: string }

/** Nến trực tiếp trên biểu đồ. Khung tuần cùng tuần với nến cuối thì thay nến cuối (API đã gộp cả tuần), còn lại nối thêm. */
export function placeLive(d: Analysis, rt: RealtimeBar | null): Live | null {
  const last = d.bars[d.bars.length - 1];
  if (rt?.status !== "live" || !rt.bar || !last) return null;
  if (d.timeframe === "1W" && sameIsoWeek(last.t, rt.bar.t)) return { bar: rt.bar, index: d.bars.length - 1, time: last.t };
  return rt.bar.t <= last.t ? null : { bar: rt.bar, index: d.bars.length, time: rt.bar.t };
}

/** Nến tuần cuối chưa hết tuần (phiên cuối trước thứ Sáu): khối lượng còn thiếu phiên. */
export const weekOpen = (d: Analysis) => d.timeframe === "1W" && new Date(`${d.as_of}T00:00:00Z`).getUTCDay() < 5;

export interface ShownQuote { price: number; change: number | null; pct: number | null; high: number; low: number; volume: number; live: boolean }

/** Số ở thanh mã: giá khớp trong phiên khi có, còn lại là phiên cuối đã phân tích. */
export function shownQuote(d: Analysis, rt: RealtimeBar | null, live: Live | null): ShownQuote {
  const q = d.pro.quote;
  const now = rt?.status === "live" ? rt.quote : null;
  if (!now) return { price: q.price, change: q.change, pct: q.pct, high: q.high, low: q.low, volume: q.volume, live: false };
  return {
    price: now.price, change: now.change, pct: now.change_pct, high: live?.bar.h ?? q.high, low: live?.bar.l ?? q.low,
    volume: live?.bar.v ?? now.volume ?? q.volume, live: true,
  };
}

export interface DataStatus { text: string; title: string; tone: string }

/** Trạng thái dữ liệu ở cuối dòng OHLC. `stale`: lần hỏi giá trực tiếp gần nhất lỗi. */
export function dataStatus(d: Analysis, rt: RealtimeBar | null, stale: boolean): DataStatus {
  if (rt?.status === "live" && rt.quote) {
    const at = fmtTime(rt.quote.updated);
    return stale
      ? { text: `Mất kết nối · ${at}`, title: `Không nhận được giá mới, đang thử lại. Số đang hiện là giá khớp lúc ${at}.`, tone: "text-neg" }
      : { text: `Trực tiếp · ${at}`, title: "Giá khớp trên sàn trong phiên, chưa vào dữ liệu phân tích", tone: "text-pos" };
  }
  if (rt?.status === "waiting") return { text: "Chờ lệnh khớp đầu tiên", title: rt.note ?? "", tone: "text-muted" };
  if (rt?.status === "held") return { text: "Giá hôm nay đã điều chỉnh, chờ đồng bộ", title: rt.note ?? "", tone: "text-muted" };
  const day = fmtDate(d.as_of);
  if (d.symbol === "DEMO") return { text: "Dữ liệu tổng hợp", title: `Mã DEMO dùng dữ liệu tổng hợp, không phải giá thật; tới phiên ${day}`, tone: "text-muted" };
  const days = (Date.now() - new Date(`${d.as_of}T15:00:00+07:00`).getTime()) / 86_400_000;
  return days <= 4
    ? { text: "Dữ liệu cuối phiên", title: `Dữ liệu tới phiên ${day}, cập nhật sau giờ đóng cửa`, tone: "text-pos" }
    : { text: `Dữ liệu dừng ở ${day}`, title: "Chưa có phiên mới hơn", tone: "text-pro" };
}

// Ghi chú, cảnh báo giá, nét vẽ: chỉ lưu trong trình duyệt này, tách theo tài khoản để người dùng chung máy không thấy của nhau.

let owner: Promise<string> | null = null;

/** Mã ngắn của tài khoản (cyrb53) để tách khóa lưu: tên đăng nhập thường là email, không để lộ trong bộ nhớ của trình duyệt dùng chung. */
export function ownerId(name: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const ch of name) {
    const c = ch.codePointAt(0) ?? 0;
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Tài khoản dùng làm khóa lưu; không hỏi được thì lần sau hỏi lại. */
export function storageOwner(): Promise<string> {
  owner ??= getSession().then((s) => ownerId(s.username ?? "khach")).catch((err: unknown) => {
    owner = null;
    throw err;
  });
  return owner;
}

/** Điều kiện cảnh báo: đóng cửa dưới (`down`) hoặc trên (`up`) một mức giá, nghìn đồng */
export interface PriceRule { side: "down" | "up"; price: number }

export type DrawKind = "hline" | "slope" | "ruler";
export interface DrawPoint { t: string; price: number }
/** Nét vẽ neo theo ngày và giá nên còn đúng chỗ khi có phiên mới; đường ngang chỉ có một điểm. */
export interface Drawing { kind: DrawKind; a: DrawPoint; b?: DrawPoint }

export const noteKey = (who: string, symbol: string, day: string) => `wyckoff:pro:${who}:note:${symbol}:${day}`;
export const rulesKey = (who: string, symbol: string) => `wyckoff:pro:${who}:rules:${symbol}`;
export const drawKey = (who: string, symbol: string, tf: string) => `wyckoff:pro:${who}:draw:${symbol}:${tf}`;

export function readStore(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Trả về false khi trình duyệt chặn lưu hoặc hết chỗ. */
export function writeStore(key: string, value: string | null): boolean {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Danh sách lưu dạng JSON; phần tử hỏng thì bỏ. */
function parseList<T>(raw: string | null, ok: (x: T) => boolean): T[] {
  try {
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? (list as T[]).filter((x) => typeof x === "object" && x !== null && ok(x)) : [];
  } catch {
    return [];
  }
}

const isPrice = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x > 0;
const isPoint = (p: DrawPoint | undefined) => !!p && typeof p.t === "string" && isPrice(p.price);

export const parseRules = (raw: string | null) => parseList<PriceRule>(raw, (r) => (r.side === "down" || r.side === "up") && isPrice(r.price));
export const parseDrawings = (raw: string | null) =>
  parseList<Drawing>(raw, (d) => isPoint(d.a) && (d.kind === "hline" || ((d.kind === "slope" || d.kind === "ruler") && isPoint(d.b))));

/** Giá đóng cửa đã thỏa điều kiện chưa. */
export const ruleHit = (r: PriceRule, price: number) => (r.side === "down" ? price < r.price : price > r.price);

/** "20,45", "20.45" -> 20.45; "1.725,36" -> 1725.36; không đọc được, không dương hoặc quá hai chữ số thập phân thì null. */
export function parsePrice(text: string): number | null {
  let s = text.trim().replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, "");   // có dấu phẩy thập phân thì dấu chấm là ngăn hàng nghìn
  if (!/^\d{1,6}([.,]\d{1,2})?$/.test(s)) return null;
  const n = Number(s.replace(",", "."));
  return n > 0 ? n : null;
}
