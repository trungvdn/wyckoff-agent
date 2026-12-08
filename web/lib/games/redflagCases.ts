// Thám Tử Báo Cáo Tài Chính (#103): 10 hồ sơ doanh nghiệp HƯ CẤU, 5 dạng rủi ro, mỗi dạng 2 biến thể. Tên công ty là tên
// mã hóa, không ứng với doanh nghiệp niêm yết nào; số liệu tỷ đồng theo quý, dựng tay để mỗi hồ sơ có đúng một điểm mù.
// Bằng chứng số liệu trong Bản tin Kiểm toán do `evidenceOf` ở redflag.ts tính từ chính các con số dưới đây, không gõ tay.

/** Chỉ tiêu trên bảng hồ sơ, tỷ đồng mỗi quý. */
export type MetricKey =
  | "revenue" | "grossProfit" | "otherIncome" | "netIncome" | "cfo" | "receivables" | "inventory" | "shortDebt"
  | "currentAssets" | "currentLiabilities" | "fixedAssets";

/** Dạng rủi ro của hồ sơ, quyết định biểu đồ đối chiếu, bằng chứng và bài học. */
export type CaseKind = "fake-profit" | "inventory" | "short-funding" | "margin-decay" | "clean";

/** Phương án khoanh vùng: câu đúng của từng dạng và các câu gây nhiễu dùng chung. */
export type OptionId = CaseKind | "sga" | "idle-cash" | "inventory-short" | "receivable-drop" | "revenue-collapse" | "dividend";

export type Quad = [number, number, number, number];

export type RedFlagCase = {
  id: string;
  /** Số hồ sơ cố định, hiện "Hồ sơ #01" */
  no: number;
  caseTitle: string;
  industry: string;
  /** Một câu bối cảnh cho người chơi */
  brief: string;
  kind: CaseKind;
  /** Giây đếm ngược */
  timeLimit: number;
  /** Chỉ tiêu hiện trên bảng, theo thứ tự; số tỷ đồng của 4 quý */
  data: Partial<Record<MetricKey, Quad>>;
  /** Dòng số liệu đáng chú ý, viền vàng khi dùng kính lúp (hồ sơ sạch: dòng xác nhận sức khỏe, để kính lúp không lộ đáp án) */
  suspectRows: MetricKey[];
  /** Ba phương án nhiễu; phương án đúng là `kind` */
  distractors: [OptionId, OptionId, OptionId];
  /** Lời của Thanh tra Paper2Pro: vì sao đây là điểm mù và bài học cho nhà đầu tư (số liệu cụ thể ở phần bằng chứng) */
  investigationNote: string;
};

export const QUARTERS = ["Q4/2025", "Q1/2026", "Q2/2026", "Q3/2026"] as const;
export const CASE_SECONDS = 45;

export const METRIC_LABEL: Record<MetricKey, string> = {
  revenue: "Doanh thu thuần",
  grossProfit: "Lợi nhuận gộp",
  otherIncome: "Thu nhập khác (bán tài sản)",
  netIncome: "Lợi nhuận sau thuế",
  cfo: "Dòng tiền kinh doanh (CFO)",
  receivables: "Khoản phải thu",
  inventory: "Hàng tồn kho",
  shortDebt: "Nợ vay ngắn hạn",
  currentAssets: "Tài sản ngắn hạn",
  currentLiabilities: "Nợ ngắn hạn",
  fixedAssets: "Tài sản cố định",
};

export const OPTION_TEXT: Record<OptionId, string> = {
  "fake-profit": "Lợi nhuận tăng mạnh nhưng dòng tiền kinh doanh (CFO) âm nặng — nguy cơ doanh thu ảo, bán chịu chưa thu được tiền",
  inventory: "Hàng tồn kho phình to trong khi doanh thu đi ngang — nguy cơ hàng ế, phải trích lập dự phòng giảm giá",
  "short-funding": "Vay ngắn hạn để đầu tư tài sản dài hạn — hệ số thanh toán hiện hành dưới 0,8 lần, áp lực thanh khoản",
  "margin-decay": "Biên lợi nhuận gộp giảm liên tục, lợi nhuận ròng tăng nhờ thu nhập bất thường từ bán tài sản — lợi nhuận không bền vững",
  clean: "Báo cáo sạch — Không có điểm mù rủi ro nghiêm trọng",
  sga: "Chi phí quản lý doanh nghiệp quá cao ăn mòn hết lợi nhuận gộp",
  "idle-cash": "Doanh nghiệp tích trữ quá nhiều tiền mặt nhàn rỗi, không chịu đầu tư",
  "inventory-short": "Hàng tồn kho giảm quá nhanh, nguy cơ thiếu hụt nguồn cung",
  "receivable-drop": "Khoản phải thu giảm mạnh, doanh nghiệp siết bán chịu làm mất khách hàng",
  "revenue-collapse": "Doanh thu sụt giảm mạnh qua 4 quý, doanh nghiệp đang mất thị phần",
  dividend: "Chia cổ tức tiền mặt quá tay làm cạn vốn lưu động",
};

export const CASES: RedFlagCase[] = [
  {
    id: "hoang-hon", no: 1, kind: "fake-profit", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty BĐS Hoàng Hôn", industry: "Bất động sản dân dụng",
    brief: "Lợi nhuận báo cáo tăng bốn quý liền, ban lãnh đạo tự tin công bố kế hoạch năm vượt xa năm trước.",
    data: {
      revenue: [520, 560, 610, 650], netIncome: [30, 48, 80, 120], cfo: [-40, -120, -210, -340],
      receivables: [900, 1150, 1380, 1665], inventory: [2100, 2050, 2000, 1980], shortDebt: [600, 720, 850, 980],
    },
    suspectRows: ["cfo", "receivables"],
    distractors: ["sga", "idle-cash", "inventory-short"],
    investigationNote:
      "Lợi nhuận là con số kế toán, tiền mới là thứ trả được lương và trả nợ. Doanh thu ghi nhận nhưng khách chưa trả tiền nằm ở khoản phải thu; phải thu tăng nhanh hơn doanh thu nhiều quý liền trong khi CFO âm sâu là dấu hiệu bán chịu ồ ạt hoặc doanh thu chưa chắc thu được. Bài học: luôn đặt LNST cạnh CFO cộng dồn nhiều quý.",
  },
  {
    id: "phuong-nam", no: 2, kind: "inventory", timeLimit: CASE_SECONDS,
    caseTitle: "Tập đoàn Thép Phương Nam", industry: "Sản xuất thép xây dựng",
    brief: "Nhà máy chạy hết công suất, kho bãi được thuê thêm hai lần trong năm.",
    data: {
      revenue: [4200, 4150, 4250, 4180], netIncome: [160, 140, 120, 95], cfo: [210, -150, -380, -520],
      receivables: [1800, 1820, 1850, 1830], inventory: [3600, 4700, 5900, 7200], shortDebt: [3200, 4100, 5000, 6100],
    },
    suspectRows: ["inventory", "revenue"],
    distractors: ["inventory-short", "idle-cash", "clean"],
    investigationNote:
      "Sản xuất nhiều mà bán không thêm được thì hàng nằm trong kho, và kho được nuôi bằng nợ vay. Thép là hàng hóa có giá biến động: giá giảm thì doanh nghiệp phải trích lập dự phòng giảm giá hàng tồn kho, lợi nhuận bị kéo xuống một lần. Bài học: so tốc độ tăng của tồn kho với doanh thu, và xem tiền vay ngắn hạn đang chảy vào đâu.",
  },
  {
    id: "gio-bac", no: 3, kind: "short-funding", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Năng lượng Gió Bấc", industry: "Điện gió",
    brief: "Ba dự án điện gió mới khởi công cùng lúc, tiến độ được công bố là vượt kế hoạch.",
    data: {
      revenue: [380, 400, 410, 420], netIncome: [45, 48, 50, 52], cfo: [120, 130, 135, 140],
      shortDebt: [1500, 2600, 3700, 4800], fixedAssets: [5200, 6400, 7600, 8800],
      currentAssets: [2100, 2200, 2250, 2300], currentLiabilities: [2050, 3100, 4200, 5300],
    },
    suspectRows: ["shortDebt", "fixedAssets", "currentLiabilities"],
    distractors: ["fake-profit", "clean", "inventory-short"],
    investigationNote:
      "Nhà máy điện thu hồi vốn trong nhiều năm nhưng tiền xây lại vay kỳ hạn dưới một năm: mỗi lần đáo hạn doanh nghiệp phải xin vay lại. Lợi nhuận và CFO vẫn dương nên báo cáo kết quả kinh doanh trông yên ổn; rủi ro chỉ lộ ra ở bảng cân đối. Bài học: tài sản dài hạn phải đi với nguồn vốn dài hạn, và hệ số thanh toán hiện hành dưới 1 lần là lúc cần đọc kỹ.",
  },
  {
    id: "bien-dong", no: 4, kind: "margin-decay", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Thủy sản Biển Đông", industry: "Chế biến thủy sản xuất khẩu",
    brief: "Lợi nhuận sau thuế lập kỷ lục mới mỗi quý, cổ phiếu được nhắc nhiều trên diễn đàn.",
    data: {
      revenue: [1500, 1520, 1480, 1510], grossProfit: [270, 228, 192, 166], otherIncome: [20, 52, 90, 140],
      netIncome: [95, 110, 128, 150], cfo: [120, 90, 60, 35], receivables: [600, 610, 605, 615], inventory: [900, 920, 910, 930],
    },
    suspectRows: ["grossProfit", "otherIncome"],
    distractors: ["clean", "sga", "fake-profit"],
    investigationNote:
      "Lợi nhuận gộp là sức khỏe của hoạt động cốt lõi: bán hàng xong còn lại bao nhiêu. Biên gộp co lại bốn quý liền nghĩa là giá bán không theo kịp giá vốn. Lợi nhuận ròng vẫn tăng chỉ vì bán tài sản, mà tài sản thì không bán mãi được. Bài học: tách thu nhập bất thường khỏi lợi nhuận trước khi tin vào tăng trưởng.",
  },
  {
    id: "la-xanh", no: 5, kind: "clean", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Dược phẩm Lá Xanh", industry: "Sản xuất dược phẩm",
    brief: "Doanh nghiệp ít xuất hiện trên tin tức, kế hoạch năm đặt mức tăng trưởng vừa phải.",
    data: {
      revenue: [900, 960, 1030, 1110], grossProfit: [360, 394, 433, 477], netIncome: [120, 132, 146, 162],
      cfo: [150, 165, 180, 205], receivables: [300, 305, 310, 318], inventory: [400, 410, 415, 420], shortDebt: [80, 70, 60, 50],
    },
    suspectRows: ["cfo", "grossProfit"],
    distractors: ["fake-profit", "inventory", "short-funding"],
    investigationNote:
      "Không phải hồ sơ nào cũng có án. Doanh thu tăng đều, biên gộp mở rộng, dòng tiền kinh doanh vượt lợi nhuận sau thuế và nợ vay giảm dần: các chỉ tiêu xác nhận lẫn nhau. Bài học: thám tử giỏi không gán tội khi không có bằng chứng; báo cáo sạch vẫn cần đối chiếu định giá trước khi kết luận gì thêm.",
  },
  {
    id: "sao-bang", no: 6, kind: "fake-profit", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Phần mềm Sao Băng", industry: "Phần mềm cho doanh nghiệp",
    brief: "Hợp đồng lớn được ký liên tục, doanh thu và lợi nhuận tăng nhanh nhất ngành.",
    data: {
      revenue: [310, 340, 390, 450], netIncome: [28, 36, 52, 74], cfo: [12, -25, -58, -96],
      receivables: [260, 350, 470, 610], inventory: [15, 16, 15, 17], shortDebt: [80, 110, 150, 190],
    },
    suspectRows: ["cfo", "receivables"],
    distractors: ["clean", "receivable-drop", "revenue-collapse"],
    investigationNote:
      "Công ty phần mềm hầu như không có hàng tồn kho, nên tiền bị kẹt gần như chỉ có thể nằm ở khoản phải thu. Doanh thu ghi nhận theo hợp đồng nhưng khách chậm trả, doanh nghiệp phải vay ngắn hạn để trả lương. Bài học: với doanh nghiệp dịch vụ, CFO âm trong khi lợi nhuận tăng là tín hiệu rất rõ, cần xem chính sách ghi nhận doanh thu.",
  },
  {
    id: "lua-viet", no: 7, kind: "inventory", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Thời trang Lụa Việt", industry: "Bán lẻ thời trang",
    brief: "Chuỗi cửa hàng mở thêm bộ sưu tập mới mỗi tháng để giữ chân khách.",
    data: {
      revenue: [820, 800, 830, 810], netIncome: [62, 58, 55, 49], cfo: [70, 10, -45, -90],
      receivables: [120, 118, 125, 122], inventory: [950, 1180, 1420, 1690], shortDebt: [400, 520, 650, 790],
    },
    suspectRows: ["inventory", "revenue"],
    distractors: ["revenue-collapse", "sga", "receivable-drop"],
    investigationNote:
      "Quần áo lỗi mốt nhanh: hàng tồn qua một mùa thường phải giảm giá sâu mới bán được. Doanh thu không tăng mà kho phình to, tiền vay đổ vào hàng chưa bán, CFO chuyển âm. Bài học: với hàng có vòng đời ngắn, số ngày tồn kho kéo dài là rủi ro lợi nhuận đang chờ ghi nhận.",
  },
  {
    id: "dong-xanh", no: 8, kind: "short-funding", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty KCN Đồng Xanh", industry: "Bất động sản khu công nghiệp",
    brief: "Doanh nghiệp đẩy nhanh giải phóng mặt bằng và xây hạ tầng cho hai khu công nghiệp mới.",
    data: {
      revenue: [260, 280, 270, 300], netIncome: [60, 66, 62, 70], cfo: [90, 85, 95, 100],
      shortDebt: [900, 1400, 1900, 2400], fixedAssets: [3000, 3600, 4300, 5000],
      currentAssets: [1500, 1520, 1560, 1600], currentLiabilities: [1400, 1850, 2300, 2850],
    },
    suspectRows: ["shortDebt", "fixedAssets", "currentLiabilities"],
    distractors: ["revenue-collapse", "idle-cash", "inventory"],
    investigationNote:
      "Hạ tầng khu công nghiệp cho thuê thu tiền trong vài chục năm, nhưng nguồn tiền xây là vay ngắn hạn. Khi ngân hàng siết tín dụng, doanh nghiệp có thể phải bán tài sản giá rẻ hoặc phát hành thêm cổ phiếu. Bài học: đọc kỳ hạn của nợ vay, không chỉ tổng nợ.",
  },
  {
    id: "canh-dieu", no: 9, kind: "margin-decay", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Bao bì Cánh Diều", industry: "Sản xuất bao bì nhựa",
    brief: "Giá hạt nhựa tăng cả năm nhưng lợi nhuận sau thuế vẫn tăng đều đặn.",
    data: {
      revenue: [640, 650, 660, 655], grossProfit: [141, 124, 106, 85], otherIncome: [8, 22, 40, 56],
      netIncome: [52, 58, 63, 68], cfo: [60, 48, 36, 22], receivables: [210, 215, 212, 218], inventory: [300, 305, 310, 300],
    },
    suspectRows: ["grossProfit", "otherIncome"],
    distractors: ["idle-cash", "receivable-drop", "revenue-collapse"],
    investigationNote:
      "Nguyên liệu tăng giá mà doanh nghiệp không chuyển được sang giá bán thì biên gộp co lại. Khoản lãi từ thanh lý máy móc, nhà xưởng che đi sự suy yếu đó, nhưng CFO giảm dần đã tố cáo: tiền từ hoạt động chính ngày càng ít. Bài học: lợi nhuận bền vững phải đến từ lợi nhuận gộp, không từ thu nhập khác.",
  },
  {
    id: "mat-troi-moc", no: 10, kind: "clean", timeLimit: CASE_SECONDS,
    caseTitle: "Công ty Hàng tiêu dùng Mặt Trời Mọc", industry: "Thực phẩm, đồ uống",
    brief: "Sản phẩm quen thuộc, kênh phân phối rộng, giá bán điều chỉnh nhẹ hai lần trong năm.",
    data: {
      revenue: [1200, 1260, 1330, 1400], grossProfit: [384, 410, 439, 476], netIncome: [140, 150, 162, 175],
      cfo: [165, 170, 190, 210], receivables: [250, 255, 260, 262], inventory: [500, 505, 510, 515], shortDebt: [120, 110, 100, 90],
    },
    suspectRows: ["cfo", "grossProfit"],
    distractors: ["margin-decay", "sga", "dividend"],
    investigationNote:
      "Doanh nghiệp tăng giá bán mà doanh thu vẫn tăng, biên gộp vẫn mở rộng: đó là sức mạnh thương hiệu. Tiền thu về nhiều hơn lợi nhuận kế toán, phải thu và tồn kho gần như đứng yên, nợ vay trả dần. Bài học: báo cáo sạch là khi các chỉ tiêu kể cùng một câu chuyện.",
  },
];
