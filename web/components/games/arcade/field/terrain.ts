// Hình dạng ruộng bậc thang (docs/games.md#ruộng-bậc-thang), phần tính thuần không cần three.js. Mỗi Hạt Mầm là một cây lúa. Tầng của
// cấp k có đúng số cây cần để lên cấp kế tiếp (hiệu hai ngưỡng `floor` do server trả) nên kín một tầng là lên một cấp.

/** Số bậc ruộng của từng tầng: tầng nhiều cây hơn thì nhiều bậc hơn */
export const STEPS = [2, 3, 4, 5] as const;
export const STEP_COUNT = STEPS.reduce((a, b) => a + b, 0);
/** Bậc đầu tiên của từng cấp, chỗ đứng của cây mốc; cấp cuối ở đỉnh đồi */
export const FIRST_STEP = STEPS.reduce<number[]>((a, s) => [...a, a[a.length - 1] + s], [0]);
export const RISE = 0.44;

export type Spot = { x: number; y: number; z: number; tier: number; step: number };

/** Dãy số giả ngẫu nhiên có hạt cố định: ruộng của mọi người, mọi lần mở đều giống nhau */
export function randomFrom(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

/** Nhiễu trơn một chiều, từ -1 tới 1; `k` chọn đường khác nhau */
export function noise(x: number, k: number) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return (hash(i + k * 57) * (1 - u) + hash(i + 1 + k * 57) * u) * 2 - 1;
}

/** Mép trước của bậc `k` tại hoành độ `x`: đường đồng mức uốn quanh sườn đồi */
export function edge(k: number, x: number) {
  let z = 2 + 0.1 * x + 2.1 * Math.sin(x * 0.19 + 0.1) + 0.7 * Math.sin(x * 0.45 + 2);
  for (let i = 0; i < k; i++) z -= 1.72 + 0.48 * noise(x * 0.16 + 3, i) + 0.28 * noise(x * 0.42, i + 20);
  return z;
}

export const topOf = (step: number) => step * RISE;

/** Số cây của từng tầng từ các ngưỡng cấp bậc, ví dụ [0, 400, 1200, 3000, 7000] -> [400, 800, 1800, 4000] */
export const capsOf = (floors: readonly number[]) => floors.slice(1).map((f, i) => f - floors[i]);

/** Chỗ đứng của từng cây theo thứ tự mọc: xếp hàng dọc bờ, từ bậc thấp lên bậc cao, từ phải sang trái */
export function plantSpots(floors: readonly number[], rnd: () => number): Spot[] {
  const out: Spot[] = [];
  capsOf(floors).forEach((cap, tier) => {
    let left = cap;
    for (let s = 0; s < STEPS[tier]; s++) {
      const step = FIRST_STEP[tier] + s, want = Math.round(left / (STEPS[tier] - s));
      left -= want;
      const half = 10.5 + step * 0.62, rows = Math.max(3, Math.round(Math.sqrt((want * 1.15) / (half * 2)))), perRow = want / rows;
      for (let q = 0; q < want; q++) {
        const row = q % rows, col = Math.floor(q / rows);
        const x = 1.5 + half - ((col + 0.5 + (row % 2) * 0.35) / perRow) * half * 2 + (rnd() - 0.5) * 0.09;
        const front = edge(step, x) - 0.36, back = edge(step + 1, x) + 0.5;
        out.push({ x, y: topOf(step), z: front + (back - front) * ((row + 0.5) / rows) + (rnd() - 0.5) * 0.06, tier, step });
      }
    }
  });
  return out;
}
