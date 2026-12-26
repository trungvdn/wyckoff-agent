// Thám tử Composite Man (#103): 8 kịch bản, bộ sinh biểu đồ và luật chấm. Biểu đồ là mô phỏng, dựng quanh đáp án nên đáp án biết
// trước; cùng (kịch bản, hạt giống) luôn ra cùng một biểu đồ. Không import gì để `node --test` chạy được (web/lib/composite.test.mjs).
// docs/games.md#thám-tử-composite-man.

export type Bar = { o: number; h: number; l: number; c: number; v: number };
/** Một bước: `at` là ba lựa chọn (chỉ số nến tăng dần, -1 là "Chưa có Spring"), `truth` là đáp án, `stop` là nến cuối đã hiện khi hỏi */
export type Step = { truth: number; stop: number; at: number[] };
type Decoy = "early" | "mid" | "sweep" | "calm" | "weak" | "strong" | "lower" | "half" | "heavy" | "high" | "touch" | "test" | "broke";
export type Case = {
  id: number; seed: number; name: string; lesson: string; bars: Bar[]; steps: Step[];
  /** Loại mồi nhử theo chỉ số nến, để soạn lời giải */
  why: Record<number, Decoy>;
  support: number; resistance: number;
};

export const CASES = [
  { id: 1, name: "Bến Sông Vắng", lesson: "SC là lúc bán tháo dồn dập rồi giá ngừng giảm, không chỉ là một nến đỏ dài." },
  { id: 2, name: "Tiếng Nổ Đến Sớm", lesson: "Khối lượng lớn nhất chưa chắc là SC. Đóng cửa sát đáy và còn rơi thì cung chưa cạn." },
  { id: 3, name: "Nhịp Hồi Giả", lesson: "AR là nhịp hồi mạnh đầu tiên sau SC. Đỉnh của nó cho kháng cự ban đầu." },
  { id: 4, name: "Lần Gõ Cửa Ồn Ào", lesson: "Về lại đáy SC mà khối lượng vẫn lớn thì chưa phải ST đạt. ST cần khối lượng và biên độ nhỏ hơn SC." },
  { id: 5, name: "Vết Trầy Dưới Đáy", lesson: "ST có thể xuyên nhẹ đáy SC. Khi vùng đi ngang chưa rõ thì cú xuyên đó chưa phải Spring." },
  { id: 6, name: "Sàn Nhà Sập", lesson: "Spring nằm ở việc lấy lại hỗ trợ, không nằm ở cú thủng. Thủng mà không quay lại là thủng thật." },
  { id: 7, name: "Kẻ Không Quay Lại", lesson: "Tích lũy không bắt buộc có Spring. Không có cú thủng thì đừng cố tìm." },
  { id: 8, name: "Cú Rũ Ầm Ĩ", lesson: "Spring khối lượng lớn vẫn hợp lệ nếu giá lấy lại hỗ trợ nhanh, nhưng càng cần chờ Test." },
];
export const STEPS = ["SC", "AR", "ST", "Spring"];
/** Số vụ mỗi ván */
export const RUN = 5;
const NO_SPRING = [6, 7];
const WITH_SPRING = [1, 2, 3, 4, 5, 8];
/** Từ dễ tới khó */
const ORDER = [1, 3, 2, 7, 4, 5, 6, 8];
/** Đơn vị giá khi dựng: 1,5% giá đáy SC; đáy SC luôn ở 0 */
const UNIT = 0.015;

/** Bộ sinh số ngẫu nhiên mulberry32: cùng hạt giống ra cùng dãy số. */
function rng(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tùy chọn một nến; `min`: không cho đáy nến thấp hơn, `max`: không cho đỉnh cao hơn. Thiếu thì ngẫu nhiên. */
type Shape = { o?: number; h?: number; l?: number; v?: number; min?: number; max?: number };

export function makeCase(id: number, seed: number): Case {
  const r = rng(seed * 1009 + id * 7919);
  const R = (a: number, b: number) => a + (b - a) * r();
  const b: Bar[] = [];
  const why: Record<number, Decoy> = {};
  let last = 13;
  const add = (c: number, k: Shape = {}) => {
    const o = k.o ?? last + R(-0.15, 0.15);
    let h = k.h ?? Math.max(o, c) + R(0.1, 0.45);
    let l = k.l ?? Math.min(o, c) - R(0.1, 0.45);
    if (k.min != null) l = Math.max(l, Math.min(k.min, o, c));
    if (k.max != null) h = Math.min(h, Math.max(k.max, o, c));
    b.push({ o, h, l, c, v: k.v ?? R(0.8, 1.2) });
    last = c;
    return b.length - 1;
  };
  const walk = (n: number, to: number, k: { v?: number; noise?: number; min?: number; max?: number } = {}) => {
    const from = last, z = k.noise ?? 0.32;
    let i = -1;
    for (let j = 1; j <= n; j++) i = add(from + ((to - from) * j) / n + (j < n ? R(-z, z) : 0), { v: (k.v ?? 1) * R(0.8, 1.2), min: k.min, max: k.max });
    return i;
  };
  const heavy = id === 4 || (id !== 5 && r() < 0.3);   // có lần chạm đáy còn đông người bán trước ST
  const loud = id === 2 || r() < 0.38;                 // cú rơi sớm to và ồn hơn cả SC, để không chọn bừa nến dài nhất
  const sweep = r() < 0.45;                            // phiên sau SC xuống thấp hơn SC một chút

  // ---- đà giảm
  add(13);
  walk(3 + Math.floor(R(0, 3)), 11.8, { v: 0.9 });
  walk(2, 12.3, { v: 0.7 });
  const e1 = last;
  const f1 = loud ? R(3.6, 4.2) : R(2.5, 3.1);
  const d1 = add(e1 - f1, { h: e1 + 0.2, l: e1 - f1 - 0.1, v: loud ? R(4.5, 5.2) : R(2.3, 3.3) });
  why[d1] = "early";
  walk(2 + Math.floor(R(0, 2)), 7.4, { v: 1.2 });
  const d2 = add(5.5, { l: 5.35, v: R(1.6, 2.2) });
  why[d2] = "mid";
  add(6.1, { v: 0.9 });
  add(4.3, { v: 1.4 });

  // ---- SC
  const sc = add(R(1.2, 1.8), { o: 3.4, h: 3.55, l: 0, v: loud ? R(3.3, 3.8) : R(3.8, 4.6) });
  const a1 = sweep ? add(R(1.4, 1.9), { o: 1, l: -R(0.15, 0.32), v: R(1.3, 1.7) }) : add(R(1.0, 1.3), { min: 0.45, v: R(1.5, 1.9) });
  why[a1] = sweep ? "sweep" : "calm";
  add(2.3, { min: 0.6, v: 1.3 });
  const a2 = add(1.8, { min: 0.8, v: R(0.9, 1.2) });
  why[a2] = "calm";
  const stopSC = add(2.6, { min: 0.9, v: 1.1 });

  // ---- AR
  let weak: number;
  if (id === 3) {
    weak = add(3.4, { h: 3.7, v: 0.7 });
    walk(3, 1.6, { v: 0.7, min: 0.8, max: 3.4 });
  } else {
    weak = add(R(3.4, 3.9), { h: R(4, 4.3), v: 1 });
    add(3, { min: 2, v: 0.8 });
  }
  why[weak] = "weak";
  const strong = add(last + R(2.3, 2.7), { v: R(2, 2.5) });
  why[strong] = "strong";
  walk(1 + Math.floor(R(0, 2)), 6.7, { v: 1.4, noise: 0.15, max: 7.3 });
  const top = R(8.1, 8.8);
  const ar = add(R(7.1, 7.5), { h: top, v: R(1.2, 1.6) });
  add(6.6, { max: 7.5, v: 1 });
  const l1 = add(R(6.9, 7.1), { h: R(7.3, 7.6), v: 0.9 });
  why[l1] = "lower";
  add(6, { max: 7, v: 0.9 });
  const l2 = add(R(6.3, 6.6), { h: R(6.8, 7.1), v: 0.8 });
  why[l2] = "lower";
  const stopAR = add(5.6, { max: 6.6, v: 0.9 });

  // ---- ST
  const m0 = add(3.9, { l: 3.75, v: R(1.4, 1.8) });
  why[m0] = "half";
  const m1 = add(4.1, { o: 3.8, l: R(3, 3.3), v: R(0.45, 0.6) });
  why[m1] = "half";
  let hv = -1;
  if (heavy) {
    add(3, { v: 1.4 });
    hv = add(R(0.45, 0.7), { o: 2.7, l: R(0.12, 0.3), v: b[sc].v * R(0.84, 0.95) });
    why[hv] = "heavy";
    walk(2, 2.7, { v: 1.2, min: 0.5 });
    add(1.9, { min: 1.2, v: 0.9 });
  } else walk(2, 2, { v: 0.9, min: 1.2 });
  const st = id === 5
    ? add(R(0.7, 1), { o: 1.3, l: -R(0.34, 0.48), h: 1.45, v: R(0.95, 1.2) })
    : add(R(1, 1.4), { o: 1.6, l: R(0.45, 0.9), h: 1.9, v: R(0.85, 1.15) });
  walk(2, 3.6, { v: 1, min: 0.95 });
  const b1 = add(3.1, { l: R(2.45, 2.7), v: R(0.6, 0.8) });
  why[b1] = "high";
  walk(2, 4.5, { v: 0.9 });
  const b2 = add(3.9, { l: R(3.2, 3.5), v: R(0.55, 0.75) });
  why[b2] = "high";
  const stopST = add(4.6, { min: 3.4, v: 0.9 });

  // ---- Spring
  walk(2, 5.8, { v: 1, max: 7 });
  walk(3, 1.7, { v: 0.8, min: 1 });
  const k1 = add(R(1.2, 1.5), { o: 1.5, l: R(0.4, 0.75), h: 1.9, v: R(0.7, 0.9) });
  why[k1] = "touch";
  walk(2, 3.4, { v: 0.9, min: 0.9 });
  let spring = -1, stop: number, suspects: number[];
  if (id === 7) {
    add(2.6, { min: 1.9, v: 0.7 });
    const near = add(R(2.4, 2.7), { o: 2.5, l: R(1.5, 1.9), h: 2.9, v: R(0.5, 0.65) });
    why[near] = "touch";
    stop = walk(4, 6.4, { v: 1.4, noise: 0.15, min: 2.2 });
    suspects = [k1, near];
  } else if (id === 6) {
    add(1.4, { min: 0.6, v: 1 });
    const x1 = add(-R(1.4, 1.8), { o: 1, l: -R(1.9, 2.1), v: R(2.4, 3) });
    add(-1, { h: -0.35, v: 1.2 });
    const x2 = add(-R(2.5, 2.9), { l: -R(3.1, 3.5), v: R(1.8, 2.4) });
    why[x1] = "broke";
    why[x2] = "broke";
    stop = walk(2, -2.4, { v: 1.2, max: -0.6 });
    suspects = r() < 0.6 ? [k1, x1] : [x1, x2];
  } else {
    add(1.3, { min: 0.5, v: 0.9 });
    spring = id === 8
      ? add(-R(1.2, 1.6), { o: 0.8, l: -R(2.1, 2.5), v: R(3, 3.6) })
      : add(R(-0.35, 0.7), { o: 0.7, h: 1.1, l: -R(1.15, 1.75), v: R(0.9, 1.4) });
    add(id === 8 ? R(0.8, 1.2) : R(1.3, 1.7), { v: id === 8 ? 2.4 : 1.2 });
    add(2.6, { min: 0.8, v: 1.3 });
    const test = add(R(1.8, 2.1), { l: R(1.1, 1.4), v: R(0.45, 0.6) });
    why[test] = "test";
    stop = add(3.1, { min: 1.5, v: 1.1 });
    suspects = r() < 0.5 ? [k1, spring] : [spring, test];
  }

  // ---- ba lựa chọn mỗi bước: đáp án ở vị trí ngẫu nhiên, mồi bắt buộc của kịch bản luôn có mặt
  const pickN = (xs: number[], n: number) => {
    const p = xs.slice();
    while (p.length > n) p.splice(Math.floor(r() * p.length), 1);
    return p;
  };
  const three = (truth: number, before: number[], after: number[], must: number | null) => {
    const lo = Math.max(1, 3 - after.length, must != null ? 2 : 1), hi = Math.min(3, before.length + 1);
    const pos = lo + Math.floor(r() * (hi - lo + 1));
    const pre = must != null ? [must, ...pickN(before.filter((x) => x !== must), pos - 2)] : pickN(before, pos - 1);
    return [...pre, truth, ...pickN(after, 3 - pos)].sort((p, q) => p - q);
  };
  const steps: Step[] = [
    { truth: sc, stop: stopSC, at: three(sc, [d1, d2], [a1, a2], loud ? d1 : null) },
    { truth: ar, stop: stopAR, at: three(ar, [weak, strong], [l1, l2], id === 3 ? weak : null) },
    { truth: st, stop: stopST, at: three(st, heavy ? [m0, m1, hv] : [m0, m1], [b1, b2], heavy ? hv : null) },
    { truth: spring, stop, at: [...suspects, -1] },
  ];

  const base = R(16, 38), shares = R(0.6, 2.4) * 1e6;
  const price = (u: number) => Math.round(base * (1 + u * UNIT) * 100) / 100;
  const bars = b.map((x) => ({ o: price(x.o), h: price(x.h), l: price(x.l), c: price(x.c), v: Math.round((x.v * shares) / 100) * 100 }));
  const { name, lesson } = CASES[id - 1];
  return { id, seed, name, lesson, bars, steps, why, support: bars[sc].l, resistance: bars[ar].h };
}

/** Năm vụ của một ván, từ dễ tới khó: một hoặc hai vụ không có Spring, còn lại có. */
export function pickRun(rand: () => number = Math.random): { id: number; seed: number }[] {
  const shuffle = (xs: number[]) => xs.map((x) => [rand(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  const none = shuffle(NO_SPRING).slice(0, rand() < 0.6 ? 1 : 2);
  const rest = shuffle(WITH_SPRING).slice(0, RUN - none.length);
  return [...none, ...rest].sort((p, q) => ORDER.indexOf(p) - ORDER.indexOf(q)).map((id) => ({ id, seed: 1 + Math.floor(rand() * 1e6) }));
}

/** Khối lượng so với trung bình tối đa 20 phiên trước. */
export function volumeRatio(bars: Bar[], i: number): number {
  const p = bars.slice(Math.max(0, i - 20), i);
  return p.length ? bars[i].v / (p.reduce((s, x) => s + x.v, 0) / p.length) : 1;
}

/** Vì sao nến `i` là hoặc không phải dấu của bước `s`. Mọi số tính từ các nến đã hiện; `dec1` định dạng một chữ số thập phân. */
export function reasonOf(k: Case, s: number, i: number, dec1: (x: number) => string): string {
  const { bars, steps, why, support } = k;
  const { truth, stop, at } = steps[s];
  const pct = (a: number, c: number) => `${dec1(Math.abs(a / c - 1) * 100)}%`;
  if (i === -1) {
    if (truth >= 0) return "Trên biểu đồ có một cú thủng hỗ trợ đã được lấy lại.";
    return why[at[1]] === "broke"
      ? `Giá thủng hỗ trợ và ${stop + 1 - at[1]} phiên liền đóng cửa bên dưới. Không lấy lại được thì không phải Spring.`
      : "Từ sau ST không nến nào thủng hỗ trợ, đáy còn cao dần. Không có cú thủng thì không có Spring.";
  }
  const x = bars[i], climax = bars[steps[0].truth];
  const ofClimax = `${Math.round((x.v / climax.v) * 100)}%`, times = dec1(volumeRatio(bars, i));
  if (i === truth) {
    if (s === 0) return `Khối lượng gấp ${times} lần trung bình, đóng cửa cao hơn đáy phiên ${pct(x.c, x.l)}, rồi giá ngừng rơi: lượng bán tháo đã có người nhận.`;
    if (s === 1) return `Đỉnh của nhịp hồi mạnh đầu tiên, cao hơn đáy SC ${pct(x.h, climax.l)}. Từ đây vùng đi ngang có kháng cự ban đầu.`;
    if (s === 2) return `Giá về lại vùng đáy SC, khối lượng chỉ bằng ${ofClimax} của SC và biên độ hẹp hơn: người bán đã thưa đi.${x.l < climax.l ? " Giá xuyên nhẹ đáy SC rồi lấy lại ngay trong phiên." : ""}`;
    const back = bars.findIndex((y, j) => j >= i && y.c > support) - i;
    return `Giá thủng hỗ trợ ${pct(x.l, support)} rồi đóng cửa trở lại trong vùng ${back ? `sau ${back} phiên` : "ngay trong phiên"}: cú thủng không giữ được. Khối lượng gấp ${times} lần trung bình.`;
  }
  const fall = pct(Math.min(...bars.slice(i + 1, stop + 1).map((y) => y.l)), x.c);
  switch (why[i]) {
    case "early": return `Giảm mạnh với khối lượng gấp ${times} lần trung bình, nhưng đóng cửa sát đáy và giá còn rơi thêm ${fall}: cung chưa cạn.`;
    case "mid": return `Một nến giảm giữa đà rơi. Sau đó giá còn mất thêm ${fall}.`;
    case "sweep": return `Xuống thấp hơn SC một chút nhưng khối lượng chỉ bằng ${ofClimax} của SC: đây là dư âm, không phải cao trào.`;
    case "calm": return `Đà bán đã dịu, khối lượng chỉ bằng ${ofClimax} của SC. Cao trào xảy ra trước đó.`;
    case "weak": return `Nhịp hồi này còn yếu. Giá đi tiếp lên cao hơn ${pct(bars[truth].h, x.h)} rồi mới dừng.`;
    case "strong": return `Nến tăng khỏe nhất của nhịp hồi, nhưng AR là nơi nhịp hồi dừng lại. Giá còn lên thêm ${pct(bars[truth].h, x.h)}.`;
    case "lower": return `Đỉnh này thấp hơn đỉnh trước ${pct(x.h, bars[truth].h)}: nhịp hồi đã dừng từ trước đó.`;
    case "half": return `Giá mới rơi nửa đường, còn cao hơn đáy SC ${pct(x.l, climax.l)}: chưa kiểm tra lại vùng bán tháo.`;
    case "heavy": return `Giá đã về đáy SC nhưng khối lượng vẫn bằng ${ofClimax} của SC: người bán còn đông, lần kiểm tra này chưa đạt.`;
    case "high": return `Đáy này cao hơn đáy SC ${pct(x.l, climax.l)}: giá chưa về tới vùng cần kiểm tra.`;
    case "touch": return "Nến này chỉ xuống gần hỗ trợ, không thủng: thêm một lần kiểm tra cung.";
    case "test": return "Nến này giữ trên đáy Spring với khối lượng thấp: đó là Test của Spring, đến sau cú thủng.";
    case "broke": return "Nến này thủng hỗ trợ, nhưng các phiên sau vẫn đóng cửa bên dưới: thủng thật.";
    default: return "";
  }
}

// ---------- Luật chấm. `picks`: lựa chọn (0, 1, 2) của từng bước, -1 là hết giờ

export const SEED_HIT = 2;
/** Thưởng thêm khi một vụ đủ bốn dấu */
export const SEED_WHOLE = 2;
export const MAX_SEEDS = RUN * (STEPS.length * SEED_HIT + SEED_WHOLE);

export const isHit = (k: Case, picks: number[], s: number) => (picks[s] ?? -1) >= 0 && k.steps[s].at[picks[s]] === k.steps[s].truth;
export const hitsOf = (k: Case, picks: number[]) => k.steps.filter((_, s) => isHit(k, picks, s)).length;
export function seedsOf(k: Case, picks: number[]): number {
  const n = hitsOf(k, picks);
  return n * SEED_HIT + (n === STEPS.length ? SEED_WHOLE : 0);
}

const RANKS: [number, string, string][] = [
  [19, "Cái bóng của Composite Man", "Bạn bám sát từng bước, gần như không lỡ dấu nào."],
  [14, "Thám tử phòng nến", "Bạn đọc được phần lớn dấu vết, chỉ còn vài chỗ bị đánh lừa."],
  [8, "Tập sự theo dấu", "Bạn đã thấy đường đi, nhưng mồi nhử còn kéo bạn lạc vài lần."],
  [0, "Người qua đường", "Dấu chân vẫn còn đó. Đọc lại năm vụ bên dưới rồi thử ván nữa."],
];
/** Danh hiệu theo số dấu đúng trên 20 dấu của ván; `won` (tính là ván thắng) từ Thám tử phòng nến trở lên. */
export function rankOf(hits: number): { title: string; note: string; won: boolean } {
  const [, title, note] = RANKS.find(([min]) => hits >= min) ?? RANKS[RANKS.length - 1];
  return { title, note, won: hits >= RANKS[1][0] };
}
