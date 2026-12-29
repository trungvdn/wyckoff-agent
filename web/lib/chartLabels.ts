// Xếp nhãn trên biểu đồ trang Phương pháp Wyckoff (components/wyckoff-pro/chartLayers.ts): thẻ giá trên trục, vạch chia của trục giá và trục
// ngày, chỗ trống cho nhãn trên vùng giá. Chỉ tính hình học từ tọa độ và bề rộng chữ thật của lần vẽ đó, không đụng canvas nên kiểm được bằng
// test (chartLabels.test.mjs). Nhãn quan trọng xếp trước; nhãn sau tránh nhãn trước, hết chỗ thì bỏ chứ không đè.

export interface Box { l: number; r: number; t: number; b: number }

export const overlaps = (a: Box, b: Box, gapX = 3, gapY = 2) => a.l < b.r + gapX && a.r > b.l - gapX && a.t < b.b + gapY && a.b > b.t - gapY;

// Trục giá

/** Một mức giá cần thẻ trên trục. `y`: chỗ thật của mức giá; `rank`: 0 là quan trọng nhất (giá hiện tại), thẻ này không bao giờ bị dời. */
export interface Tag { text: string; y: number; rank: number; color: string }
export interface MergedTag extends Tag {
  /** Màu của mức khác cùng giá đã gộp vào thẻ này */
  also: string | null;
}
export interface PlacedTag extends MergedTag {
  /** Tâm thẻ sau khi xếp; khác `y` thì vẽ đường dẫn từ mức giá thật tới thẻ */
  at: number;
}

/** Hai mức cùng giá (cùng chữ hiển thị) chỉ còn một thẻ, theo mức quan trọng hơn. */
export function mergeTags(tags: Tag[]): MergedTag[] {
  const out: MergedTag[] = [];
  for (const t of [...tags].sort((a, b) => a.rank - b.rank)) {
    const same = out.find((x) => x.text === t.text);
    if (!same) out.push({ ...t, also: null });
    else if (same.also === null && t.color !== same.color) same.also = t.color;
  }
  return out;
}

/** Đẩy các thẻ đã sắp theo `y` ra khỏi nhau, thẻ quan trọng nhất đứng yên; null khi không đủ chỗ. */
function solve(tags: MergedTag[], h: number, height: number): number[] | null {
  const lo = h / 2, hi = height - h / 2;
  const fixed = tags.reduce((best, t, i) => (t.rank < tags[best].rank ? i : best), 0);
  const at = tags.map((t) => Math.min(Math.max(t.y, lo), hi));
  for (let i = fixed - 1; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1] - h);
  for (let i = fixed + 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + h);
  return at[0] < lo - 0.01 || at[at.length - 1] > hi + 0.01 ? null : at;
}

/** Xếp thẻ giá trên trục cao `height`: không đè nhau, giữ thứ tự giá, lệch khỏi chỗ thật nhiều nhất `limit`; không đủ chỗ thì bỏ thẻ ít quan trọng nhất. */
export function stackTags(tags: Tag[], h: number, height: number, limit = h * 2.2): PlacedTag[] {
  let kept = mergeTags(tags.filter((t) => t.y >= 0 && t.y <= height)).sort((a, b) => a.y - b.y || a.rank - b.rank);
  while (kept.length) {
    const at = solve(kept, h, height);
    if (at && kept.every((t, i) => Math.abs(at[i] - t.y) <= Math.max(limit, h))) return kept.map((t, i) => ({ ...t, at: at[i] }));
    const worst = Math.max(...kept.map((t) => t.rank));
    const drop = kept.findLastIndex((t) => t.rank === worst);
    kept = kept.filter((_, i) => i !== drop);
  }
  return [];
}

/** Vạch chia trục giá: bội số tròn (1, 2, 2,5, 5 × lũy thừa của 10) cách nhau ít nhất `gap` px. `px`: số px của một đơn vị giá. */
export function priceTicks(min: number, max: number, px: number, gap: number): number[] {
  if (!(px > 0) || !(max > min)) return [];
  const least = Math.max(gap / px, 0.01);
  const base = 10 ** Math.floor(Math.log10(least) + 1e-9);
  const step = [1, 2, 2.5, 5, 10].map((k) => k * base).find((s) => s >= least - 1e-9 && Math.abs(s * 100 - Math.round(s * 100)) < 1e-6) ?? 10 * base;
  const out: number[] = [];
  for (let k = Math.ceil(min / step - 1e-9); k * step <= max + 1e-9 && out.length < 200; k++) out.push(Math.round(k * step * 100) / 100);
  return out;
}

// Trục ngày

/** Độ quan trọng của ngày trên trục: phiên cuối, đầu năm, đầu tháng, đầu tuần, ngày thường. */
function dayWeight(days: string[], i: number): number {
  if (i === days.length - 1) return 4;
  const a = days[i - 1], b = days[i];
  if (i === 0) return 0;
  if (a.slice(0, 4) !== b.slice(0, 4)) return 3;
  if (a.slice(0, 7) !== b.slice(0, 7)) return 2;
  const week = (s: string) => Math.floor((Date.parse(s) / 86_400_000 + 3) / 7);   // tuần bắt đầu từ thứ Hai
  return week(a) !== week(b) ? 1 : 0;
}

/** Nến được ghi ngày trên trục, cách nhau ít nhất `gap` nến. Chọn trên cả chuỗi nên kéo biểu đồ thì nhãn không nhảy chỗ. */
export function dayMarks(days: string[], gap: number): number[] {
  const need = Math.max(1, Math.ceil(gap));
  const groups: number[][] = [[], [], [], [], []];
  for (let i = 0; i < days.length; i++) groups[dayWeight(days, i)].push(i);
  let marks: number[] = [];
  for (const group of groups.reverse()) {
    const next: number[] = [];
    let j = 0;
    for (const i of group) {
      while (j < marks.length && marks[j] < i) next.push(marks[j++]);
      if ((next.length && i - next[next.length - 1] < need) || (j < marks.length && marks[j] - i < need)) continue;
      next.push(i);
    }
    marks = [...next, ...marks.slice(j)];
  }
  return marks;
}

/** Những nhãn vẽ được trọn chữ: không bị cắt ở hai mép, không chạm khoảng `block` (chữ "Giả định" của vùng dự đoán). */
export function visibleMarks(marks: number[], x: (i: number) => number, width: number, text: number, block: { l: number; r: number } | null): { i: number; x: number }[] {
  const out: { i: number; x: number }[] = [];
  for (const i of marks) {
    const at = x(i), l = at - text / 2, r = at + text / 2;
    if (l < 2 || r > width - 2 || (block && l < block.r + 8 && r > block.l - 8)) continue;
    out.push({ i, x: at });
  }
  return out;
}

/** Chỗ cho chữ "Giả định" dưới vùng dự đoán [from, to]: giữa vùng, dời sang phải để chừa ngày của phiên cuối (mép phải `last`); không đủ chỗ thì
 *  bỏ chữ này, giữ ngày, vì dải phía trên đã ghi DỰ ĐOÁN. */
export function zoneText(from: number, to: number, text: number, last: number | null): { l: number; r: number } | null {
  const l = Math.max((from + to - text) / 2, from + 5, last === null ? 0 : last + 8);
  return l + text <= to - 1 ? { l, r: l + text } : null;
}

// Vùng giá

/** Nến trên vùng giá: nến `i` ở `x0 + i × step`, giá `p` ở `y0 + p × k`. */
export interface Columns { bars: { o: number; h: number; l: number; c: number }[]; x0: number; step: number; y0: number; k: number }
export type Avoid = "wick" | "body";

/** Chỗ đã có trên vùng giá: nhãn đã đặt và nến. */
export class Board {
  readonly taken: Box[] = [];
  readonly area: Box;
  private readonly columns: Columns;

  constructor(area: Box, columns: Columns) {
    this.area = area;
    this.columns = columns;
  }

  add(b: Box) {
    this.taken.push(b);
  }

  /** Khung có chạm nến nào không: `wick` tính cả râu, `body` chỉ tính thân. */
  onCandles(b: Box, part: Avoid): boolean {
    const { bars, x0, step, y0, k } = this.columns;
    const half = part === "body" ? step * 0.4 : 0.5;
    const from = Math.max(Math.ceil((b.l - half - x0) / step), 0), to = Math.min(Math.floor((b.r + half - x0) / step), bars.length - 1);
    for (let i = from; i <= to; i++) {
      const v = bars[i];
      const hi = part === "body" ? Math.max(v.o, v.c) : v.h, lo = part === "body" ? Math.min(v.o, v.c) : v.l;
      const p = y0 + hi * k, q = y0 + lo * k;
      if (Math.min(p, q) < b.b + 1 && Math.max(p, q) > b.t - 1) return true;
    }
    return false;
  }

  free(b: Box, part: Avoid | null): boolean {
    const a = this.area;
    if (b.l < a.l || b.r > a.r || b.t < a.t || b.b > a.b) return false;
    return !this.taken.some((p) => overlaps(b, p)) && !(part && this.onCandles(b, part));
  }

  /** Đường dẫn từ (x1, y1) tới (x2, y2) có đi qua nhãn nào đã đặt không. */
  crosses(x1: number, y1: number, x2: number, y2: number): boolean {
    return along(x1, y1, x2, y2).some((p) => this.taken.some((b) => p.x >= b.l && p.x <= b.r && p.y >= b.t && p.y <= b.b));
  }

  /** Giữ chỗ cho một đoạn thẳng (đường minh họa, đường dẫn) để nhãn đặt sau không nằm đè lên. */
  addLine(x1: number, y1: number, x2: number, y2: number) {
    for (const p of along(x1, y1, x2, y2)) this.add({ l: p.x - 1, r: p.x + 1, t: p.y - 2, b: p.y + 2 });
  }

  /** Chỗ đầu tiên trống trong `spots`: tránh cả râu nến trước, không được thì tránh thân nến. Đặt xong thì giữ chỗ. */
  place<T extends Box>(spots: T[], passes: Avoid[] = ["wick", "body"]): T | null {
    for (const part of passes) {
      const at = spots.find((b) => this.free(b, part));
      if (at) {
        this.add(at);
        return at;
      }
    }
    return null;
  }
}

/** Các điểm cách nhau nhiều nhất 6px dọc một đoạn thẳng. */
function along(x1: number, y1: number, x2: number, y2: number): { x: number; y: number }[] {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
  return Array.from({ length: n + 1 }, (_, j) => ({ x: x1 + ((x2 - x1) * j) / n, y: y1 + ((y2 - y1) * j) / n }));
}

/** Dãy vị trí xen kẽ hai bên `start`, cách nhau `step`, trong [min, max]. */
export function around(start: number, min: number, max: number, step: number): number[] {
  if (max < min) return [];
  const first = Math.min(Math.max(start, min), max);
  const out = [first];
  for (let d = step; first - d >= min || first + d <= max; d += step) {
    if (first + d <= max) out.push(first + d);
    if (first - d >= min) out.push(first - d);
  }
  return out;
}
