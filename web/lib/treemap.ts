// Chia ô treemap theo thuật toán "squarified" (Bruls, Huizing, van Wijk 2000): ô gần vuông nhất có thể, giữ thứ tự giảm
// dần theo diện tích. Chỉ là hình học để vẽ, không tính số liệu tài chính.

/** Bậc màu bản đồ nhiệt theo % thay đổi (ngưỡng cố định, đối xứng): 0–1%, 1–2%, 2–4%, từ 4%; `HEAT_MIX` là % pha màu. */
export const HEAT_STEPS = [1, 2, 4];
export const HEAT_MIX = [30, 46, 62, 80];
export function heatLevel(pct: number): number {
  const a = Math.abs(pct);
  return a < HEAT_STEPS[0] ? 0 : a < HEAT_STEPS[1] ? 1 : a < HEAT_STEPS[2] ? 2 : 3;
}

export type Rect = { x: number; y: number; w: number; h: number };
export type Placed<T> = Rect & { item: T };

function worst(row: number[], side: number): number {
  const sum = row.reduce((a, b) => a + b, 0);
  const max = Math.max(...row);
  const min = Math.min(...row);
  const s2 = side * side;
  const sum2 = sum * sum;
  return Math.max((s2 * max) / sum2, sum2 / (s2 * min));
}

/** Đặt `items` (kích thước `size(item)` > 0) vào hình chữ nhật `box`. Phần tử kích thước 0 bị bỏ. */
export function squarify<T>(items: T[], size: (t: T) => number, box: Rect): Placed<T>[] {
  const list = items.map((item) => ({ item, v: size(item) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const total = list.reduce((a, b) => a + b.v, 0);
  if (!total || box.w <= 0 || box.h <= 0) return [];
  const scale = (box.w * box.h) / total;
  const areas = list.map((x) => ({ item: x.item, a: x.v * scale }));
  const out: Placed<T>[] = [];
  let { x, y, w, h } = box;
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(w, h);
    const row: typeof areas = [areas[i]];
    i++;
    while (i < areas.length && worst([...row, areas[i]].map((r) => r.a), side) <= worst(row.map((r) => r.a), side)) {
      row.push(areas[i]);
      i++;
    }
    const sum = row.reduce((a, b) => a + b.a, 0);
    if (w >= h) {
      const cw = sum / h;
      let cy = y;
      for (const r of row) {
        const ch = r.a / cw;
        out.push({ x, y: cy, w: cw, h: ch, item: r.item });
        cy += ch;
      }
      x += cw;
      w -= cw;
    } else {
      const ch = sum / w;
      let cx = x;
      for (const r of row) {
        const cw = r.a / ch;
        out.push({ x: cx, y, w: cw, h: ch, item: r.item });
        cx += cw;
      }
      y += ch;
      h -= ch;
    }
  }
  return out;
}
