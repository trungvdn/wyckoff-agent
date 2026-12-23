// Cân Định Giá: Đắt Hay Rẻ? (#103): 21 doanh nghiệp hư cấu và luật cân. File này không import gì để `node --test` chạy được
// (lib/valuation.test.mjs). Mỗi chỉ số là một quả cân: `w` dương kéo đĩa Giá trị, âm kéo đĩa Giá phải trả, 0 là ngang ngành.
// `hollow` là các quả rỗng ruột: số trông mạnh nhưng do khoản một lần hay chu kỳ, bỏ ra mới thấy cân thật.
// Số liệu dựng để học, không phải doanh nghiệp thật, không khuyến nghị mua bán.

export type Verdict = "UNDERVALUED" | "FAIR" | "OVERVALUED";
export type MetricKey = "pe" | "pb" | "growth" | "roe" | "debt" | "cash";
/** Số của doanh nghiệp, trung bình ngành và lực kéo của quả cân (-4 tới 4) */
export type Metric = { value: number; industry: number; w: number };

export type ValuationCase = {
  id: string;
  name: string;
  industry: string;
  /** Lời khách, thường để lộ manh mối về quả rỗng ruột */
  pitch: string;
  metrics: Record<MetricKey, Metric>;
  /** Các quả rỗng ruột, cùng một nguyên nhân nên gõ một quả là lộ hết */
  hollow: MetricKey[];
  /** Ngân hàng dùng Nợ xấu, Dự phòng (%) thay cho Nợ vay, Tiền thật (lần) */
  bank?: boolean;
  /** Bài học một, hai câu */
  lesson: string;
  /** Bài khóa Phân tích cơ bản để đọc lại */
  read: { id: string; title: string };
};

export const METRIC_KEYS: MetricKey[] = ["pe", "pb", "growth", "roe", "debt", "cash"];
export const ROUNDS = 5;
/** Phải mở ít nhất ba quả mới được chốt; từ quả thứ tư mỗi quả mất một mầm */
export const MIN_OPEN = 3;
/** Nhát búa cho cả lượt 5 khách */
export const KNOCKS = 2;
export const SPROUTS = 5;
export const SEEDS_PER_SPROUT = 2;
/** Tổng lực kéo từ mức này trở lên thì cân nghiêng hẳn về một bên */
export const LEAN = 3;

export const sproutsLeft = (opened: number) => SPROUTS - Math.max(0, opened - MIN_OPEN);

/** Tổng lực kéo của các quả đang nằm trên cân; quả đã vỡ không còn nặng. */
export function pullOf(c: ValuationCase, on: readonly MetricKey[], broken: readonly MetricKey[] = []): number {
  return on.reduce((s, k) => s + (broken.includes(k) ? 0 : c.metrics[k].w), 0);
}
export const verdictOf = (pull: number): Verdict => (pull >= LEAN ? "UNDERVALUED" : pull <= -LEAN ? "OVERVALUED" : "FAIR");
/** Đáp án: đủ sáu quả trên cân, bỏ các quả rỗng ruột. */
export const truthOf = (c: ValuationCase): Verdict => verdictOf(pullOf(c, METRIC_KEYS, c.hollow));

const PB = { id: "5-2", title: "Bài 5.2 P/B: giá so với giá trị sổ sách" };
const PE = { id: "5-3", title: "Bài 5.3 P/E đọc đúng cách" };
const PEERS = { id: "5-5", title: "Bài 5.5 So sánh doanh nghiệp cùng ngành" };
const QUALITY = { id: "2-5", title: "Bài 2.5 Chất lượng lợi nhuận" };

const m = (value: number, industry: number, w: number): Metric => ({ value, industry, w });

export const CASES: ValuationCase[] = [
  { id: "thep", name: "Cỗ máy thép cũ", industry: "Thép xây dựng",
    pitch: "P/E của tôi thấp nhất ngành đấy! Khách mua thép thì năm nay hơi vắng...",
    metrics: { pe: m(6.5, 14, 3), pb: m(0.9, 1.6, 2), growth: m(-18, 8, -4), roe: m(7, 14, -2), debt: m(2.1, 0.9, -3), cash: m(0.6, 1, -1) },
    hollow: ["pe"], read: PE,
    lesson: "P/E thấp vì giá đã rơi theo lợi nhuận. Lãi còn teo tiếp thì quả cân đó rỗng: đây là bẫy giá rẻ." },
  { id: "phan-mem", name: "Nhà máy phần mềm", industry: "Phần mềm",
    pitch: "Giá của tôi ngang hàng xóm thôi, không có gì đặc biệt.",
    metrics: { pe: m(15, 15, 0), pb: m(3.4, 3, -1), growth: m(35, 12, 4), roe: m(24, 16, 3), debt: m(0.2, 0.5, 1), cash: m(1.1, 1, 0) },
    hollow: [], read: PE,
    lesson: "Trả cùng mức P/E nhưng lợi nhuận lớn nhanh gần gấp ba ngành. Tăng trưởng mới là quả cân nặng nhất." },
  { id: "nang-luong", name: "Ngôi sao năng lượng", industry: "Điện tái tạo",
    pitch: "Lãi tăng vọt nhờ định giá lại đất! Dự án lớn sắp chạy rồi.",
    metrics: { pe: m(45, 16, -4), pb: m(5.2, 1.9, -3), growth: m(60, 10, 4), roe: m(8, 12, -2), debt: m(1.2, 0.8, -1), cash: m(-0.4, 1, -3) },
    hollow: ["growth"], read: PB,
    lesson: "Lãi từ định giá lại tài sản không mang tiền về. Bỏ quả rỗng ra, thị trường đang trả giá cho câu chuyện." },
  { id: "doi-tau", name: "Đội tàu nằm bờ", industry: "Vận tải biển",
    pitch: "Giá cước vừa chạm đáy mười năm. P/E của tôi trông sợ lắm phải không?",
    metrics: { pe: m(40, 12, -4), pb: m(0.8, 1.3, 3), growth: m(-55, -10, -2), roe: m(2, 9, -1), debt: m(0.3, 1.1, 3), cash: m(1.4, 1, 2) },
    hollow: ["pe"], read: PB,
    lesson: "Ở đáy chu kỳ lợi nhuận tạm teo nên P/E vọt lên, không nói được gì. Hãy nhìn P/B và nợ." },
  { id: "cap-nuoc", name: "Dòng nước đều", industry: "Cấp nước đô thị",
    pitch: "Năm nào cũng như năm nào. Người ta bảo tôi nhạt.",
    metrics: { pe: m(13.5, 12, -1), pb: m(1.9, 1.7, -1), growth: m(12, 10, 1), roe: m(16, 14, 1), debt: m(0.6, 0.6, 0), cash: m(1, 1, 0) },
    hollow: [], read: PEERS,
    lesson: "Đắt hơn ngành một chút, tốt hơn ngành một chút. Cân đứng yên cũng là một câu trả lời." },
  { id: "ngan-hang", name: "Ngân hàng phù sa", industry: "Ngân hàng", bank: true,
    pitch: "Lợi nhuận tăng đều mà giá cứ đứng yên một chỗ.",
    metrics: { pe: m(6, 8, 2), pb: m(0.9, 1.4, 3), growth: m(22, 14, 2), roe: m(19, 15, 2), debt: m(1.1, 2, 2), cash: m(150, 100, 2) },
    hollow: [], read: PB,
    lesson: "Với ngân hàng, P/B đi cặp với ROE. ROE cao hơn ngành mà P/B dưới 1 là chênh lệch đáng chú ý." },
  { id: "khu-cong-nghiep", name: "Khu công nghiệp bán vốn", industry: "Bất động sản công nghiệp",
    pitch: "Năm qua lãi gấp đôi! À, có bán một công ty con.",
    metrics: { pe: m(5, 14, 4), pb: m(1.1, 1.3, 1), growth: m(120, 8, 4), roe: m(21, 11, 2), debt: m(1.3, 0.8, -2), cash: m(0.3, 0.9, -4) },
    hollow: ["pe", "growth", "roe"], read: QUALITY,
    lesson: "Lãi bán công ty con chỉ có một lần nhưng làm đẹp cả P/E, tăng trưởng và ROE. Tiền thật không nói dối." },
  { id: "sua", name: "Thương hiệu sữa quen", industry: "Sữa và đồ uống",
    pitch: "Ai cũng chê P/B của tôi cao gần gấp đôi ngành.",
    metrics: { pe: m(17, 18, 0), pb: m(7, 4, -3), growth: m(11, 10, 0), roe: m(38, 24, 3), debt: m(0.3, 0.3, 0), cash: m(1.1, 1, 0) },
    hollow: [], read: PEERS,
    lesson: "P/B cao đi kèm ROE cao là công bằng: vốn sinh lời tốt thì đáng giá hơn sổ sách." },
  { id: "ban-le", name: "Chuỗi cửa hàng mở nhanh", industry: "Bán lẻ",
    pitch: "Mỗi tuần tôi mở một cửa hàng mới. Giá cao là phải thôi!",
    metrics: { pe: m(36, 15, -4), pb: m(4.4, 2.6, -2), growth: m(42, 12, 4), roe: m(22, 16, 2), debt: m(1, 0.7, -1), cash: m(1, 1, 0) },
    hollow: [], read: PE,
    lesson: "Lớn nhanh thật, nhưng giá đã tính trước phần lớn đó. Hai đĩa nặng ngang nhau." },
  { id: "duoc", name: "Hiệu thuốc lặng lẽ", industry: "Dược phẩm",
    pitch: "Lâu lắm rồi không thấy ai nhắc tới tôi.",
    metrics: { pe: m(9, 16, 3), pb: m(1.2, 2, 2), growth: m(9, 9, 0), roe: m(17, 15, 1), debt: m(0.1, 0.4, 1), cash: m(1.2, 1, 1) },
    hollow: [], read: PE,
    lesson: "P/E thấp mà lợi nhuận không giảm, nợ ít, tiền về đủ: quả cân đặc ruột, chỉ là ít người để ý." },
  { id: "hoa-chat", name: "Lò phản ứng mới", industry: "Hóa chất",
    pitch: "Lãi kỷ lục! Nhà máy mới chạy hết công suất cả năm.",
    metrics: { pe: m(8, 13, 3), pb: m(1.9, 1.6, -1), growth: m(45, 10, 4), roe: m(22, 15, 2), debt: m(0.9, 0.7, -1), cash: m(1.2, 1, 1) },
    hollow: [], read: QUALITY,
    lesson: "Lãi kỷ lục không phải lúc nào cũng ảo. Tiền thật về đủ, nên các quả cân này đặc ruột." },
  { id: "nghi-duong", name: "Khu nghỉ dưỡng đang xây", industry: "Bất động sản du lịch",
    pitch: "Bán hết hàng rồi, chỉ chờ tiền về thôi mà!",
    metrics: { pe: m(22, 14, -2), pb: m(2.6, 1.5, -2), growth: m(15, 10, 1), roe: m(12, 13, 0), debt: m(2.4, 1, -4), cash: m(0.4, 1, -2) },
    hollow: [], read: QUALITY,
    lesson: "Doanh số chưa thành tiền, nợ gấp hơn hai lần ngành. Người trả giá đang gánh cả phần nợ đó." },
  { id: "dinh-song", name: "Ông vua đỉnh sóng", industry: "Thép cán nóng",
    pitch: "Giá thép cao nhất mười năm, P/E của tôi chỉ có 4 thôi!",
    metrics: { pe: m(4, 10, 4), pb: m(2.2, 1.4, -3), growth: m(90, 20, 4), roe: m(34, 15, 3), debt: m(1.1, 0.8, -1), cash: m(1, 1, 0) },
    hollow: ["pe", "growth", "roe"], read: PE,
    lesson: "Ngành chu kỳ có P/E đẹp nhất đúng lúc lợi nhuận ở đỉnh. Giá thép hạ thì cả ba quả cùng xẹp." },
  { id: "hang-khong", name: "Hãng bay cho thuê lại", industry: "Hàng không",
    pitch: "Tiền về ào ào! Tôi vừa bán máy bay rồi thuê lại chính nó.",
    metrics: { pe: m(16, 13, -1), pb: m(2.5, 1.7, -2), growth: m(5, 9, -1), roe: m(11, 12, 0), debt: m(2, 1.3, -2), cash: m(2.2, 1, 4) },
    hollow: ["cash"], read: QUALITY,
    lesson: "Tiền bán máy bay chỉ về một lần, còn tiền thuê thì phải trả nhiều năm. Quả Tiền thật này rỗng." },
  { id: "phan-bon", name: "Kho phân bón vừa dọn", industry: "Phân bón",
    pitch: "Năm rồi tôi trích lập một cục, xử lý xong kho hàng cũ.",
    metrics: { pe: m(30, 12, -4), pb: m(1.5, 1.5, 0), growth: m(-40, 6, -4), roe: m(5, 12, -3), debt: m(0.4, 0.5, 1), cash: m(1.3, 1, 1) },
    hollow: ["pe", "growth", "roe"], read: QUALITY,
    lesson: "Khoản một lần cũng có thể làm số xấu đi. Bỏ nó ra, doanh nghiệp này ngang ngành." },
  { id: "cang-song", name: "Cảng nhỏ bên sông", industry: "Cảng biển",
    pitch: "Tôi không vay mấy, cũng chẳng lớn mấy.",
    metrics: { pe: m(11, 13, 1), pb: m(1.4, 1.4, 0), growth: m(3, 9, -2), roe: m(13, 13, 0), debt: m(0.3, 0.6, 2), cash: m(1, 1, 0) },
    hollow: [], read: PEERS,
    lesson: "P/E thấp hơn một chút là giá đúng cho tốc độ lớn chậm hơn. An toàn không có nghĩa là rẻ." },
  { id: "go", name: "Xưởng gỗ xuất khẩu", industry: "Gỗ và nội thất",
    pitch: "Người ta sợ năm sau hết đơn hàng nên né tôi.",
    metrics: { pe: m(7, 11, 2), pb: m(1, 1.5, 2), growth: m(16, 9, 2), roe: m(18, 14, 1), debt: m(0.8, 0.8, 0), cash: m(1, 1, 0) },
    hollow: [], read: PEERS,
    lesson: "Nỗi lo đã nằm sẵn trong giá, còn mọi quả cân vẫn đặc ruột. Hãy đối chiếu lời đồn với con số." },
  { id: "dien-gio", name: "Cánh đồng điện gió", industry: "Điện gió",
    pitch: "Tôi vay bằng ngoại tệ, năm rồi tỷ giá nhảy một cú đau.",
    metrics: { pe: m(28, 14, -4), pb: m(1.1, 1.6, 2), growth: m(-30, 8, -4), roe: m(8, 12, -2), debt: m(1, 1.4, 2), cash: m(1.9, 1.2, 3) },
    hollow: ["pe", "growth", "roe"], read: QUALITY,
    lesson: "Lỗ tỷ giá ghi sổ làm lợi nhuận xấu đi một năm, tiền thật vẫn về đều. Nhìn tiền trước, nhìn lãi sau." },
  { id: "giao-do-an", name: "Ứng dụng giao đồ ăn", industry: "Thương mại điện tử",
    pitch: "Người dùng tăng chóng mặt! Lãi thì từ từ rồi tới.",
    metrics: { pe: m(60, 22, -4), pb: m(8, 3, -4), growth: m(70, 25, 4), roe: m(9, 15, -2), debt: m(0.2, 0.5, 1), cash: m(-0.5, 1, -4) },
    hollow: [], read: PE,
    lesson: "Tăng trưởng là thật, nhưng giá đã chạy trước rất xa và tiền vẫn đang chảy ra." },
  { id: "so-sach", name: "Tập đoàn nhiều sổ sách", industry: "Đa ngành",
    pitch: "Giá chỉ bằng nửa sổ sách! Khách nợ tôi lâu rồi, chưa đòi được thôi.",
    metrics: { pe: m(14, 12, -1), pb: m(0.5, 1.2, 4), growth: m(3, 9, -2), roe: m(4, 13, -3), debt: m(1.4, 0.9, -2), cash: m(0.2, 1, -4) },
    hollow: ["pb"], read: PB,
    lesson: "Sổ sách ghi cả khoản phải thu khó đòi, nên P/B thấp chỉ là vẻ ngoài. Tài sản phải thu được mới đáng giá." },
  { id: "rap-phim", name: "Rạp phim góc phố", industry: "Giải trí",
    pitch: "Khách đông trở lại, tôi vay thêm để mở phòng chiếu.",
    metrics: { pe: m(19, 15, -1), pb: m(2, 2, 0), growth: m(28, 12, 3), roe: m(14, 14, 0), debt: m(1.3, 0.8, -2), cash: m(1.2, 1, 1) },
    hollow: [], read: PEERS,
    lesson: "Lớn nhanh hơn ngành nhưng đi kèm nợ và giá cao hơn. Được bên này, trả bên kia." },
];

function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Lượt nào cũng có 1–3 khách mang quả rỗng ruột (búa có việc mà vẫn phải chọn) và đủ ít nhất hai đáp án khác nhau. */
export const goodRun = (run: readonly ValuationCase[]) => {
  const hollow = run.filter((c) => c.hollow.length).length;
  return hollow >= 1 && hollow <= 3 && new Set(run.map(truthOf)).size >= 2;
};

/** 5 khách cho lượt mới: ưu tiên khách chưa gặp, thiếu thì bù khách gặp lâu nhất (`seen` xếp từ cũ tới mới). */
export function pickRun(seen: readonly string[]): ValuationCase[] {
  const old = seen.map((id) => CASES.find((c) => c.id === id)).filter((c): c is ValuationCase => !!c);
  const fresh = CASES.filter((c) => !seen.includes(c.id));
  let run: ValuationCase[] = [];
  // Khách còn mới có thể không đủ loại: mỗi vòng thử nới thêm một khách cũ vào nhóm bốc
  for (let extra = 0; extra <= old.length; extra += 1) {
    const pool = [...fresh, ...old.slice(0, Math.max(ROUNDS - fresh.length, 0) + extra)];
    for (let t = 0; t < 40; t += 1) {
      run = shuffle(pool).slice(0, ROUNDS);
      if (run.length === ROUNDS && goodRun(run)) return run;
    }
  }
  return run;
}
