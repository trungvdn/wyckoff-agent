// Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên? (#103): 8 bản tin vĩ mô minh họa và danh mục nhóm ngành. Số liệu là minh họa, gần với
// biên độ từng gặp ở Việt Nam và thế giới nhưng không phải số của một kỳ công bố cụ thể; không có mã cổ phiếu. Mỗi bản tin có
// 3 nhóm ngành để chọn, đáp án là nhóm hưởng lợi trực tiếp và mạnh nhất theo cơ chế truyền dẫn (`chain`), kèm một dòng vì sao
// hai nhóm còn lại không phải đáp án. Dạy đọc tín hiệu, không phải khuyến nghị mua bán (docs/games.md#tín-hiệu-vĩ-mô).

export type SectorId =
  | "bank" | "realestate" | "securities" | "export" | "staples" | "logistics" | "oil" | "construction" | "aviation";

/** Tên nhóm ngành và một dòng mô tả hiện dưới nút chọn */
export const SECTORS: Record<SectorId, { name: string; hint: string }> = {
  bank: { name: "Ngân hàng", hint: "Cho vay, huy động, thu nhập lãi thuần" },
  realestate: { name: "Bất động sản", hint: "Nhà ở, khu công nghiệp, dự án" },
  securities: { name: "Chứng khoán", hint: "Môi giới, cho vay margin" },
  export: { name: "Xuất khẩu & Dệt may", hint: "Doanh thu bằng USD, chi phí bằng VND" },
  staples: { name: "Tiêu dùng thiết yếu", hint: "Thực phẩm, đồ uống, hàng gia dụng" },
  logistics: { name: "Cảng biển & Logistics", hint: "Sản lượng hàng, giá cước vận tải" },
  oil: { name: "Dầu khí", hint: "Khai thác, dịch vụ, phân phối nhiên liệu" },
  construction: { name: "Xây dựng & Vật liệu", hint: "Nhà thầu, thép, xi măng, đá" },
  aviation: { name: "Hàng không", hint: "Nhiên liệu, thuê tàu bay trả bằng USD" },
};

/** Đơn vị phần thay đổi: điểm % cho lãi suất, tỷ lệ; % cho giá, sản lượng; điểm cho PMI */
export type ChangeUnit = "điểm %" | "%" | "điểm";

export type Indicator = {
  label: string;
  /** Giá trị hiện tại (minh họa) và số chữ số thập phân khi hiển thị */
  value: number;
  digits: 0 | 1 | 2;
  /** Hậu tố sau giá trị: "%", " USD/thùng", " tỷ đồng"... */
  unit: string;
  /** Thay đổi so với kỳ trước, có dấu */
  change: number;
  changeUnit: ChangeUnit;
};

export type SignalCase = {
  id: string;
  /** Vùng của bản tin: Việt Nam hay Thế giới */
  region: "Việt Nam" | "Thế giới";
  headline: string;
  /** Một hai câu bối cảnh dưới tiêu đề */
  body: string;
  indicators: Indicator[];
  /** Ba nhóm ngành để chọn (thứ tự hiển thị trộn mỗi ván) */
  options: [SectorId, SectorId, SectorId];
  answer: SectorId;
  /** Chuỗi truyền dẫn vĩ mô, 3–4 mắt xích */
  chain: string[];
  /** Nhãn kiến thức hiện cạnh chuỗi */
  tag: string;
  /** Một dòng kiến thức hiện sau lượt chơi */
  lesson: string;
  /** Vì sao hai nhóm còn lại không phải đáp án */
  notes: Partial<Record<SectorId, string>>;
};

export const CASES: SignalCase[] = [
  {
    id: "ha-lai-suat",
    region: "Việt Nam",
    headline: "Ngân hàng Nhà nước hạ lãi suất điều hành 0,5 điểm %",
    body: "Lãi suất tái cấp vốn về mức thấp nhất nhiều năm. Các ngân hàng lớn đồng loạt giảm lãi vay mua nhà.",
    indicators: [
      { label: "Lãi suất tái cấp vốn", value: 4, digits: 2, unit: "%", change: -0.5, changeUnit: "điểm %" },
      { label: "Lãi vay mua nhà bình quân", value: 8.2, digits: 1, unit: "%", change: -0.9, changeUnit: "điểm %" },
      { label: "Tăng trưởng tín dụng", value: 9.8, digits: 1, unit: "%", change: 1.2, changeUnit: "điểm %" },
      { label: "Lạm phát CPI", value: 3.1, digits: 1, unit: "%", change: -0.2, changeUnit: "điểm %" },
    ],
    options: ["staples", "realestate", "export"],
    answer: "realestate",
    chain: ["Lãi suất điều hành giảm", "Lãi vay mua nhà, vay làm dự án rẻ hơn", "Người mua quay lại, chủ đầu tư mở bán", "Doanh số bất động sản phục hồi"],
    tag: "Truyền dẫn lãi suất",
    lesson: "Ngành dùng đòn bẩy cao và bán hàng nhờ vốn vay nhạy nhất với lãi suất: bất động sản đứng đầu danh sách.",
    notes: {
      staples: "Người dân vẫn mua thực phẩm, đồ uống dù lãi suất cao hay thấp: hưởng lợi rất gián tiếp.",
      export: "Lãi suất thấp có thể làm VND yếu nhẹ, nhưng tác động nhỏ hơn nhiều so với bất động sản.",
    },
  },
  {
    id: "ty-gia-tang",
    region: "Thế giới",
    headline: "USD/VND lập đỉnh mới khi Fed giữ lãi suất cao lâu hơn",
    body: "Chỉ số USD tăng mạnh, dòng vốn rời thị trường mới nổi. Đồng Việt Nam mất giá 4% trong một quý.",
    indicators: [
      { label: "Tỷ giá USD/VND", value: 26150, digits: 0, unit: " đồng", change: 4, changeUnit: "%" },
      { label: "Lãi suất Fed", value: 5.25, digits: 2, unit: "%", change: 0, changeUnit: "điểm %" },
      { label: "Chỉ số USD (DXY)", value: 106.2, digits: 1, unit: " điểm", change: 3.1, changeUnit: "%" },
    ],
    options: ["export", "aviation", "bank"],
    answer: "export",
    chain: ["VND mất giá so với USD", "Mỗi USD doanh thu đổi được nhiều đồng hơn", "Lương công nhân trả bằng VND gần như không đổi", "Biên lợi nhuận xuất khẩu nới rộng"],
    tag: "Truyền dẫn tỷ giá",
    lesson: "Doanh nghiệp thu bằng USD mà chi bằng VND hưởng lợi khi VND yếu; ai vay hay chi phí bằng USD thì thiệt.",
    notes: {
      aviation: "Nhiên liệu và tiền thuê tàu bay trả bằng USD: tỷ giá tăng đẩy chi phí lên.",
      bank: "Tỷ giá căng thường kéo lãi suất liên ngân hàng lên, gây áp lực cho chi phí vốn.",
    },
  },
  {
    id: "lam-phat",
    region: "Việt Nam",
    headline: "CPI vượt trần 4,5%, giá lương thực tăng mạnh",
    body: "Giá gạo, thịt lợn và xăng dầu cùng đi lên. Thị trường lo ngại lãi suất sẽ phải tăng để kìm lạm phát.",
    indicators: [
      { label: "Lạm phát CPI", value: 4.8, digits: 1, unit: "%", change: 1.1, changeUnit: "điểm %" },
      { label: "Giá nhóm lương thực", value: 6.5, digits: 1, unit: "%", change: 2.4, changeUnit: "điểm %" },
      { label: "Lãi suất huy động 12 tháng", value: 5.6, digits: 1, unit: "%", change: 0.4, changeUnit: "điểm %" },
    ],
    options: ["realestate", "securities", "staples"],
    answer: "staples",
    chain: ["Lạm phát tăng", "Người dân cắt chi tiêu không cần thiết, giữ chi tiêu thiết yếu", "Doanh nghiệp thiết yếu chuyển được chi phí vào giá bán", "Doanh thu giữ vững, ít co cầu"],
    tag: "Ngành phòng thủ",
    lesson: "Khi lạm phát cao, hàng thiết yếu có cầu ít co giãn và tăng giá được: đây là nhóm phòng thủ.",
    notes: {
      realestate: "Lạm phát cao dễ kéo lãi suất lên, bất lợi cho người vay mua nhà.",
      securities: "Lo ngại thắt chặt tiền tệ làm dòng tiền và thanh khoản cổ phiếu giảm.",
    },
  },
  {
    id: "pmi-phuc-hoi",
    region: "Thế giới",
    headline: "PMI Mỹ và châu Âu cùng vượt 50, đơn hàng xuất khẩu mới tăng",
    body: "Sản xuất ở các thị trường mua hàng lớn của Việt Nam mở rộng trở lại. Giá cước container tăng theo.",
    indicators: [
      { label: "PMI sản xuất Mỹ", value: 52.4, digits: 1, unit: " điểm", change: 2.1, changeUnit: "điểm" },
      { label: "PMI sản xuất EU", value: 51, digits: 1, unit: " điểm", change: 1.8, changeUnit: "điểm" },
      { label: "PMI Việt Nam", value: 52.8, digits: 1, unit: " điểm", change: 3, changeUnit: "điểm" },
      { label: "Giá cước container", value: 2450, digits: 0, unit: " USD", change: 18, changeUnit: "%" },
    ],
    options: ["logistics", "bank", "staples"],
    answer: "logistics",
    chain: ["Đơn hàng sản xuất toàn cầu tăng", "Hàng xuất nhập khẩu qua cảng nhiều hơn", "Sản lượng container và giá cước cùng tăng", "Doanh thu cảng biển, vận tải tăng"],
    tag: "Chu kỳ thương mại",
    lesson: "PMI trên 50 nghĩa là sản xuất mở rộng; nhóm vận chuyển hàng hóa hưởng lợi cả về sản lượng lẫn giá cước.",
    notes: {
      bank: "Ngân hàng hưởng lợi gián tiếp khi doanh nghiệp vay thêm, chậm hơn và nhỏ hơn.",
      staples: "Cầu thiết yếu trong nước ít phụ thuộc đơn hàng xuất khẩu.",
    },
  },
  {
    id: "noi-tin-dung",
    region: "Việt Nam",
    headline: "Ngân hàng Nhà nước nới hạn mức tăng trưởng tín dụng lên 16%",
    body: "Nhiều ngân hàng được cấp thêm room giữa năm. Lãi suất liên ngân hàng hạ nhiệt, nợ xấu đi xuống.",
    indicators: [
      { label: "Hạn mức tín dụng cả năm", value: 16, digits: 1, unit: "%", change: 2, changeUnit: "điểm %" },
      { label: "Tín dụng 8 tháng", value: 10.5, digits: 1, unit: "%", change: 2.3, changeUnit: "điểm %" },
      { label: "Lãi suất liên ngân hàng", value: 3.1, digits: 1, unit: "%", change: -0.6, changeUnit: "điểm %" },
      { label: "Tỷ lệ nợ xấu", value: 2.1, digits: 1, unit: "%", change: -0.2, changeUnit: "điểm %" },
    ],
    options: ["aviation", "oil", "bank"],
    answer: "bank",
    chain: ["Hạn mức tín dụng được nới", "Ngân hàng cho vay được nhiều hơn", "Dư nợ tăng nhanh hơn chi phí vốn", "Thu nhập lãi thuần tăng"],
    tag: "Truyền dẫn tín dụng",
    lesson: "Tín dụng là \"sản lượng\" của ngân hàng: room nới và nợ xấu giảm là tín hiệu trực tiếp nhất cho nhóm này.",
    notes: {
      aviation: "Hàng không phụ thuộc giá nhiên liệu và khách du lịch hơn là hạn mức tín dụng.",
      oil: "Dầu khí đi theo giá dầu thế giới, không theo room tín dụng trong nước.",
    },
  },
  {
    id: "gia-dau",
    region: "Thế giới",
    headline: "Giá dầu Brent tăng 25% sau khi OPEC+ cắt giảm sản lượng",
    body: "Nguồn cung dầu thế giới bị thu hẹp. Giá xăng trong nước điều chỉnh tăng ba kỳ liên tiếp.",
    indicators: [
      { label: "Giá dầu Brent", value: 96, digits: 0, unit: " USD/thùng", change: 25, changeUnit: "%" },
      { label: "Giá xăng trong nước", value: 24850, digits: 0, unit: " đồng/lít", change: 9, changeUnit: "%" },
      { label: "CPI nhóm giao thông", value: 7, digits: 1, unit: "%", change: 3.2, changeUnit: "điểm %" },
    ],
    options: ["aviation", "oil", "logistics"],
    answer: "oil",
    chain: ["Giá dầu thế giới tăng", "Giá bán dầu thô, khí tăng; chi phí khai thác gần như cố định", "Biên lợi nhuận thượng nguồn nới rộng", "Dự án thăm dò đẩy nhanh, dịch vụ dầu khí có thêm việc"],
    tag: "Giá hàng hóa",
    lesson: "Giá hàng hóa tăng có lợi cho bên bán hàng hóa đó và bất lợi cho ngành dùng nó làm chi phí đầu vào.",
    notes: {
      aviation: "Nhiên liệu chiếm phần lớn chi phí bay: giá dầu tăng làm lợi nhuận hàng không giảm.",
      logistics: "Vận tải cũng tốn thêm nhiên liệu; giá cước có tăng nhưng thường đi sau chi phí.",
    },
  },
  {
    id: "dong-tien-chung-khoan",
    region: "Việt Nam",
    headline: "Lãi suất tiết kiệm thấp kỷ lục, thị trường được nâng hạng",
    body: "Gửi tiết kiệm kém hấp dẫn, nhà đầu tư cá nhân mở tài khoản mới với tốc độ cao nhất ba năm.",
    indicators: [
      { label: "Lãi suất huy động 12 tháng", value: 4.7, digits: 1, unit: "%", change: -0.8, changeUnit: "điểm %" },
      { label: "Thanh khoản bình quân HOSE", value: 28500, digits: 0, unit: " tỷ đồng", change: 45, changeUnit: "%" },
      { label: "Tài khoản mở mới trong tháng", value: 210000, digits: 0, unit: "", change: 60, changeUnit: "%" },
    ],
    options: ["securities", "staples", "aviation"],
    answer: "securities",
    chain: ["Tiết kiệm kém hấp dẫn", "Dòng tiền chuyển sang cổ phiếu", "Thanh khoản và dư nợ margin tăng", "Phí môi giới, lãi margin của công ty chứng khoán tăng"],
    tag: "Dòng tiền và thanh khoản",
    lesson: "Công ty chứng khoán sống bằng thanh khoản: lãi suất tiền gửi thấp và tài khoản mới tăng là chất xúc tác trực tiếp.",
    notes: {
      staples: "Doanh thu hàng thiết yếu không phụ thuộc thanh khoản thị trường chứng khoán.",
      aviation: "Hàng không đi theo du lịch và giá nhiên liệu, không theo dòng tiền cổ phiếu.",
    },
  },
  {
    id: "dau-tu-cong",
    region: "Việt Nam",
    headline: "Giải ngân đầu tư công tăng 30%, hàng loạt cao tốc khởi công",
    body: "Chính phủ đẩy nhanh các dự án hạ tầng giao thông. Giá thép xây dựng tăng nhờ cầu trong nước.",
    indicators: [
      { label: "Giải ngân đầu tư công 9 tháng", value: 480000, digits: 0, unit: " tỷ đồng", change: 30, changeUnit: "%" },
      { label: "Giá thép xây dựng", value: 15200, digits: 0, unit: " đồng/kg", change: 5, changeUnit: "%" },
      { label: "Sản lượng xi măng tiêu thụ", value: 52, digits: 0, unit: " triệu tấn", change: 8, changeUnit: "%" },
    ],
    options: ["staples", "construction", "aviation"],
    answer: "construction",
    chain: ["Ngân sách giải ngân cho hạ tầng", "Nhà thầu có việc, khối lượng thi công tăng", "Cầu thép, xi măng, đá, nhựa đường tăng", "Doanh thu nhóm xây dựng và vật liệu tăng"],
    tag: "Chính sách tài khóa",
    lesson: "Đầu tư công là chi tiêu của nhà nước: tiền đi thẳng vào nhà thầu và nhà cung cấp vật liệu trước tiên.",
    notes: {
      staples: "Chi tiêu hạ tầng chỉ tác động gián tiếp tới tiêu dùng qua việc làm, chậm hơn nhiều.",
      aviation: "Cao tốc mới còn có thể cạnh tranh với đường bay ngắn.",
    },
  },
];
