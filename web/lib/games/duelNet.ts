// Luật lưới đỡ của Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): bản chép của `wyckoff/duel_net.py` để chạy nến ở
// trình duyệt. Kết quả tính thưởng do server chấm lại. File không import gì để chạy thẳng bằng `node --test`
// (lib/duelNet.test.mjs đối chiếu từng đồng với bộ số do Python sinh).

export type NetBar = { o: number; h: number; l: number; c: number; v: number };
/** O đứng ngoài · N vào lưới gần · F vào lưới xa · H giữ lưới · U kéo lưới lên · X bán hết */
export type Pick = "O" | "N" | "F" | "H" | "U" | "X";
/** Ba đai: không bắt dao rơi · ngã thì nghỉ một hiệp · không bán non */
export type Belt = "knife" | "reentry" | "early";
export const BELT_IDS: Belt[] = ["knife", "reentry", "early"];
export type NetRules = {
  version: number; capitalVnd: number; feePct: number; sellTaxPct: number; lot: number;
  leadBars: number; rounds: number; roundBars: number;
  nearAtr: number; farAtr: number; pullAtr: number; riskPct: number; thickAtr: number;
  seeds: { win: number; draw: number; belt: number };
};
export const NET_RULES = 2;

export type Feats = { close: number; atr: number; pos: number; vol: number; slope: number; mom: number };
export type Fall = { i: number; price: number; won: boolean };
export type RoundLog = { pick: Pick; in: boolean; net: number; fault: Belt | null; fall: Fall | null };
export type NetBook = {
  cash: number; qty: number; net: number; entry: number; fell: boolean;
  /** Hiệp mở vị thế đang giữ (hoặc vừa ngã), và vào bằng lưới gần hay không */
  since: number; near: boolean;
  log: RoundLog[];
};

const vnd = (k: number) => Math.round(k * 1000);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** `pct`% của số đồng, nửa đồng làm tròn lên (như `pct_of` ở server) */
const pctOf = (x: number, pct: number) => Math.round((x * Math.round(pct * 100)) / 10000);

/** Nến cuối trước hiệp `r` (0..9): giá khớp của lựa chọn đầu hiệp */
export const roundStart = (rules: NetRules, r: number) => rules.leadBars - 1 + r * rules.roundBars;

/** Số đo ở nến `i`, chỉ đọc các nến 0..i. */
export function feats(bars: NetBar[], i: number): Feats {
  const seen = bars.slice(Math.max(0, i - 25), i + 1);
  const n = seen.length;
  const c = seen.map((b) => vnd(b.c)), h = seen.map((b) => vnd(b.h)), l = seen.map((b) => vnd(b.l)), v = seen.map((b) => b.v);
  const ranges: number[] = [];
  for (let k = n - 14; k < n; k += 1) ranges.push(Math.max(h[k], c[k - 1]) - Math.min(l[k], c[k - 1]));
  const atr = mean(ranges) || 1;
  const top = Math.max(...h.slice(-20)), low = Math.min(...l.slice(-20)), close = c[n - 1], vol20 = mean(v.slice(-20));
  return {
    close, atr, pos: top > low ? (close - low) / (top - low) : 0.5, vol: vol20 > 0 ? mean(v.slice(-6)) / vol20 : 1,
    slope: (mean(c.slice(-20)) - mean(c.slice(-26, -6))) / atr, mom: (close - c[n - 7]) / atr,
  };
}

export const newNetBook = (rules: NetRules): NetBook =>
  ({ cash: rules.capitalVnd, qty: 0, net: 0, entry: 0, fell: false, since: 0, near: false, log: [] });

const gain = (k: NetBook, f: Feats) => (k.qty ? (f.close - k.entry) / f.atr : 0);

/** Mức lưới nếu chọn ngay lúc này; `pull` là null khi kéo lên cũng không cao hơn lưới đang có. */
export function netLevels(k: NetBook, f: Feats, rules: NetRules) {
  const at = (d: number) => Math.max(1, Math.floor(f.close - d * f.atr + 0.5));
  const pull = at(rules.pullAtr);
  return { near: at(rules.nearAtr), far: at(rules.farAtr), pull: k.qty > 0 && pull > k.net ? pull : null };
}

function faultOf(k: NetBook, pick: Pick, f: Feats, rules: NetRules): Belt | null {
  if (!k.qty && (pick === "N" || pick === "F")) return k.fell ? "reentry" : f.pos < 0.5 && f.slope < 0 ? "knife" : null;
  const g = gain(k, f);
  return pick === "X" && g > 0 && g <= rules.thickAtr ? "early" : null;
}

function sell(k: NetBook, price: number, rules: NetRules) {
  const value = price * k.qty;
  k.cash += value - pctOf(value, rules.feePct) - pctOf(value, rules.sellTaxPct);
  k.qty = 0;
}

function act(k: NetBook, pick: Pick, f: Feats, rules: NetRules, r: number) {
  if (!(k.qty ? "HUX" : "ONF").includes(pick)) throw new Error("Lựa chọn không hợp với lúc đang giữ hoặc đang đứng ngoài.");
  const fault = faultOf(k, pick, f, rules);
  k.fell = false;
  if (pick === "N" || pick === "F") {
    const levels = netLevels(k, f, rules);
    const net = pick === "N" ? levels.near : levels.far, lotValue = f.close * rules.lot;
    const byRisk = f.close > net ? Math.floor((k.cash * rules.riskPct) / 100 / ((f.close - net) * rules.lot)) : 0;
    let lots = Math.min(Math.max(1, byRisk), Math.floor(k.cash / lotValue));
    while (lots > 0 && lots * lotValue + pctOf(lots * lotValue, rules.feePct) > k.cash) lots -= 1;
    if (lots <= 0) throw new Error("Không đủ tiền cho một lô 100 cổ phiếu.");
    const value = lots * lotValue;
    k.cash -= value + pctOf(value, rules.feePct);
    Object.assign(k, { qty: lots * rules.lot, net, entry: f.close, since: r, near: pick === "N" });
  } else if (pick === "U") k.net = Math.max(k.net, Math.floor(f.close - rules.pullAtr * f.atr + 0.5));
  else if (pick === "X") sell(k, f.close, rules);
  k.log.push({ pick, in: k.qty > 0, net: k.net, fault, fall: null });
}

/** Sổ của một bên ở nến `upto` sau khi chơi `picks` (có thể mới vài hiệp). Đủ 80 nến và `settle` thì tất toán. */
export function runNet(bars: NetBar[], rules: NetRules, picks: string, upto = bars.length - 1, settle = false): NetBook {
  const k = newNetBook(rules);
  for (let r = 0; r < picks.length; r += 1) {
    const i = roundStart(rules, r);
    if (i > upto) break;
    act(k, picks[r] as Pick, feats(bars, i), rules, r);
    for (let j = i + 1; j <= Math.min(i + rules.roundBars, upto); j += 1) {
      if (!k.qty || vnd(bars[j].l) > k.net) continue;
      const price = Math.min(vnd(bars[j].o), k.net);
      k.log[r].fall = { i: j, price, won: price > k.entry };
      sell(k, price, rules);
      k.fell = true;
    }
  }
  if (settle && k.qty) sell(k, vnd(bars[bars.length - 1].c), rules);
  return k;
}

/** % lợi nhuận theo giá đóng cửa nến `i` (chưa trừ phí, thuế của phần đang giữ) */
export const netRoi = (k: NetBook, bars: NetBar[], i: number, rules: NetRules) => ((k.cash + k.qty * vnd(bars[i].c)) / rules.capitalVnd - 1) * 100;

export const enteredNet = (picks: string) => /[NF]/.test(picks);
/** Đai giữ được: phải vào sân ít nhất một lần, không phạm lỗi của đai đó lần nào */
export const beltsOf = (k: NetBook): Belt[] =>
  k.log.some((x) => x.pick === "N" || x.pick === "F") ? BELT_IDS.filter((b) => !k.log.some((x) => x.fault === b)) : [];

/** Như `net_outcome` ở server: cả trận không vào sân thì không thắng; bot đứng ngoài thì vẫn tính 0%. */
export function netOutcome(me: number, foe: number, meIn: boolean, foeIn = true): "win" | "draw" | "lose" {
  if (!meIn || !foeIn) return meIn === foeIn ? "draw" : meIn ? "win" : "lose";
  if (Math.abs(me - foe) < 0.1) return "draw";
  return me > foe ? "win" : "lose";
}

export const netSeeds = (rules: NetRules, outcome: "win" | "draw" | "lose" | "pending", belts: Belt[]) =>
  (outcome === "win" ? rules.seeds.win : outcome === "draw" ? rules.seeds.draw : 0) + belts.length * rules.seeds.belt;
