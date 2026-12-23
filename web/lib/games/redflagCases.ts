// Thám Tử Báo Cáo Tài Chính (#103): luật "ghim bằng chứng" và 20 hồ sơ doanh nghiệp HƯ CẤU, không ứng với doanh nghiệp niêm
// yết nào. File này không import để `node --test` chạy được (web/lib/redflag.test.mjs).
//
// Mọi hồ sơ có cùng 10 dòng nên tên dòng không lộ đáp án. Chỉ các dòng gốc được gõ tay; lợi nhuận gộp, lợi nhuận sau thuế,
// dòng tiền kinh doanh, tiền cuối quý TÍNH từ dòng gốc nên sổ sách luôn khớp, và kết luận do `truthOf` suy từ số liệu.

export const ROW_KEYS = ["rev", "gp", "oi", "ni", "cfo", "ar", "inv", "fa", "sd", "ld"] as const;
export type RowKey = (typeof ROW_KEYS)[number];
export type CaseKind = "fake-profit" | "inventory" | "short-funding" | "one-off" | "clean";
export const KINDS: readonly CaseKind[] = ["fake-profit", "inventory", "short-funding", "one-off", "clean"];
export type Quad = [number, number, number, number];
/** Số dư: mốc đầu là quý liền trước, chỉ dùng để tính dòng tiền, không hiện trên bảng. */
type Balance = [number, number, number, number, number];
export type Pair = readonly [RowKey, RowKey];

type RawCase = {
  id: string; name: string; field: string;
  /** Độ khó 1–3, lượt chơi xếp từ dễ tới khó */
  level: 1 | 2 | 3;
  rev: Quad;
  /** Biên lợi nhuận gộp, % */
  gm: Quad;
  /** Chi phí bán hàng và quản lý mỗi quý */
  opex: number;
  /** Lãi bán tài sản trước thuế */
  oi: Quad;
  ar: Balance; inv: Balance; fa: Balance; sd: Balance; ld: Balance;
  /** Phải trả người bán */
  ap: Balance;
  /** Tiền đầu kỳ */
  cash0: number;
  /** Hồ sơ sạch: các cặp dòng khác cũng chứng minh được là khỏe; cặp đầu là cặp nên ghim */
  proofs?: Pair[];
  /** Chỗ dễ nhầm, hiện sau khi kết luận */
  trap: string;
};

export type RedFlagCase = {
  id: string; no: number; name: string; field: string; level: 1 | 2 | 3; kind: CaseKind; trap: string;
  data: Record<RowKey, Quad>;
  /** Tiền cuối mỗi quý, chỉ để kiểm sổ sách (luôn dương) */
  cash: Quad;
  /** Các cặp dòng được tính là bằng chứng đúng; cặp đầu là cặp nên ghim */
  proofs: readonly Pair[];
};

const TAX_KEEP = 0.8;          // phần lợi nhuận còn lại sau thuế 20%
const INTEREST = 0.02;         // lãi vay mỗi quý
const DEPRECIATION = 0.012;    // khấu hao mỗi quý trên tài sản dài hạn

const RAW: RawCase[] = [
  { id: "phuong-nam", name: "Thép Phương Nam", field: "Thép xây dựng", level: 1, rev: [4200, 4150, 4250, 4180], gm: [11, 10.8, 10.6, 10.3], opex: 180, oi: [4, 0, 6, 3], ar: [1790, 1800, 1820, 1850, 1830], inv: [3300, 3600, 4500, 5500, 6600], fa: [5200, 5190, 5180, 5170, 5160], sd: [2900, 3100, 3900, 4800, 5800], ld: [900, 880, 860, 840, 820], ap: [1500, 1520, 1540, 1530, 1550], cash0: 700,
    trap: "Vay ngắn hạn cũng tăng, nhưng tài sản dài hạn đứng yên: tiền vay đi vào kho, không đi xây nhà máy." },
  { id: "sao-bang", name: "Phần mềm Sao Băng", field: "Phần mềm doanh nghiệp", level: 1, rev: [310, 340, 390, 450], gm: [46, 46, 47, 47], opex: 98, oi: [0, 1, 0, 1], ar: [230, 270, 350, 455, 590], inv: [15, 15, 16, 15, 17], fa: [120, 122, 124, 126, 128], sd: [70, 85, 125, 185, 255], ld: [0, 0, 0, 0, 0], ap: [40, 42, 44, 46, 48], cash0: 60,
    trap: "Doanh thu và lợi nhuận đều đẹp. Đẹp trên giấy, vì tiền vẫn nằm ở khách." },
  { id: "gio-bac", name: "Năng lượng Gió Bấc", field: "Điện gió", level: 2, rev: [380, 400, 410, 420], gm: [52, 52, 53, 53], opex: 36, oi: [0, 0, 2, 0], ar: [190, 195, 204, 208, 214], inv: [40, 41, 40, 42, 41], fa: [4700, 5200, 6050, 6900, 7800], sd: [900, 1350, 2150, 2950, 3800], ld: [2100, 2080, 2060, 2040, 2020], ap: [120, 125, 130, 128, 132], cash0: 260,
    trap: "Lợi nhuận và dòng tiền đều dương nên rất dễ cho qua. Rủi ro nằm ở kỳ hạn của khoản vay." },
  { id: "la-xanh", name: "Dược phẩm Lá Xanh", field: "Dược phẩm", level: 2, rev: [900, 985, 1090, 1210], gm: [40, 40.4, 40.9, 41.5], opex: 178, oi: [2, 0, 1, 2], ar: [295, 310, 338, 372, 412], inv: [390, 400, 418, 440, 468], fa: [800, 900, 1080, 1260, 1430], sd: [110, 105, 100, 95, 90], ld: [200, 280, 420, 555, 680], ap: [180, 190, 206, 226, 250], cash0: 160, proofs: [["fa", "ld"], ["ar", "rev"], ["fa", "sd"]],
    trap: "Tài sản dài hạn và nợ vay tăng mạnh, nhưng là vay dài hạn để xây nhà máy dùng lâu dài. Đúng kỳ hạn." },
  { id: "bien-dong", name: "Thủy sản Biển Đông", field: "Thủy sản xuất khẩu", level: 3, rev: [1500, 1520, 1480, 1510], gm: [18, 15.4, 13.2, 11.2], opex: 115, oi: [8, 62, 112, 168], ar: [595, 600, 612, 606, 616], inv: [890, 900, 918, 910, 926], fa: [1500, 1490, 1430, 1340, 1220], sd: [560, 565, 570, 572, 576], ld: [300, 290, 280, 270, 260], ap: [330, 335, 338, 334, 340], cash0: 210,
    trap: "Lợi nhuận sau thuế lập kỷ lục mỗi quý. Bỏ phần lãi bán tài sản ra thì nó giảm liên tục." },
  { id: "lua-viet", name: "Thời trang Lụa Việt", field: "Bán lẻ thời trang", level: 1, rev: [820, 800, 830, 810], gm: [44, 43.6, 43.2, 42.5], opex: 285, oi: [0, 2, 0, 1], ar: [118, 120, 118, 125, 122], inv: [820, 930, 1130, 1360, 1620], fa: [420, 424, 428, 430, 434], sd: [330, 400, 555, 740, 950], ld: [120, 115, 110, 105, 100], ap: [210, 214, 212, 216, 214], cash0: 120,
    trap: "Biên gộp chỉ giảm nhẹ, chưa phải thủ phạm. Hàng lỗi mốt chờ giảm giá mới là chuyện lớn." },
  { id: "hoang-hon", name: "BĐS Hoàng Hôn", field: "Nhà ở", level: 2, rev: [520, 590, 680, 790], gm: [30, 31, 32, 33], opex: 68, oi: [0, 0, 3, 0], ar: [780, 920, 1230, 1640, 2130], inv: [2120, 2100, 2070, 2050, 2030], fa: [300, 302, 304, 303, 305], sd: [520, 620, 870, 1200, 1590], ld: [700, 690, 680, 670, 660], ap: [400, 405, 410, 408, 412], cash0: 180,
    trap: "Tồn kho rất lớn nhưng đang giảm dần: với công ty nhà ở, đó là chuyện thường." },
  { id: "dong-xanh", name: "KCN Đồng Xanh", field: "Khu công nghiệp", level: 3, rev: [260, 280, 290, 310], gm: [48, 48, 49, 49], opex: 26, oi: [0, 3, 0, 0], ar: [140, 146, 155, 160, 170], inv: [60, 61, 60, 62, 61], fa: [2500, 2850, 3400, 4000, 4650], sd: [500, 800, 1290, 1830, 2420], ld: [900, 890, 880, 870, 860], ap: [90, 92, 95, 94, 98], cash0: 210,
    trap: "Vay dài hạn còn giảm dần, nhìn tưởng an toàn. Cả phần xây mới đang dựa vào nợ phải trả trong một năm." },
  { id: "canh-dieu", name: "Bao bì Cánh Diều", field: "Bao bì nhựa", level: 3, rev: [640, 665, 690, 710], gm: [22, 19, 16, 12.8], opex: 66, oi: [5, 28, 54, 86], ar: [205, 210, 218, 226, 233], inv: [296, 300, 308, 316, 322], fa: [700, 696, 672, 630, 570], sd: [240, 242, 246, 248, 250], ld: [80, 76, 72, 68, 64], ap: [150, 152, 156, 160, 164], cash0: 90,
    trap: "Doanh thu vẫn tăng, nên nhìn dòng đầu tiên sẽ tưởng việc kinh doanh đang tốt lên." },
  { id: "mat-troi-moc", name: "Thực phẩm Mặt Trời Mọc", field: "Đồ uống, bánh kẹo", level: 3, rev: [1200, 1330, 1480, 1650], gm: [32, 32.4, 32.9, 33.4], opex: 208, oi: [0, 2, 0, 1], ar: [240, 250, 277, 308, 343], inv: [470, 500, 554, 616, 686], fa: [900, 905, 912, 918, 925], sd: [200, 210, 232, 258, 288], ld: [60, 55, 50, 45, 40], ap: [330, 350, 388, 432, 482], cash0: 220, proofs: [["inv", "rev"], ["ar", "rev"]],
    trap: "Tồn kho tăng gần 40%, nhưng doanh thu cũng tăng gần 40%: bán nhiều hơn thì cần nhiều hàng hơn." },
  { id: "da-tang", name: "Xây lắp Đá Tảng", field: "Thi công công trình", level: 3, rev: [980, 1010, 1060, 1100], gm: [12, 12.3, 12.6, 13], opex: 52, oi: [0, 2, 0, 3], ar: [1240, 1330, 1540, 1810, 2130], inv: [420, 430, 436, 440, 452], fa: [360, 362, 360, 364, 362], sd: [610, 660, 840, 1080, 1360], ld: [90, 85, 80, 75, 70], ap: [520, 530, 545, 560, 570], cash0: 140,
    trap: "Tồn kho gần như đứng yên nên không phải ế hàng. Công trình đã làm xong, chỉ là chủ đầu tư chưa trả." },
  { id: "may-ngan", name: "Thiết bị điện Mây Ngàn", field: "Phân phối thiết bị điện", level: 2, rev: [560, 610, 680, 760], gm: [24, 24.2, 24.5, 24.8], opex: 82, oi: [1, 0, 2, 0], ar: [410, 450, 590, 790, 1050], inv: [330, 340, 352, 368, 384], fa: [210, 214, 216, 220, 222], sd: [240, 270, 385, 555, 775], ld: [60, 58, 56, 54, 52], ap: [190, 194, 200, 208, 214], cash0: 70,
    trap: "Doanh thu tăng nhanh nhờ cho đại lý nợ dài. Bán được hàng chưa có nghĩa là thu được tiền." },
  { id: "go-tram", name: "Nội thất Gỗ Trầm", field: "Đồ gỗ nội thất", level: 2, rev: [460, 470, 480, 485], gm: [31, 31, 30.8, 30.6], opex: 84, oi: [0, 1, 0, 0], ar: [150, 154, 160, 165, 168], inv: [380, 440, 560, 700, 860], fa: [520, 540, 556, 570, 580], sd: [210, 255, 365, 490, 635], ld: [160, 158, 156, 154, 152], ap: [120, 124, 128, 130, 134], cash0: 80,
    trap: "Doanh thu vẫn nhích lên nên dễ yên tâm, nhưng kho phình nhanh hơn doanh thu rất nhiều." },
  { id: "tia-chop", name: "Điện máy Tia Chớp", field: "Bán lẻ điện máy", level: 3, rev: [2300, 2380, 2440, 2500], gm: [16, 16, 15.8, 15.7], opex: 262, oi: [3, 0, 4, 0], ar: [140, 146, 150, 156, 160], inv: [1450, 1620, 2050, 2560, 3120], fa: [780, 800, 815, 830, 840], sd: [900, 1020, 1330, 1710, 2150], ld: [220, 210, 200, 190, 180], ap: [980, 1000, 1030, 1050, 1080], cash0: 240,
    trap: "Lợi nhuận vẫn dương và khách trả tiền ngay. Tiền kẹt ở phía trước: máy đời cũ chưa bán được." },
  { id: "song-ca", name: "Vận tải biển Sóng Cả", field: "Vận tải biển", level: 3, rev: [720, 750, 790, 830], gm: [27, 27.5, 28, 28.4], opex: 58, oi: [0, 0, 4, 0], ar: [260, 268, 278, 292, 304], inv: [70, 72, 73, 75, 78], fa: [2900, 3150, 3580, 4060, 4520], sd: [520, 700, 1010, 1380, 1720], ld: [1150, 1140, 1130, 1120, 1110], ap: [180, 186, 192, 200, 206], cash0: 230,
    trap: "Kết quả kinh doanh tốt dần thật. Nhưng tàu chạy hai mươi năm mà tiền mua tàu phải trả trong một năm." },
  { id: "may-trang", name: "Khách sạn Mây Trắng", field: "Khách sạn, nghỉ dưỡng", level: 1, rev: [310, 290, 320, 345], gm: [38, 36.5, 38, 39], opex: 44, oi: [0, 0, 1, 0], ar: [48, 50, 47, 52, 55], inv: [18, 18, 17, 19, 19], fa: [1900, 2150, 2560, 3000, 3480], sd: [260, 460, 830, 1230, 1660], ld: [620, 615, 610, 605, 600], ap: [70, 72, 70, 74, 76], cash0: 150,
    trap: "Một quý doanh thu giảm chỉ là mùa thấp điểm. Điều đáng lo là khách sạn mới xây bằng vay ngắn hạn." },
  { id: "thoi-vang", name: "Dệt may Thoi Vàng", field: "May mặc xuất khẩu", level: 2, rev: [880, 860, 850, 835], gm: [17, 15, 13, 11], opex: 62, oi: [6, 38, 66, 98], ar: [290, 295, 290, 288, 284], inv: [410, 415, 412, 408, 405], fa: [820, 812, 780, 730, 664], sd: [340, 342, 340, 338, 336], ld: [110, 104, 98, 92, 86], ap: [205, 208, 204, 202, 200], cash0: 130,
    trap: "Khách nợ và tồn kho đều giảm nhẹ, trông gọn gàng. Phần kinh doanh chính thì đang teo lại." },
  { id: "nui-xam", name: "Xi măng Núi Xám", field: "Xi măng", level: 1, rev: [1320, 1300, 1310, 1290], gm: [20, 17.5, 15, 12.6], opex: 104, oi: [10, 60, 104, 152], ar: [330, 334, 330, 336, 332], inv: [480, 486, 490, 494, 492], fa: [3100, 3070, 3000, 2890, 2740], sd: [820, 815, 810, 806, 800], ld: [640, 620, 600, 580, 560], ap: [390, 394, 392, 396, 394], cash0: 260,
    trap: "Nợ vay giảm đều nhờ tiền bán đất, bán máy. Tài sản thì không bán mãi được." },
  { id: "ong-mat", name: "Nhựa gia dụng Ong Mật", field: "Đồ nhựa gia dụng", level: 1, rev: [540, 560, 585, 610], gm: [26, 26.3, 26.8, 27.2], opex: 74, oi: [1, 0, 2, 0], ar: [160, 164, 168, 174, 180], inv: [210, 214, 218, 224, 230], fa: [480, 478, 476, 474, 472], sd: [230, 205, 180, 152, 124], ld: [90, 80, 70, 60, 50], ap: [120, 124, 128, 134, 140], cash0: 85,
    trap: "Không có con số nào gây chú ý, và đó chính là câu trả lời. Đừng gán tội khi không có bằng chứng." },
  { id: "dong-lua", name: "Phân bón Đồng Lúa", field: "Phân bón", level: 2, rev: [1650, 1560, 1480, 1420], gm: [21, 20.8, 20.6, 20.4], opex: 148, oi: [3, 0, 2, 0], ar: [310, 304, 288, 274, 262], inv: [720, 690, 650, 612, 584], fa: [1400, 1396, 1392, 1388, 1384], sd: [420, 390, 340, 290, 240], ld: [180, 170, 160, 150, 140], ap: [360, 352, 338, 326, 316], cash0: 240,
    trap: "Lợi nhuận giảm theo giá phân bón, nhưng tiền vẫn về đủ và nợ vơi dần. Kém vui không có nghĩa là có án." },
];

const sum = (q: readonly number[]) => q.reduce((a, b) => a + b, 0);
/** Chênh lệch quý cuối so với quý đầu, tỷ đồng */
export const change = (q: Quad) => q[3] - q[0];
/** % thay đổi quý cuối so với quý đầu */
export const changePct = (q: Quad) => (change(q) / Math.abs(q[0] || 1)) * 100;
export const total = (q: Quad) => sum(q);

// ---------- Kết luận suy từ số liệu ----------

type Data = Record<RowKey, Quad>;
/** Số tăng nhanh hơn hẳn doanh thu: gấp trên hai lần mức tăng của doanh thu (doanh thu đi ngang thì tính là 5%). */
const outruns = (q: Quad, rev: Quad) => changePct(q) > 2 * Math.max(5, changePct(rev));

const TESTS: Record<Exclude<CaseKind, "clean">, (d: Data) => boolean> = {
  "fake-profit": (d) => outruns(d.ar, d.rev) && total(d.cfo) < 0 && change(d.ni) > 0,
  inventory: (d) => outruns(d.inv, d.rev) && total(d.cfo) < 0,
  "short-funding": (d) => changePct(d.fa) > 20 && change(d.sd) > 0.6 * change(d.fa),
  "one-off": (d) => d.gp.every((v, i) => i === 0 || v / d.rev[i] < d.gp[i - 1] / d.rev[i - 1] - 0.01) && d.oi[3] > 0.5 * d.ni[3],
};
/** Mọi dấu hiệu rủi ro của bảng số; hồ sơ hợp lệ có nhiều nhất một (test giữ). */
export const flagsOf = (d: Data): CaseKind[] => KINDS.filter((k) => k !== "clean" && TESTS[k](d));
export const truthOf = (d: Data): CaseKind => flagsOf(d)[0] ?? "clean";

const PROOFS: Record<CaseKind, readonly Pair[]> = {
  "fake-profit": [["ar", "rev"], ["ni", "cfo"], ["ar", "ni"], ["ar", "cfo"], ["rev", "cfo"]],
  inventory: [["inv", "rev"], ["inv", "gp"], ["inv", "ni"], ["inv", "cfo"]],
  "short-funding": [["sd", "fa"], ["sd", "ld"]],
  "one-off": [["oi", "ni"], ["gp", "ni"], ["gp", "oi"], ["gp", "rev"]],
  clean: [["ni", "cfo"]],
};

function build(r: RawCase, index: number): RedFlagCase {
  const step = (b: Balance, i: number) => b[i + 1] - b[i];
  const quad = (f: (i: number) => number) => [0, 1, 2, 3].map((i) => Math.round(f(i))) as Quad;
  const shown = (b: Balance) => b.slice(1) as Quad;
  const gp = quad((i) => (r.rev[i] * r.gm[i]) / 100);
  const ni = quad((i) => TAX_KEEP * (gp[i] - r.opex + r.oi[i] - INTEREST * (r.sd[i] + r.ld[i])));
  const dep = quad((i) => r.fa[i] * DEPRECIATION);
  const sold = quad((i) => TAX_KEEP * r.oi[i]);   // lãi bán tài sản là tiền đầu tư, không phải tiền kinh doanh
  const cfo = quad((i) => ni[i] + dep[i] - sold[i] - step(r.ar, i) - step(r.inv, i) + step(r.ap, i));
  let money = r.cash0;
  const cash = quad((i) => (money += cfo[i] + sold[i] - step(r.fa, i) - dep[i] + step(r.sd, i) + step(r.ld, i)));
  const data: Data = { rev: r.rev, gp, oi: r.oi, ni, cfo, ar: shown(r.ar), inv: shown(r.inv), fa: shown(r.fa), sd: shown(r.sd), ld: shown(r.ld) };
  const kind = truthOf(data);
  return { id: r.id, no: index + 1, name: r.name, field: r.field, level: r.level, trap: r.trap, data, cash, kind, proofs: [...(r.proofs ?? []), ...PROOFS[kind]] };
}

export const CASES: readonly RedFlagCase[] = RAW.map(build);

export const isProof = (c: RedFlagCase, pins: readonly RowKey[]) =>
  pins.length === 2 && c.proofs.some((p) => p.includes(pins[0]) && p.includes(pins[1]));

// ---------- Điểm và lượt chơi ----------

export const ROUNDS = 5;
export const CASE_SECONDS = 60;
export const VERDICT_POINTS = 10;
export const PROOF_POINTS = 5;
export const LENS_COST = 3;

/** Kết luận đúng 10, thêm 5 khi hai dòng đã ghim chứng minh được; kính lúp trừ 3 (kính trong kho không trừ). Sai thì 0. */
export function pointsFor(correct: boolean, proof: boolean, paidLens: boolean): number {
  return correct ? VERDICT_POINTS + (proof ? PROOF_POINTS : 0) - (paidLens ? LENS_COST : 0) : 0;
}

/** Lượt hợp lệ: ít nhất 3 loại kết luận, không loại nào quá 2 lần. Không ép đủ 5 loại để khỏi đoán bằng phép loại trừ. */
export function goodRun(run: readonly RedFlagCase[]): boolean {
  const n = KINDS.map((k) => run.filter((c) => c.kind === k).length);
  return run.length === ROUNDS && n.filter(Boolean).length >= 3 && Math.max(...n) <= 2;
}

/** 5 hồ sơ cho lượt mới, ưu tiên hồ sơ chưa gặp rồi tới hồ sơ gặp lâu nhất (`seen` xếp cũ trước), đi từ dễ tới khó. */
export function pickRun(seen: readonly string[], random: () => number = Math.random): RedFlagCase[] {
  const shuffled = CASES.map((c) => ({ c, r: random() })).sort((a, b) => a.r - b.r).map((x) => x.c);
  const pool = [...shuffled.filter((c) => !seen.includes(c.id)),
    ...seen.map((id) => CASES.find((c) => c.id === id)).filter((c): c is RedFlagCase => c != null)];
  const run: RedFlagCase[] = pool.slice(0, ROUNDS);
  // Chưa đủ đa dạng thì thay dần bằng hồ sơ kế tiếp trong hàng đợi
  for (let i = ROUNDS; i < pool.length && !goodRun(run); i += 1) {
    const dup = run.findLastIndex((c) => run.filter((x) => x.kind === c.kind).length > 1 && c.kind !== pool[i].kind);
    if (dup >= 0 && run.filter((x) => x.kind === pool[i].kind).length < 2) run[dup] = pool[i];
  }
  return run.sort((a, b) => a.level - b.level);
}
