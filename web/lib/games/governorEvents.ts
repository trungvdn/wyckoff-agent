// Thống Đốc Ngân Hàng (#103): luật, tin tức và hai kịch bản lịch sử (2008, 2022). Không import gì để `node --test` chạy được.
//
// Ba người dân, mỗi người một mức từ -4 tới 4: anh thợ (việc làm), chị bán rau (giá cả), chú tàu hàng (giá đô la). Yên ổn khi
// mức nằm trong -1..1, chạm ±4 lúc chốt quý thì mất ghế. Độ trễ là cốt lõi: tăng lãi suất hạ giá đô la NGAY, còn việc làm và
// giá cả tới QUÝ SAU mới nguội. Đầu mỗi quý, người đang lệch từ 2 trở lên tự hồi 1 mức. docs/games.md#thống-đốc-ngân-hàng.
//
// Tin ở chế độ thường là hư cấu. Số lịch sử thật chỉ nằm trong `fact`, `outcome`; mốc lãi suất 2022–2023 khớp
// SBV_POLICY_DECISIONS, GDP quý I/2023 khớp GDP_HISTORY ở wyckoff/macro_sources.py. Không nêu mã, không khuyến nghị mua bán.

/** [việc làm, giá cả, giá đô la] */
export type Levels = [number, number, number];
export type NewsIcon = "dollar" | "house" | "box" | "storm" | "oil" | "harvest" | "crane" | "travel" | "shop" | "gold" | "bank";
export type NewsEvent = {
  id: string;
  title: string;
  note: string;
  icon: NewsIcon;
  shock: Levels;
  /** Kịch bản lịch sử: quý và việc Ngân hàng Nhà nước đã làm thật */
  when?: string;
  fact?: string;
};

export const QUARTERS = 6;
export const EDGE = 4;
export const MAX_RESERVE = 5;
export const START_RESERVE = 2;
export const START_CALM = 2;
export const RATE_STEP = 0.5;
export const MIN_RATE = 0.5;
export const NOTCHES = [-2, -1, 0, 1, 2] as const;

export type State = { levels: Levels; reserve: number; calm: number; rate: number; /** Nấc lãi suất quý trước, chưa ngấm */ pending: number };
/** dollar: -1 bán, 1 mua · calm: người được trấn an, -1 là không ai */
export type Plan = { notch: number; dollar: number; calm: number };
export const NO_PLAN: Plan = { notch: 0, dollar: 0, calm: -1 };

const clamp = (x: number) => Math.max(-EDGE, Math.min(EDGE, x));
const map3 = (l: Levels, fn: (x: number, i: number) => number): Levels => [fn(l[0], 0), fn(l[1], 1), fn(l[2], 2)];

export const isCalm = (x: number) => Math.abs(x) <= 1;
export const allCalm = (l: Levels) => l.every(isCalm);
/** Người nổi giận (chạm ±4), -1 là không ai */
export const angryOne = (l: Levels) => l.findIndex((x) => Math.abs(x) === EDGE);

export const startState = (rate: number): State => ({ levels: [0, 0, 0], reserve: START_RESERVE, calm: START_CALM, rate, pending: 0 });

/** Đầu quý, trước khi có tin: người lệch nhiều tự hồi một mức, lãi suất quý trước ngấm vào việc làm và giá cả */
export function soak(s: State): State {
  return { ...s, pending: 0, levels: map3(s.levels, (x, i) => clamp((Math.abs(x) >= 2 ? x - Math.sign(x) : x) - (i < 2 ? s.pending : 0))) };
}
export const hit = (s: State, shock: Levels): State => ({ ...s, levels: map3(s.levels, (x, i) => clamp(x + shock[i])) });

export function canPlan(s: State, p: Plan): boolean {
  if (p.dollar < 0 && s.reserve < 1) return false;
  if (p.dollar > 0 && s.reserve >= MAX_RESERVE) return false;
  if (p.notch && s.rate + p.notch * RATE_STEP < MIN_RATE) return false;
  return p.calm < 0 || (s.calm > 0 && dollarMove(s.levels, p)[p.calm] !== 0);
}
const dollarMove = (l: Levels, p: Plan): Levels => [l[0], l[1], clamp(l[2] - p.notch + p.dollar)];

/** Áp quyết định: đô la đổi ngay, trấn an kéo một người một mức về giữa, lãi suất chờ ngấm quý sau */
export function applyPlan(s: State, p: Plan): State {
  const levels = map3(dollarMove(s.levels, p), (x, i) => (i === p.calm ? x - Math.sign(x) : x));
  return { levels, reserve: s.reserve + p.dollar, calm: s.calm - (p.calm >= 0 ? 1 : 0), rate: s.rate + p.notch * RATE_STEP, pending: p.notch };
}

/** Số trạng thái cuối giữ cả ba yên đủ các quý; 0 là không giải được */
export function countWins(shocks: Levels[], rate = RANDOM_RATE): number {
  let front = [startState(rate)];
  for (const shock of shocks) {
    const next = new Map<string, State>();
    for (const before of front) {
      const s = hit(soak(before), shock);
      for (const notch of NOTCHES) for (const dollar of [-1, 0, 1]) for (const calm of [-1, 0, 1, 2]) {
        const p = { notch, dollar, calm };
        if (!canPlan(s, p)) continue;
        const after = applyPlan(s, p);
        if (allCalm(after.levels)) next.set(`${after.levels}|${after.reserve}|${after.calm}|${after.pending}|${after.rate}`, after);
      }
    }
    front = [...next.values()];
  }
  return front.length;
}

export const RANDOM_RATE = 4.5;
export const EVENTS: NewsEvent[] = [
  { id: "fed-hike", title: "Mỹ tăng lãi suất", note: "Tiền ngoại rút về Mỹ", icon: "dollar", shock: [0, 0, 2] },
  { id: "credit", title: "Sốt đất, vay dễ", note: "Nhà nhà vay tiền mua đất", icon: "house", shock: [2, 1, 0] },
  { id: "export", title: "Đơn hàng xuất khẩu tụt", note: "Nhà máy cắt ca", icon: "box", shock: [-2, 0, 1] },
  { id: "storm", title: "Bão lớn đổ bộ", note: "Đường đứt, hàng khan", icon: "storm", shock: [-1, 2, 0] },
  { id: "fed-cut", title: "Mỹ hạ lãi suất", note: "Đô la mất giá khắp nơi", icon: "dollar", shock: [0, 0, -2] },
  { id: "oil", title: "Giá dầu tăng vọt", note: "Xăng kéo mọi thứ lên theo", icon: "oil", shock: [-1, 2, 1] },
  { id: "harvest", title: "Mùa vụ bội thu", note: "Rau củ đầy chợ", icon: "harvest", shock: [0, -2, 0] },
  { id: "fdi", title: "Nhà máy ngoại đổ vào", note: "Đô la chảy về", icon: "crane", shock: [1, 0, -2] },
  { id: "tourism", title: "Khách du lịch kín phòng", note: "Hàng quán đông nghịt", icon: "travel", shock: [1, 1, -1] },
  { id: "weak-demand", title: "Dân thắt chặt chi tiêu", note: "Chợ vắng, tiệm ế", icon: "shop", shock: [-1, -2, 0] },
  { id: "stimulus", title: "Đẩy mạnh xây cầu đường", note: "Công trường khắp nơi", icon: "crane", shock: [2, 1, 1] },
  { id: "gold-rush", title: "Dân đổ đi mua vàng", note: "Ai cũng sợ tiền mất giá", icon: "gold", shock: [0, 1, 2] },
];

export type CrisisId = "2008" | "2022";
export type Mode = "random" | CrisisId;
export type Crisis = { id: CrisisId; rate: number; events: NewsEvent[]; outcome: string };

export const CRISES: Record<CrisisId, Crisis> = {
  "2008": {
    id: "2008", rate: 8.25,
    outcome: "VN-Index từ khoảng 930 điểm cuối 2007 xuống đáy khoảng 235 điểm tháng 2/2009, rồi hồi phục khi tiền rẻ quay lại.",
    events: [
      { id: "08-1", when: "Q4/2007", title: "Tiền ngoại ồ ạt vào", note: "Vừa gia nhập WTO", icon: "travel", shock: [1, 1, -1], fact: "Ngân hàng Nhà nước bắt đầu siết tín dụng." },
      { id: "08-2", when: "Q1/2008", title: "Gạo, xăng cùng tăng giá", note: "Dân lo tích trữ", icon: "oil", shock: [0, 2, 1], fact: "Các ngân hàng phải mua 20.300 tỷ đồng tín phiếu bắt buộc." },
      { id: "08-3", when: "Q2/2008", title: "Lạm phát vượt 20%", note: "Dân bỏ tiền đồng mua vàng", icon: "gold", shock: [-1, 1, 2], fact: "Lãi suất cơ bản được nâng lên 14%." },
      { id: "08-4", when: "Q3/2008", title: "Giá dầu quay đầu giảm", note: "Chợ dịu dần", icon: "oil", shock: [0, -1, 0], fact: "Lãi suất cơ bản giữ nguyên 14%." },
      { id: "08-5", when: "Q4/2008", title: "Lehman Brothers sụp đổ", note: "Xuất khẩu lao dốc", icon: "bank", shock: [-2, -1, 0], fact: "Lãi suất cơ bản hạ từ 14% xuống 8,5%." },
      { id: "08-6", when: "Q1/2009", title: "Cả thế giới suy thoái", note: "Nhà máy thiếu đơn", icon: "box", shock: [-1, -2, 1], fact: "Lãi suất cơ bản hạ tiếp xuống 7%." },
    ],
  },
  "2022": {
    id: "2022", rate: 4,
    outcome: "VN-Index từ khoảng 1.500 điểm đầu 2022 xuống dưới 900 điểm tháng 11/2022, rồi hồi phục dần khi lãi suất hạ từ tháng 3/2023.",
    events: [
      { id: "22-1", when: "Q1/2022", title: "Mở cửa sau Covid", note: "Hàng quán đông lại", icon: "travel", shock: [1, 1, 0], fact: "Lãi suất tái cấp vốn giữ ở 4%." },
      { id: "22-2", when: "Q2/2022", title: "Mỹ tăng lãi suất mạnh", note: "Đô la lên giá", icon: "dollar", shock: [0, 1, 1], fact: "Ngân hàng Nhà nước bán đô la dự trữ, chưa tăng lãi suất." },
      { id: "22-3", when: "Q3/2022", title: "Đô la cao nhất 20 năm", note: "Dự trữ vơi nhanh", icon: "dollar", shock: [1, 0, 2], fact: "Lãi suất tái cấp vốn tăng từ 4% lên 5%." },
      { id: "22-4", when: "Q4/2022", title: "Dân xếp hàng rút tiền", note: "Một ngân hàng gặp chuyện", icon: "bank", shock: [0, 1, 2], fact: "Lãi suất tái cấp vốn tăng tiếp lên 6%." },
      { id: "22-5", when: "Q1/2023", title: "Đơn hàng biến mất", note: "GDP quý I chỉ tăng 3,41%", icon: "box", shock: [-2, -1, -1], fact: "Lãi suất tái cấp vốn bắt đầu hạ, còn 5,5%." },
      { id: "22-6", when: "Q2/2023", title: "Doanh nghiệp ngại vay", note: "Tiền nằm im trong ngân hàng", icon: "shop", shock: [-1, -1, -1], fact: "Lãi suất tái cấp vốn hạ còn 4,5%." },
    ],
  },
};

/** Ván phát ra phải còn từ 3 đường giữ yên đủ sáu quý */
export const MIN_WINS = 3;

function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Sáu tin: 30 lần đầu lấy tin chưa gặp trước, sau đó trộn tự do; hết lượt thử thì dùng bộ dự phòng đã kiểm */
export function pickEvents(seen: readonly string[] = []): NewsEvent[] {
  for (let i = 0; i < 200; i += 1) {
    const pool = shuffle(EVENTS);
    const six = i < 30 ? shuffle([...pool.filter((e) => !seen.includes(e.id)), ...pool.filter((e) => seen.includes(e.id))].slice(0, QUARTERS)) : pool.slice(0, QUARTERS);
    if (countWins(six.map((e) => e.shock)) >= MIN_WINS) return six;
  }
  return FALLBACK.map((id) => EVENTS.find((e) => e.id === id)!);
}
export const FALLBACK = ["fed-cut", "weak-demand", "stimulus", "export", "gold-rush", "credit"];

// ---------- Lựa chọn tối ưu của hệ thống ----------

/** Mọi quyết định có thể có trong một quý */
const PLANS: Plan[] = NOTCHES.flatMap((notch) => [0, -1, 1].flatMap((dollar) => [-1, 0, 1, 2].map((calm) => ({ notch, dollar, calm }))));

/**
 * Điểm một quý: 100 cho quý cả ba cùng yên, trừ nhẹ theo chỗ lệch và số việc phải làm. Tổng phần trừ của sáu quý luôn dưới 100
 * nên số quý yên quyết định trước, phần trừ chỉ phân xử khi bằng nhau: ít lệch, ít tay chân, giữ lại lượt trấn an.
 */
const quarterScore = (l: Levels, p: Plan) =>
  (allCalm(l) ? 100 : 0) - l.reduce((n, x) => n + Math.max(0, Math.abs(x) - 1), 0) - (Math.abs(p.notch) + Math.abs(p.dollar) + (p.calm >= 0 ? 2 : 0)) * 0.5;

export type Advice = {
  plan: Plan;
  /** Số quý yên còn giữ được tính từ quý này: đi theo hệ thống, và đi nước của bạn rồi mới chơi tối ưu */
  best: number;
  yours: number;
};

/**
 * Duyệt hết mọi quyết định của các quý còn lại. `shocks[0]` là tin quý này, đã cộng vào `s`; hệ thống biết trước các tin sau,
 * người chơi chỉ biết hướng của tin đồn.
 */
export function advise(s: State, shocks: Levels[], mine: Plan): Advice {
  const memo = new Map<number, number>();
  const valueOf = (at: State, p: Plan, i: number): number => {
    const after = applyPlan(at, p);
    const now = quarterScore(after.levels, p);
    return angryOne(after.levels) >= 0 || i + 1 >= shocks.length ? now : now + bestFrom(after, i + 1);
  };
  const bestFrom = (before: State, i: number): number => {
    const at = hit(soak(before), shocks[i]);
    const [a, b, c] = at.levels;
    const key = ((((((a + 4) * 9 + b + 4) * 9 + c + 4) * 6 + at.reserve) * 3 + at.calm) * 64 + Math.round(at.rate / RATE_STEP)) * 8 + i;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let top = -Infinity;
    for (const p of PLANS) if (canPlan(at, p)) top = Math.max(top, valueOf(at, p, i));
    memo.set(key, top);
    return top;
  };
  let plan = NO_PLAN, top = -Infinity;
  for (const p of PLANS) {
    if (!canPlan(s, p)) continue;
    const v = valueOf(s, p, 0);
    if (v > top) [plan, top] = [p, v];
  }
  const quarters = (v: number) => Math.max(0, Math.ceil(v / 100));
  return { plan, best: quarters(top), yours: quarters(valueOf(s, mine, 0)) };
}
