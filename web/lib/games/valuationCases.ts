// Cân Định Giá: Đắt Hay Rẻ? (#103): 8 doanh nghiệp hư cấu, ẩn tên mã, để luyện đọc P/E, P/B, tăng trưởng lợi nhuận và
// ROE so với trung bình ngành. 5 tình huống gốc (bẫy giá trị, GARP, bong bóng, chu kỳ ở đáy, cân bằng) và 3 biến thể
// (ngân hàng, lãi bất thường, hàng tiêu dùng). Số liệu dựng để học, không phải doanh nghiệp thật, không khuyến nghị mua bán.
// PEG trong lời giải do `pegText` (valuation.ts) tính từ chính `metrics` (hoặc `core` khi có lãi bất thường), nên sửa số
// thì lời giải tự đúng theo.

export type Verdict = "UNDERVALUED" | "FAIR" | "OVERVALUED";
export type MetricKey = "pe" | "pb" | "epsGrowth" | "roe";
/** Giá trị của doanh nghiệp và trung bình ngành. P/E, P/B tính bằng lần; tăng trưởng EPS, ROE tính bằng %. */
export type Metric = { value: number; industry: number };

export type ValuationCase = {
  id: string;
  /** Tên ẩn danh hiện cho người chơi */
  companyAlias: string;
  industry: string;
  /** Một câu bối cảnh */
  teaser: string;
  metrics: Record<MetricKey, Metric>;
  /** Dấu hiệu từ báo cáo tài chính, hiện trung tính để người chơi tự cân */
  signals: string[];
  correctVerdict: Verdict;
  /** Nhãn kết luận đúng, hiện ở bảng giải thích */
  verdictLabel: string;
  /** Lời của Cố vấn Paper2Pro: tư duy đầu tư giá trị và PEG */
  mentorExplanation: string;
  /** Bài khóa Phân tích cơ bản để đọc lại */
  lesson: { id: string; title: string };
  /** Lợi nhuận cốt lõi khi EPS báo cáo bị méo bởi khoản bất thường: PEG trong lời giải tính trên số này */
  core?: { pe: number; epsGrowth: number };
};

export const CASE_SECONDS = 60;

const LESSON_PE = { id: "5-3", title: "Bài 5.3 P/E đọc đúng cách" };
const LESSON_PB = { id: "5-2", title: "Bài 5.2 P/B: giá so với giá trị sổ sách" };
const LESSON_PEERS = { id: "5-5", title: "Bài 5.5 So sánh doanh nghiệp cùng ngành" };
const LESSON_QUALITY = { id: "2-5", title: "Bài 2.5 Chất lượng lợi nhuận" };

export const CASES: ValuationCase[] = [
  {
    id: "bay-gia-tri",
    companyAlias: "Mã ẩn #A17 · Cỗ máy thép cũ",
    industry: "Thép xây dựng",
    teaser: "P/E thấp nhất ngành, nhiều diễn đàn gọi là \"hàng rẻ bị bỏ quên\".",
    metrics: {
      pe: { value: 6.5, industry: 14 },
      pb: { value: 0.9, industry: 1.6 },
      epsGrowth: { value: -18, industry: 8 },
      roe: { value: 7, industry: 14 },
    },
    signals: [
      "Doanh thu giảm 3 năm liên tiếp: −9%, −12%, −15%.",
      "Lợi nhuận sau thuế cũng giảm 3 năm liên tiếp.",
      "Nợ vay gấp 2,1 lần vốn chủ sở hữu (ngành 0,9 lần).",
    ],
    correctVerdict: "OVERVALUED",
    verdictLabel: "ĐẮT (Bẫy giá rẻ — Doanh nghiệp đang suy thoái)",
    mentorExplanation:
      "P/E thấp vì giá đã rơi, không phải vì doanh nghiệp đáng giá hơn. EPS còn co lại mỗi năm nên lợi nhuận năm sau nhỏ đi và P/E thật sẽ cao lên. Tăng trưởng âm thì PEG không có nghĩa; nợ vay gấp đôi vốn chủ khiến phần lợi nhuận còn lại dễ bị lãi vay ăn mòn. Rẻ theo con số, đắt so với giá trị đang mất dần.",
    lesson: LESSON_PE,
  },
  {
    id: "garp",
    companyAlias: "Mã ẩn #B03 · Nhà máy phần mềm",
    industry: "Phần mềm và dịch vụ CNTT",
    teaser: "P/E không thấp hơn ngành, nên ít người để ý.",
    metrics: {
      pe: { value: 15, industry: 15 },
      pb: { value: 3.4, industry: 3 },
      epsGrowth: { value: 35, industry: 12 },
      roe: { value: 24, industry: 16 },
    },
    signals: [
      "Lợi nhuận tăng đều 4 năm, không có khoản lãi bất thường.",
      "Dòng tiền kinh doanh dương, xấp xỉ lợi nhuận sau thuế.",
      "Giá trị hợp đồng ký mới năm nay tăng 40%.",
    ],
    correctVerdict: "UNDERVALUED",
    verdictLabel: "RẺ (Món hời tăng trưởng — PEG < 0.5)",
    mentorExplanation:
      "Cùng mức P/E với ngành nhưng lợi nhuận tăng gần gấp ba tốc độ của ngành, ROE lại cao hơn. Trả cùng một giá cho mỗi đồng lợi nhuận mà đồng lợi nhuận đó lớn lên nhanh hơn nhiều: PEG dưới 0,5 là vùng tăng trưởng với giá hợp lý (GARP). Lợi nhuận đi kèm tiền thật nên con số đáng tin.",
    lesson: LESSON_PE,
  },
  {
    id: "bong-bong",
    companyAlias: "Mã ẩn #C88 · Ngôi sao năng lượng mới",
    industry: "Năng lượng tái tạo",
    teaser: "Giá tăng mạnh nhờ câu chuyện dự án lớn sắp triển khai.",
    metrics: {
      pe: { value: 45, industry: 16 },
      pb: { value: 5.2, industry: 1.9 },
      epsGrowth: { value: 6, industry: 10 },
      roe: { value: 8, industry: 12 },
    },
    signals: [
      "Dòng tiền kinh doanh âm 2 năm liên tiếp.",
      "Giá cổ phiếu tăng 180% trong 6 tháng.",
      "Dự án mới chưa ghi nhận đồng doanh thu nào.",
    ],
    correctVerdict: "OVERVALUED",
    verdictLabel: "ĐẮT (Định giá bong bóng — Rủi ro cao)",
    mentorExplanation:
      "Giá gấp 5,2 lần giá trị sổ sách trong khi mỗi đồng vốn chỉ sinh 8 đồng lãi mỗi năm: thị trường đang trả cho câu chuyện, không phải cho kết quả. Lợi nhuận tăng chậm hơn ngành nên PEG rất cao, dòng tiền kinh doanh lại âm. Khi kỳ vọng không thành, định giá kiểu này co lại rất nhanh.",
    lesson: LESSON_PB,
  },
  {
    id: "chu-ky-day",
    companyAlias: "Mã ẩn #D21 · Đội tàu nằm bờ",
    industry: "Vận tải biển",
    teaser: "Ngành chạy theo chu kỳ giá cước; giá cước vừa chạm đáy 10 năm nên P/E vọt lên.",
    metrics: {
      pe: { value: 40, industry: 12 },
      pb: { value: 0.8, industry: 1.3 },
      epsGrowth: { value: -55, industry: -10 },
      roe: { value: 2, industry: 9 },
    },
    signals: [
      "Cả ngành lãi giảm khi giá cước xuống đáy chu kỳ; lợi nhuận năm qua của mã này giảm 55%.",
      "Nợ vay chỉ 0,3 lần vốn chủ, tiền mặt đủ trả toàn bộ nợ ngắn hạn.",
      "Quý gần nhất giá cước tăng lại 20%, lợi nhuận quý dương trở lại.",
    ],
    correctVerdict: "UNDERVALUED",
    verdictLabel: "RẺ (Vùng gom tích lũy chu kỳ)",
    mentorExplanation:
      "Với ngành chu kỳ, P/E cao ở đáy vì lợi nhuận tạm thời teo lại, nên P/E lúc này không nói được nhiều. Thước đo đáng tin hơn là P/B: giá chỉ bằng 0,8 lần giá trị sổ sách của một bảng cân đối sạch, nợ thấp. Lợi nhuận bắt đầu phục hồi theo giá cước: mua dưới giá trị tài sản khi chu kỳ đang ở đáy là vùng tích lũy.",
    lesson: LESSON_PB,
  },
  {
    id: "can-bang",
    companyAlias: "Mã ẩn #E05 · Dòng nước đều",
    industry: "Cấp nước đô thị",
    teaser: "Ít tin tức, giá đi ngang nhiều năm.",
    metrics: {
      pe: { value: 13.5, industry: 13 },
      pb: { value: 1.9, industry: 1.8 },
      epsGrowth: { value: 12, industry: 10 },
      roe: { value: 16, industry: 15 },
    },
    signals: [
      "Cổ tức tiền mặt 8–10% mệnh giá, trả đều 6 năm.",
      "Doanh thu ổn định theo hợp đồng cấp nước dài hạn.",
      "Nợ vay vừa phải, 0,6 lần vốn chủ sở hữu.",
    ],
    correctVerdict: "FAIR",
    verdictLabel: "HỢP LÝ (Phù hợp tích sản dài hạn)",
    mentorExplanation:
      "Mọi chỉ số đều sát trung bình ngành: P/E nhỉnh hơn một chút nhưng tăng trưởng và ROE cũng nhỉnh hơn tương ứng, PEG quanh 1. Không phải món hời, cũng không có gì bị thổi phồng. Doanh nghiệp đều đặn, trả cổ tức tiền mặt hợp với người tích sản lâu dài hơn là người tìm cú tăng nhanh.",
    lesson: LESSON_PEERS,
  },
  {
    id: "ngan-hang",
    companyAlias: "Mã ẩn #F42 · Ngân hàng phù sa",
    industry: "Ngân hàng thương mại",
    teaser: "Ngân hàng tầm trung, giá đứng yên trong khi lợi nhuận tăng đều.",
    metrics: {
      pe: { value: 6, industry: 8 },
      pb: { value: 0.9, industry: 1.4 },
      epsGrowth: { value: 22, industry: 14 },
      roe: { value: 19, industry: 15 },
    },
    signals: [
      "Tỷ lệ nợ xấu 1,1% (ngành 2,0%).",
      "Dự phòng bao phủ 150% nợ xấu.",
      "Lợi nhuận tăng 3 năm liên tiếp, chủ yếu từ cho vay bán lẻ.",
    ],
    correctVerdict: "UNDERVALUED",
    verdictLabel: "RẺ (Chất lượng tốt hơn ngành nhưng giá thấp hơn)",
    mentorExplanation:
      "Với ngân hàng, P/B và ROE đi cặp với nhau. ROE cao hơn ngành nhưng P/B lại dưới 1, tức thị trường định giá thấp hơn giá trị sổ sách một ngân hàng có nợ xấu thấp và dự phòng dày. Lợi nhuận tăng nhanh hơn ngành, PEG thấp: đây là chiết khấu khó giải thích bằng rủi ro.",
    lesson: LESSON_PB,
  },
  {
    id: "lai-bat-thuong",
    companyAlias: "Mã ẩn #G66 · Khu công nghiệp vừa bán vốn",
    industry: "Bất động sản khu công nghiệp",
    teaser: "Lợi nhuận năm qua tăng vọt, P/E bỗng thấp hơn nửa ngành.",
    metrics: {
      pe: { value: 5, industry: 14 },
      pb: { value: 1.1, industry: 1.3 },
      epsGrowth: { value: 120, industry: 8 },
      roe: { value: 21, industry: 11 },
    },
    signals: [
      "70% lợi nhuận năm qua đến từ bán một công ty con (lãi một lần).",
      "Bỏ khoản này, lợi nhuận cốt lõi giảm 15%.",
      "Diện tích đất cho thuê mới năm nay thấp nhất 5 năm.",
    ],
    correctVerdict: "OVERVALUED",
    verdictLabel: "ĐẮT (P/E thấp giả tạo vì lãi một lần)",
    mentorExplanation:
      "EPS bị thổi phồng bởi khoản lãi bán công ty con chỉ có một lần, nên cả P/E, tăng trưởng lẫn ROE đều đẹp giả. Tính trên lợi nhuận cốt lõi, P/E khoảng 17 lần, cao hơn ngành, trong khi phần cốt lõi đang giảm. Luôn hỏi lợi nhuận đến từ đâu trước khi tin vào P/E.",
    lesson: LESSON_QUALITY,
    core: { pe: 17, epsGrowth: -15 },
  },
  {
    id: "tieu-dung",
    companyAlias: "Mã ẩn #H09 · Thương hiệu sữa quen",
    industry: "Sữa và đồ uống",
    teaser: "Doanh nghiệp đầu ngành, thị trường đã bão hòa.",
    metrics: {
      pe: { value: 17, industry: 18 },
      pb: { value: 4.5, industry: 4.2 },
      epsGrowth: { value: 13, industry: 10 },
      roe: { value: 26, industry: 24 },
    },
    signals: [
      "Biên lợi nhuận gộp ổn định 40–42% suốt 5 năm.",
      "Trả cổ tức tiền mặt khoảng 70% lợi nhuận.",
      "Tăng trưởng chủ yếu nhờ tăng giá bán, sản lượng đi ngang.",
    ],
    correctVerdict: "FAIR",
    verdictLabel: "HỢP LÝ (Giá đúng với chất lượng)",
    mentorExplanation:
      "P/B cao nhưng đi kèm ROE rất cao, ngành hàng tiêu dùng thiết yếu vốn được định giá như vậy. P/E sát ngành, tăng trưởng hơn ngành một chút, PEG quanh 1,3. Không rẻ để kỳ vọng cú tăng lớn, cũng không đắt: mua là trả giá công bằng cho một doanh nghiệp bền.",
    lesson: LESSON_PEERS,
  },
];
