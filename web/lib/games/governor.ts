// Thống Đốc Ngân Hàng (#103): nhãn, danh hiệu, thưởng và kỷ lục ở trình duyệt. Luật và tin tức ở governorEvents.ts. Hạt Mầm
// cộng vào ví chung ở server (lib/games/arcade.ts, trần PLAY_MAX["governor"] = 50 ở wyckoff/arcade.py).
import { fmtDec1, fmtDec2 } from "@/lib/format";
import {
  CRISES, EDGE, EVENTS, QUARTERS, RANDOM_RATE, RATE_STEP, allCalm, applyPlan, hit, isCalm, pickEvents, soak,
  type Advice, type Levels, type Mode, type NewsEvent, type Plan, type State,
} from "./governorEvents";

export const SEEDS_PER_QUARTER = 5;
export const TITLE_BONUS = 20;
export const MAX_SEEDS = QUARTERS * SEEDS_PER_QUARTER + TITLE_BONUS;

export const PEOPLE = [
  { name: "Anh thợ", metric: "Việc làm", low: "Thiếu việc", high: "Quá nóng" },
  { name: "Chị bán rau", metric: "Giá cả", low: "Ế hàng", high: "Đắt đỏ" },
  { name: "Chú tàu hàng", metric: "Giá đô la", low: "Đô rẻ quá", high: "Đô đắt quá" },
] as const;

export const MODES: { id: Mode; label: string; note: string; name: string }[] = [
  { id: "random", label: "Thường", note: "tin ngẫu nhiên", name: "Nhiệm kỳ thường" },
  { id: "2008", label: "2008", note: "lạm phát rồi suy thoái", name: "Khủng hoảng 2008" },
  { id: "2022", label: "2022", note: "đô la bão giá", name: "Khủng hoảng 2022" },
];

export type Run = { mode: Mode; name: string; rate: number; events: NewsEvent[]; outcome: string | null };
/** `start`: tình hình lúc bắt đầu quyết định; `levels`: mức sau khi chốt */
export type QuarterLog = { start: State; levels: Levels; plan: Plan; advice: Advice };

export function makeRun(mode: Mode): Run {
  const name = MODES.find((m) => m.id === mode)!.name;
  if (mode === "random") return { mode, name, rate: RANDOM_RATE, events: pickEvents(readSeen()), outcome: null };
  const c = CRISES[mode];
  return { mode, name, rate: c.rate, events: c.events, outcome: c.outcome };
}

export function moodOf(i: number, x: number): { text: string; tone: string } {
  if (isCalm(x)) return { text: "Yên ổn", tone: "text-verdict-cheap" };
  const side = x < 0 ? PEOPLE[i].low : PEOPLE[i].high;
  return Math.abs(x) === EDGE ? { text: "Giận lắm rồi", tone: "text-verdict-rich" } : { text: side, tone: "text-medal-gold" };
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Dòng tiêu đề sau khi chốt quý */
export function verdictOf(l: Levels, angry: number): string {
  if (angry >= 0) return `${PEOPLE[angry].name} nổi giận!`;
  const sad = PEOPLE.filter((_, i) => !isCalm(l[i])).map((p, i) => (i ? lowerFirst(p.name) : p.name));
  if (!sad.length) return "Cả ba cùng yên!";
  return `${sad.length > 1 ? `${sad.slice(0, -1).join(", ")} và ${sad[sad.length - 1]}` : sad[0]} đang khổ`;
}

/** Một câu bài học theo chỗ lệch nhiều nhất */
export function lessonOf(l: Levels, plan: Plan): string {
  if (allCalm(l)) return plan.notch ? "Phần lãi suất vừa gạt sẽ ngấm vào quý sau." : "Giữ nguyên cũng là một quyết định.";
  if (!isCalm(l[0]) && !isCalm(l[1]) && l[0] * l[1] < 0) return "Giá cả và việc làm lệch ngược nhau thì lãi suất chỉ cứu được một người. Trấn an người còn lại.";
  const worst = [0, 1, 2].reduce((a, b) => (Math.abs(l[b]) > Math.abs(l[a]) ? b : a));
  if (worst === 2) return l[2] > 0 ? "Đô la nghe lời ngay: bán dự trữ hoặc tăng lãi suất là hạ trong quý." : "Đô la rẻ quá thì mua vào dự trữ, kho dày thêm cho lần sau.";
  return l[worst] > 0 ? "Nóng rồi mới tăng lãi suất thì phải một quý sau mới nguội." : "Nguội rồi mới hạ lãi suất thì phải một quý sau mới ấm lại.";
}

export type ReasonKind = "rate" | "dollar" | "calm";

/**
 * Lý do từng việc trong lựa chọn của hệ thống: bỏ riêng việc đó đi rồi xem ai lệch hơn, trong quý này hoặc sau tin quý sau.
 * `next` là tin quý sau, quý cuối thì không có.
 */
export function reasonsOf(s: State, p: Plan, next: Levels | undefined): { kind: ReasonKind; what: string; why: string }[] {
  const now = (q: Plan) => applyPlan(s, q).levels;
  const later = (q: Plan) => (next ? hit(soak(applyPlan(s, q)), next).levels : null);
  const a = now(p), a2 = later(p);
  const better = (x: Levels | null, y: Levels | null, i: number) => !!x && !!y && Math.abs(x[i]) < Math.abs(y[i]);
  const out: { kind: ReasonKind; what: string; why: string }[] = [];

  if (p.notch) {
    const none = { ...p, notch: 0 };
    const up = p.notch > 0;
    const saved = [0, 1].filter((i) => better(a2, later(none), i)).map((i) => PEOPLE[i].metric.toLowerCase());
    const parts = [
      better(a, now(none), 2) && (up ? "giá đô la hạ ngay" : "giá đô la nhích lên ngay"),
      saved.length > 0 && `quý sau ${saved.join(" và ")} đỡ ${up ? "nóng" : "nguội"}`,
    ].filter(Boolean);
    out.push({ kind: "rate", what: `${up ? "Tăng" : "Hạ"} lãi suất`, why: `${parts.join(", ") || "lo trước cho các quý sau nữa"}.` });
  } else {
    const why = !a2 ? "quý cuối rồi, gạt thêm không kịp ngấm vào việc làm và giá cả."
      : isCalm(a2[0]) && isCalm(a2[1]) ? "quý sau việc làm và giá cả vẫn trong vùng yên."
        : a2[0] * a2[1] < 0 ? "việc làm và giá cả sắp lệch ngược nhau, gạt bên nào cũng có người khổ."
          : "gạt thêm lúc này không giữ thêm được quý yên nào.";
    out.push({ kind: "rate", what: "Giữ lãi suất", why });
  }

  if (p.dollar) {
    const none = { ...p, dollar: 0 };
    const helps = better(a, now(none), 2);
    const why = p.dollar < 0
      ? helps ? "giá đô la hạ ngay trong quý." : better(a2, later(none), 2) ? "hạ giá đô la sẵn trước tin quý sau." : "ghìm giá đô la cho các quý sau."
      : helps ? (p.notch > 0 ? "bù phần lãi suất kéo giá đô la xuống, kho lại dày thêm." : "giá đô la đang rẻ, kéo lên lại và kho dày thêm.") : "kho dày thêm, có cái để bán về sau.";
    out.push({ kind: "dollar", what: p.dollar < 0 ? "Bán đô la" : "Mua đô la", why });
  }

  if (p.calm >= 0) {
    const why = p.calm === 2 ? "kéo giá đô la thêm một nấc về giữa ngay trong quý."
      : isCalm(s.levels[p.calm]) ? "đưa về giữa sẵn, trước khi tin sau đẩy tiếp." : "đang khổ ngay bây giờ, mà lãi suất thì quý sau mới ngấm.";
    out.push({ kind: "calm", what: `Trấn an ${PEOPLE[p.calm].name.toLowerCase()}`, why });
  }
  return out;
}

export const calmQuarters = (log: QuarterLog[]) => log.filter((q) => allCalm(q.levels)).length;
export const isChampion = (log: QuarterLog[]) => calmQuarters(log) === QUARTERS;
export const seedsOf = (log: QuarterLog[]) => calmQuarters(log) * SEEDS_PER_QUARTER + (isChampion(log) ? TITLE_BONUS : 0);

export function rankOf(log: QuarterLog[], angry: number): string {
  if (angry >= 0) return "Rời ghế sớm";
  const n = calmQuarters(log);
  return n === QUARTERS ? "Thống Đốc Bản Lĩnh" : n >= 4 ? "Phó Thống Đốc Vững Tay" : "Thống Đốc Tập Sự";
}

export const fmtRateValue = (r: number) => `${fmtDec2(r)}%`;
export const fmtNotch = (n: number) => (n === 0 ? "Giữ" : `${n > 0 ? "+" : "-"}${fmtDec1(Math.abs(n) * RATE_STEP)}`);

// ---------- Lưu ở trình duyệt (khóa mới: điểm và tin của luật cũ không dùng lại) ----------

const SEEN_KEY = "mamola.governor.seen2";
const BEST_KEY = "mamola.governor.best2";

export function readSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markSeen(ids: string[]) {
  try {
    const seen = [...new Set([...readSeen(), ...ids])];
    // Gặp đủ mọi tin thì bắt đầu vòng mới, giữ lại bộ vừa chơi
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen.length >= EVENTS.length ? ids : seen));
  } catch {
    /* trình duyệt chặn localStorage: bỏ qua */
  }
}

export function readBest(): number {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

export function saveBest(v: number): number {
  const best = Math.max(readBest(), v);
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* bỏ qua */
  }
  return best;
}
