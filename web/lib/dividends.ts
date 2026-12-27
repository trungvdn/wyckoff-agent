// Cổ tức hay gửi tiết kiệm (docs/dividend-deposit.md): kiểu dữ liệu của `/api/stocks/{mã}/dividends-vs-deposit`
// (wyckoff/dividend_compare.py), lựa chọn trên địa chỉ trang và phần nhân tỷ lệ với số vốn đang nhập. Số vốn chỉ ở trình duyệt,
// không gửi lên máy chủ. File này không import "@/..." để `node --test` chạy được.

/** Một bước đã làm trong kỳ, theo thứ tự thời gian. `held`, `shares`: số cổ phiếu trên 1 đồng vốn; `amount`: tỷ lệ trên vốn, đã trừ
 *  thuế; giá và cổ tức mỗi cổ phiếu là đồng thật */
export type DividendMove =
  | { kind: "buy"; day: string; price: number; shares: number }
  | { kind: "cash"; day: string; pay_day: string; held: number; per_share: number; amount: number }
  | { kind: "stock"; day: string; held: number; ratio_pct: number; shares: number }
  | { kind: "rights"; day: string; held: number; ratio_pct: number; price: number; reference: number; shares: number }
  | { kind: "reinvest"; day: string; ex_day: string; amount: number; price: number; shares: number };

export interface DividendPeriod {
  from: string; to: string; dividend: number;
  /** số cổ phiếu đang giữ tăng thêm bao nhiêu % trong kỳ nhờ cổ tức bằng cổ phiếu */
  stock_pct: number;
  interest: number; /** gốc của sổ mở đầu kỳ */ principal: number; rate_pct: number; /** chưa có nguồn cho năm đó */ estimated: boolean;
  /** số cổ phiếu đầu kỳ (kỳ đầu: vừa mua xong) và cuối kỳ, trên 1 đồng vốn */
  held: [number, number];
  moves: DividendMove[];
}

/** Mọi số tiền là tỷ lệ trên vốn ban đầu: 1 = đúng số vốn */
export interface DividendCompare {
  symbol: string; years: number; reinvest: boolean; tax: boolean;
  /** null: mỗi sổ theo mức Big4 của năm mở sổ */
  fixed_rate_pct: number | null;
  from: string; to: string; fee_pct: number; tax_pct: number;
  /** price_only: chỉ số cổ phiếu mua lúc đầu và phần được chia thêm; pending: cổ tức đã có quyền nhưng chưa trả */
  stock: { total: number; price_only: number; dividends: number; pending: number; pending_day: string | null };
  bank: { total: number; interest: number };
  periods: DividendPeriod[];
  series: { days: string[]; stock: number[]; bank: number[] };
  /** Ngày chốt quyền mua cổ phiếu phát hành thêm trong kỳ: coi như bán quyền rồi mua lại cổ phiếu, không tính là cổ tức */
  rights_days: string[];
  /** max_years: số năm dài nhất có đủ giá, 0 khi chưa có giá */
  symbols: { symbol: string; name: string; max_years: number }[];
}

/** Báo thay câu lỗi kết nối chung của lib/api, câu đó viết cho người chạy máy chủ */
export const OFFLINE_TEXT = "Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
export const DIVIDEND_YEARS = [1, 3, 5, 10];
export const DEFAULT_CAPITAL = 100_000_000, MIN_CAPITAL = 1_000_000, MAX_CAPITAL = 100_000_000_000;
export const DEFAULT_RATE = 5.5, MAX_RATE = 20;

export interface DividendChoice { symbol: string; years: number; reinvest: boolean; tax: boolean; /** null: Big4 từng năm */ rate: number | null }
export const DEFAULT_CHOICE: DividendChoice = { symbol: "VNM", years: 5, reinvest: true, tax: true, rate: null };

/** Lựa chọn trong `?ma=REE&nam=10&tai-dau-tu=0&thue=0&lai-suat=5.5`; thiếu hoặc sai thì lấy mặc định */
export function choiceFrom(get: (key: string) => string): DividendChoice {
  const symbol = get("ma").trim().toUpperCase(), years = Number(get("nam"));
  return {
    symbol: /^[A-Z0-9]{3,10}$/.test(symbol) ? symbol : DEFAULT_CHOICE.symbol,
    years: DIVIDEND_YEARS.includes(years) ? years : DEFAULT_CHOICE.years,
    reinvest: get("tai-dau-tu") !== "0", tax: get("thue") !== "0", rate: parseRate(get("lai-suat")),
  };
}
export function choiceQuery(c: DividendChoice): string {
  const q = new URLSearchParams({ ma: c.symbol, nam: String(c.years) });
  if (!c.reinvest) q.set("tai-dau-tu", "0");
  if (!c.tax) q.set("thue", "0");
  if (c.rate != null) q.set("lai-suat", String(c.rate));
  return `?${q}`;
}
/** Đổi mã mà mã mới chưa đủ số năm đang xem thì về số năm dài nhất tính được */
export function pickSymbol(symbols: DividendCompare["symbols"], symbol: string, years: number): { symbol: string; years: number } {
  const longest = symbols.find((s) => s.symbol === symbol)?.max_years;
  return { symbol, years: longest ? Math.min(years, longest) : years };
}
export const choiceOf = (v: DividendCompare): DividendChoice => ({ symbol: v.symbol, years: v.years, reinvest: v.reinvest, tax: v.tax, rate: v.fixed_rate_pct });

/** "100.000.000", "100000000", "500tr", "1,5 tỷ" -> đồng; ngoài khoảng cho phép hoặc không đọc được -> null */
export function parseCapital(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/\s*(đ|đồng)$/, "");
  const words = /^(\d+(?:[.,]\d+)?)\s*(tr|triệu|trieu|tỷ|tỉ|ty|ti)$/.exec(s);
  const v = words ? Math.round(Number(words[1].replace(",", ".")) * (words[2].startsWith("tr") ? 1e6 : 1e9))
    : /^\d+$|^\d{1,3}([.,\s]\d{3})+$/.test(s) ? Number(s.replace(/\D/g, "")) : NaN;
  return v >= MIN_CAPITAL && v <= MAX_CAPITAL ? v : null;
}

/** "5,5", "5.5", "5,5%" -> 5.5, giữ tối đa ba số lẻ như trên màn hình; ngoài 0–20 hoặc không đọc được -> null */
export function parseRate(text: string): number | null {
  const s = text.trim().replace(/\s*%$/, "");
  const v = /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(",", ".")) : NaN;
  return v >= 0 && v <= MAX_RATE ? Math.round(v * 1000) / 1000 : null;
}

export interface DividendAmounts {
  total: number; bank: number; diff: number;
  /** Lãi lỗ của cổ phiếu tách làm hai phần, cộng lại đúng `pnl` */
  price: number; income: number; pnl: number;
  dividends: number; interest: number; pending: number;
}

/** Quy ra đồng nguyên; phần chênh tính từ số đã làm tròn để cộng trừ trên màn hình luôn khớp */
export function amountsOf(v: DividendCompare, capital: number): DividendAmounts {
  const vnd = (share: number) => Math.round(share * capital);
  const total = vnd(v.stock.total), bank = vnd(v.bank.total), price = vnd(v.stock.price_only) - capital, pnl = total - capital;
  return { total, bank, diff: total - bank, price, income: pnl - price, pnl, dividends: vnd(v.stock.dividends), interest: vnd(v.bank.interest), pending: vnd(v.stock.pending) };
}

/** Các dòng của bảng Dòng tiền từng năm và dòng tổng. Làm tròn theo số cộng dồn nên mỗi dòng lệch không quá 1 đồng, còn cộng các dòng
 *  luôn đúng bằng dòng tổng và khối Dòng tiền tích lũy. `shares`: số cổ phiếu đang giữ ở cuối kỳ, nên dòng tổng lấy số của kỳ cuối;
 *  `stock_pct` của dòng tổng nhân dồn qua các kỳ */
export function periodRows(v: DividendCompare, capital: number) {
  const { dividends, interest } = amountsOf(v, capital), last = v.periods.length - 1;
  const split = (total: number, share: (p: DividendPeriod) => number) => {
    let sum = 0, done = 0;
    return v.periods.map((p, i) => {
      const upTo = i === last ? total : Math.round((sum += share(p)) * capital), part = upTo - done;
      done = upTo;
      return part;
    });
  };
  const cash = split(dividends, (p) => p.dividend), paid = split(interest, (p) => p.interest);
  return {
    rows: v.periods.map((p, i) => ({ dividend: cash[i], interest: paid[i], gap: cash[i] - paid[i], shares: p.held[1] * capital })),
    total: {
      dividend: dividends, interest, gap: dividends - interest, shares: v.periods[last].held[1] * capital,
      stock_pct: (v.periods.reduce((n, p) => n * (1 + p.stock_pct / 100), 1) - 1) * 100,
    },
  };
}

/** Từng bước tính của một kỳ, đã nhân với số vốn. Tiền làm tròn tới đồng sao cho các dòng cộng lại đúng bằng số ở bảng: phần lẻ dồn vào
 *  đợt cuối, thuế là phần chênh giữa trước và sau thuế */
export function periodSteps(v: DividendCompare, index: number, capital: number) {
  const p = v.periods[index], { dividend, interest, gap } = periodRows(v, capital).rows[index];
  const paid = p.moves.filter((m) => m.kind === "cash");
  let left = dividend;
  const cash = paid.map((m, i) => {
    const net = i === paid.length - 1 ? left : Math.round(m.amount * capital), held = m.held * capital;
    left -= net;
    const gross = v.tax ? Math.round(held * m.per_share) : net;
    return { day: m.day, pay_day: m.pay_day, waiting: m.pay_day > v.to, held, per_share: m.per_share, gross, tax: gross - net, net };
  });
  const moves = p.moves.filter((m) => m.kind !== "cash").map((m) => ({
    ...m, shares: m.shares * capital, ...("held" in m && { held: m.held * capital }), ...("amount" in m && { amount: Math.round(m.amount * capital) }),
  }));
  return { from: p.from, to: p.to, dividend, interest, gap, cash, moves, start: p.held[0] * capital, end: p.held[1] * capital, principal: Math.round(p.principal * capital) };
}

/** Kết luận theo TỔNG TÀI SẢN, rồi tách chênh lệch thành các phần cộng lại đúng bằng nó: cổ tức trừ tiền lãi, giá cổ phiếu mua lúc đầu,
 *  lãi lỗ của cổ phiếu mua bằng cổ tức (chỉ khi tái đầu tư). `words`: tiền đọc thành chữ */
export function verdictOf(v: DividendCompare, a: DividendAmounts, words: (vnd: number) => string): { title: string; text: string } {
  const { symbol, years } = v, gap = a.dividends - a.interest, level = gap >= 0 ? "cao" : "thấp", size = words(Math.abs(gap));
  const won = v.periods.filter((p) => p.dividend > p.interest).length;
  const title = a.diff === 0 ? `${symbol} bằng gửi tiết kiệm` : `${symbol} ${a.diff > 0 ? "cao" : "thấp"} hơn gửi tiết kiệm ${words(Math.abs(a.diff))}`;
  const income = !a.dividends ? `${symbol} không trả cổ tức tiền mặt trong kỳ`
    : years === 1 ? `Cổ tức cả năm ${level} hơn tiền lãi ${size}`
    : won === 0 ? `Không năm nào cổ tức vượt tiền lãi, cộng cả kỳ thấp hơn ${size}`
    : won === years ? `Cổ tức vượt tiền lãi ở cả ${years} năm, cộng lại cao hơn ${size}`
    : `Cổ tức vượt tiền lãi ở ${won}/${years} năm, cộng cả kỳ ${level} hơn ${size}`;
  const added = v.reinvest ? a.income - a.dividends : 0, but = a.diff < 0 && gap >= 0 && a.price < 0;
  const parts = [
    a.price && `${but ? "giá" : "Giá"} cổ phiếu ${a.price > 0 ? "cộng thêm" : gap < 0 ? "làm mất thêm" : "làm mất"} ${words(Math.abs(a.price))}`,
    added && `${a.price ? "cổ" : "Cổ"} phiếu mua bằng cổ tức ${added > 0 ? "lãi" : "lỗ"} ${words(Math.abs(added))}`,
    a.diff < 0 && gap < 0 && a.price > 0 && "chưa đủ bù",
  ].filter(Boolean).join(", ");
  return { title, text: `${income}${parts && (but ? ", nhưng " : ". ") + parts}.` };
}
