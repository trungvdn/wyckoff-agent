// Tín Hiệu Vĩ Mô (#103): luật, đội thuyền ngành và tin tức. Không import gì để `node --test` chạy được.
//
// Tin đẩy bốn thứ: lãi vay, đô la, dầu, đơn hàng. Mỗi thuyền ngành THU (+) hoặc TRẢ (-) vài thứ trong đó: thu thứ đang đắt lên thì
// nổi, trả thứ đang đắt lên thì chìm; nhiều tin cùng lúc thì cộng lại, có khi bù nhau. Người chơi đọc tin, cắm tối đa 3 cờ đoán
// nổi hay chìm; đúng được Hạt Mầm bằng độ mạnh, sai mất một mạng. Tin nhiễu (tin đồn, báo cũ) không đẩy gì cả.
//
// Tin là hư cấu, quan hệ thu trả giản lược để dạy cơ chế; không có mã cổ phiếu, không khuyến nghị mua bán. docs/games.md#tín-hiệu-vĩ-mô.

/** [lãi vay, đô la, dầu, đơn hàng] */
export type Push = [number, number, number, number];
export type FactorIcon = "rate" | "dollar" | "oil" | "orders";
export const FACTORS: { name: string; icon: FactorIcon; up: string; down: string }[] = [
  { name: "lãi vay", icon: "rate", up: "lãi vay đắt lên", down: "lãi vay rẻ đi" },
  { name: "đô la", icon: "dollar", up: "đô la đắt lên", down: "đô la rẻ đi" },
  { name: "dầu", icon: "oil", up: "dầu đắt lên", down: "dầu rẻ đi" },
  { name: "đơn hàng", icon: "orders", up: "đơn hàng nhiều lên", down: "đơn hàng ít đi" },
];

export type BoatId = "realestate" | "aviation" | "textile" | "oil" | "port" | "steel" | "car" | "seafood";
/** cargo: dương là thu, âm là trả, 2 là nhiều */
export type Boat = { id: BoatId; name: string; cargo: Push };
export const BOATS: Boat[] = [
  { id: "realestate", name: "Nhà đất", cargo: [-2, 0, 0, 0] },
  { id: "aviation", name: "Hàng không", cargo: [0, -1, -2, 0] },
  { id: "textile", name: "Dệt may", cargo: [0, 1, 0, 2] },
  { id: "oil", name: "Dầu khí", cargo: [0, 0, 2, 0] },
  { id: "port", name: "Cảng biển", cargo: [0, 0, -1, 2] },
  { id: "steel", name: "Thép", cargo: [-1, -1, 0, 1] },
  { id: "car", name: "Ô tô nhập", cargo: [-1, -2, 0, 0] },
  { id: "seafood", name: "Thủy sản", cargo: [0, 1, -1, 1] },
];

/** push null: tin nhiễu */
export type News = { title: string; note: string; push: Push | null };
export const SIGNALS: News[] = [
  { title: "OPEC giảm khai thác", note: "Các nước bán dầu khóa bớt van", push: [0, 0, 1, 0] },
  { title: "Mỹ xả kho dầu dự trữ", note: "Hàng triệu thùng ra chợ", push: [0, 0, -1, 0] },
  { title: "Chiến sự gần mỏ dầu", note: "Tàu chở dầu quay đầu", push: [0, 0, 1, 0] },
  { title: "Tìm ra mỏ dầu khổng lồ", note: "Khai thác ngay trong năm", push: [0, 0, -1, 0] },
  { title: "Mỹ tăng lãi suất", note: "Tiền thế giới chạy về Mỹ", push: [0, 1, 0, 0] },
  { title: "Mỹ hạ lãi suất", note: "Tiền rời Mỹ đi tìm chỗ khác", push: [0, -1, 0, 0] },
  { title: "Kiều hối về kỷ lục", note: "Người xa quê gửi tiền ăn Tết", push: [0, -1, 0, 0] },
  { title: "Dân đổ xô găm ngoại tệ", note: "Ai cũng muốn giữ, ít người bán", push: [0, 1, 0, 0] },
  { title: "Ngân hàng Nhà nước nới tiền", note: "Vay mượn dễ thở hơn", push: [-1, 0, 0, 0] },
  { title: "Lạm phát vượt trần", note: "Ngân hàng Nhà nước phải siết", push: [1, 0, 0, 0] },
  { title: "Các ngân hàng đua hút tiền gửi", note: "Két đang thiếu tiền", push: [1, 0, 0, 0] },
  { title: "Tiền gửi đầy két ngân hàng", note: "Cho vay không hết", push: [-1, 0, 0, 0] },
  { title: "Dân Mỹ mua sắm tưng bừng", note: "Kệ hàng vơi nhanh", push: [0, 0, 0, 1] },
  { title: "Mỹ dựng rào thuế quan", note: "Hàng ngoại khó vào", push: [0, 0, 0, -1] },
  { title: "Hiệp định thương mại có hiệu lực", note: "Cửa châu Âu mở rộng", push: [0, 0, 0, 1] },
  { title: "Khách Tây thắt lưng buộc bụng", note: "Kho hàng ế đầy", push: [0, 0, 0, -1] },
  { title: "Dịch bệnh, nhiều nước đóng cửa", note: "Máy bay nằm đất, xưởng tắt đèn", push: [0, 0, -1, -1] },
  { title: "Trung Quốc mở cửa trở lại", note: "Nhà máy khát nhiên liệu, khách đông", push: [0, 0, 1, 1] },
  { title: "Vốn ngoại ồ ạt rút đi", note: "Đổi sang ngoại tệ, két ngân hàng cạn", push: [1, 1, 0, 0] },
  { title: "Vốn ngoại ồ ạt đổ vào", note: "Ngoại tệ dồi dào, tiền rẻ", push: [-1, -1, 0, 0] },
];
export const NOISES: News[] = [
  { title: "Nghe đồn xăng sắp tăng gấp đôi", note: "Bài đăng ẩn danh, không nguồn", push: null },
  { title: "Đô la lập đỉnh", note: "Báo cũ hai năm trước, nay chia sẻ lại", push: null },
  { title: "Thầy bói đoán lãi suất", note: "Livestream đêm qua: sắp về 0", push: null },
  { title: "Sếp giấu tên: đơn hàng sắp ngập", note: "Tin nhắn chuyền tay trong nhóm kín", push: null },
  { title: "Dầu sắp cạn trong tuần này", note: "Trang câu lượt xem, không nguồn", push: null },
];

/** Mỗi chặng: single là tin đẩy một thứ, double hai thứ, any tùy ý, noise tin nhiễu */
type Slot = "single" | "double" | "any" | "noise";
export const STAGES: Slot[][] = [["single"], ["double"], ["single", "noise"], ["single", "any"], ["any", "any", "noise"]];
export const FLAGS = 3;
export const LIVES = 3;
export const FLEET = 6;
/** Thưởng khi về bến còn nguyên mạng */
export const WHOLE_BONUS = 10;

export type Stage = { news: News[]; boats: Boat[]; push: Push };
/** Cờ theo vị trí thuyền: 1 đoán nổi, -1 đoán chìm */
export type Flags = Record<number, 1 | -1>;

export const moveOf = (b: Boat, push: Push | null) => (push ? b.cargo.reduce((s, c, k) => s + c * push[k], 0) : 0);
const total = (news: News[]) => [0, 1, 2, 3].map((k) => news.reduce((s, n) => s + (n.push?.[k] ?? 0), 0)) as Push;
const width = (p: Push) => p.filter((v) => v !== 0).length;

/** Ba cờ tốt nhất của chặng: thuyền chạy mạnh nhất trước */
export const bestFlags = (s: Stage) =>
  s.boats.map((b, i) => ({ i, move: moveOf(b, s.push) })).filter((x) => x.move !== 0).sort((a, b) => Math.abs(b.move) - Math.abs(a.move)).slice(0, FLAGS);
export const maxGain = (s: Stage) => bestFlags(s).reduce((n, x) => n + Math.abs(x.move), 0);

/** Chấm cờ: đúng hướng được độ mạnh, sai hướng hoặc thuyền đứng yên mất một mạng */
export function scoreFlags(s: Stage, flags: Flags): { gain: number; lost: number } {
  let gain = 0, lost = 0;
  for (const [i, dir] of Object.entries(flags)) {
    const move = moveOf(s.boats[Number(i)], s.push);
    if (move * dir > 0) gain += Math.abs(move);
    else lost += 1;
  }
  return { gain, lost };
}

const listed = (b: Boat, push: Push, keep: (v: number) => boolean) =>
  b.cargo.map((c, k) => ({ c, k, v: c * push[k] })).filter((p) => p.v !== 0 && keep(p.v)).sort((x, y) => Math.abs(y.v) - Math.abs(x.v))
    .map((p) => `${p.c > 0 ? "thu" : "trả"} ${FACTORS[p.k].name}, ${push[p.k] > 0 ? FACTORS[p.k].up : FACTORS[p.k].down}`).join("; ");

/** Vì sao thuyền nổi, chìm hay đứng yên */
export function reasonOf(b: Boat, push: Push): string {
  const move = moveOf(b, push);
  if (!move) return b.cargo.some((c, k) => c * push[k] !== 0) ? "lợi và hại bù nhau nên đứng yên." : "không chở thứ nào vừa đổi giá nên đứng yên.";
  const against = listed(b, push, (v) => v * move < 0);
  return `${listed(b, push, (v) => v * move > 0)}.${against ? ` Bớt một phần vì ${against}.` : ""}`;
}

function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickNews(slots: Slot[], used: Set<string>, seen: readonly string[]): News[] | null {
  const freshFirst = (xs: News[]) => shuffle(xs).sort((a, b) => Number(seen.includes(a.title)) - Number(seen.includes(b.title)));
  const real = freshFirst(SIGNALS), noise = freshFirst(NOISES);
  const out: News[] = [];
  for (const slot of slots) {
    const n = (slot === "noise" ? noise : real).find((x) => {
      if (used.has(x.title) || out.includes(x)) return false;
      if (!x.push) return true;
      if (slot !== "any" && width(x.push) !== (slot === "single" ? 1 : 2)) return false;
      // Hai tin cùng chặng không đẩy cùng một thứ
      return out.every((o) => !o.push || o.push.every((v, k) => v === 0 || x.push![k] === 0));
    });
    if (!n) return null;
    out.push(n);
  }
  return shuffle(out);
}

/** Năm chặng; mỗi chặng có ít nhất ba thuyền chạy, đủ cả nổi lẫn chìm. Ưu tiên tin chưa gặp ở các ván trước. */
export function makeVoyage(seen: readonly string[] = []): Stage[] {
  const used = new Set<string>();
  return STAGES.map((slots) => {
    for (let tries = 0; ; tries += 1) {
      const news = pickNews(slots, used, tries < 40 ? seen : []);
      if (!news) continue;
      const boats = shuffle(BOATS).slice(0, FLEET);
      const push = total(news);
      const moves = boats.map((b) => moveOf(b, push));
      if (moves.filter((m) => m !== 0).length < FLAGS || !moves.some((m) => m > 0) || !moves.some((m) => m < 0)) continue;
      news.forEach((n) => used.add(n.title));
      return { news, boats, push };
    }
  });
}
