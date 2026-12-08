// Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất (#103): biến cố vĩ mô và hai kịch bản khủng hoảng lịch sử (2008, 2022).
//
// Mỗi biến cố có cú sốc `shock` lên 3 chỉ số mô phỏng (GDP %, CPI %, tỷ giá % so với đầu ván; tỷ giá dương là VND mất giá)
// và quyết định tối ưu `best`. Cú sốc dựng bằng: phần dư sau khi chọn đúng trừ đi tác động của quyết định tối ưu
// (POLICY ở governor.ts), nên chọn đúng thì chỉ số quay về gần chỗ cũ ở mọi thứ tự biến cố. Đã mô phỏng trên mọi hoán vị
// 6 trong 8 biến cố: chọn tối ưu luôn giữ cả 3 chỉ số trong vùng an toàn; chọn Giữ nguyên suốt 6 quý chỉ khoảng 16% số ván
// đạt danh hiệu (tests: không có, mô phỏng ghi trong docs/games.md#thống-đốc-ngân-hàng).
//
// Thanh chỉ số là mô phỏng thu nhỏ, không phải số thật. Số lịch sử thật chỉ nằm trong `history` của kịch bản khủng hoảng;
// mốc lãi suất 2022–2023 khớp SBV_POLICY_DECISIONS ở wyckoff/macro_sources.py, GDP quý I/2023 khớp GDP_HISTORY. Không nêu
// mã cổ phiếu, chỉ nhóm ngành; không khuyến nghị mua bán.

export type Policy = "up" | "hold" | "cut";
/** Ba chỉ số mô phỏng: GDP (%/năm), CPI (%/năm), tỷ giá (% thay đổi so với đầu ván, dương là VND mất giá) */
export type Macro = { gdp: number; cpi: number; fx: number };

export type GovEvent = {
  id: string;
  /** Nhãn thời gian: "Toàn cầu" / "Việt Nam" ở chế độ ngẫu nhiên, quý lịch sử ở kịch bản khủng hoảng */
  when: string;
  scope: "Việt Nam" | "Toàn cầu";
  title: string;
  /** Một câu bối cảnh trên thẻ biến cố */
  brief: string;
  shock: Macro;
  best: Policy;
  /** Lời Cố vấn Paper2Pro: vì sao quyết định tối ưu đúng */
  lesson: string;
  /** Phản ứng thường gặp của thị trường chứng khoán (nhóm ngành, không mã) */
  market: string;
  /** Chỉ có ở kịch bản khủng hoảng: NHNN đã làm gì thật */
  history?: string;
};

export type CrisisId = "2008" | "2022";
export type Crisis = {
  id: CrisisId;
  name: string;
  period: string;
  tagline: string;
  start: Macro;
  /** Lãi suất điều hành đầu kịch bản, lấy theo mốc thật gần nhất */
  startRate: number;
  rateName: string;
  events: GovEvent[];
  /** Bài học tổng kết và diễn biến VN-Index (làm tròn) */
  outcome: string;
};

/** Chế độ ngẫu nhiên: lấy 6 trong 8 biến cố, ưu tiên biến cố chưa gặp */
export const RANDOM_START: Macro = { gdp: 6.5, cpi: 3.3, fx: 0 };
export const RANDOM_START_RATE = 4.5;

export const EVENTS: GovEvent[] = [
  {
    id: "fed-hike", when: "Toàn cầu", scope: "Toàn cầu", title: "Fed tăng lãi suất mạnh, đồng USD lên giá",
    brief: "Chênh lệch lãi suất USD và VND thu hẹp, vốn ngoại rút ra, giá hàng nhập khẩu tính bằng VND tăng theo.",
    shock: { gdp: 0.6, cpi: 0.8, fx: 2.0 }, best: "up",
    lesson: "Khi Fed tăng lãi suất, giữ lãi suất VND đứng yên làm dòng vốn chảy ra và tỷ giá bị đẩy lên. Tăng lãi suất giữ được sức hấp dẫn của VND và chặn lạm phát nhập khẩu.",
    market: "Khối ngoại thường bán ròng; nhóm ngân hàng, chứng khoán chịu áp lực; doanh nghiệp vay nợ USD lỗ tỷ giá.",
  },
  {
    id: "credit-boom", when: "Việt Nam", scope: "Việt Nam", title: "Tín dụng bất động sản tăng quá nóng",
    brief: "Dư nợ cho vay mua nhà, đất tăng nhanh gấp đôi tăng trưởng kinh tế, giá đất ở nhiều nơi tăng dựng đứng.",
    shock: { gdp: 0.9, cpi: 1.0, fx: 1.5 }, best: "up",
    lesson: "Tín dụng nóng đẩy cả tăng trưởng lẫn lạm phát vượt vùng an toàn. Tăng lãi suất sớm hạ nhiệt trước khi thành bong bóng, đỡ phải phanh gấp về sau.",
    market: "Nhóm bất động sản và ngân hàng nhạy nhất với lãi suất: định giá thường điều chỉnh khi chi phí vốn tăng.",
  },
  {
    id: "export-drop", when: "Việt Nam", scope: "Việt Nam", title: "Đơn hàng xuất khẩu sụt giảm",
    brief: "Thị trường Mỹ, EU giảm nhập khẩu, nhà máy dệt may, gỗ, điện tử cắt ca. Nhập khẩu nguyên liệu cũng giảm theo.",
    shock: { gdp: -0.9, cpi: -0.9, fx: -1.4 }, best: "cut",
    lesson: "Cầu bên ngoài yếu kéo tăng trưởng và lạm phát cùng xuống. Hạ lãi suất kích cầu trong nước, bù phần hụt của xuất khẩu.",
    market: "Nhóm dệt may, thủy sản, gỗ thường phản ánh tin xấu trước; khi lãi suất hạ, nhóm tiêu dùng nội địa được chú ý hơn.",
  },
  {
    id: "supply-shock", when: "Việt Nam", scope: "Việt Nam", title: "Thiên tai làm đứt gãy chuỗi cung ứng",
    brief: "Bão lớn làm nhiều khu công nghiệp ngừng sản xuất hàng tuần, tiêu dùng chững lại.",
    shock: { gdp: -1.0, cpi: -0.5, fx: -1.5 }, best: "cut",
    lesson: "Ưu tiên đỡ tăng trưởng và chấp nhận lạm phát nhích nhẹ: sản xuất phục hồi thì giá cả tự về. Tăng lãi suất lúc này làm doanh nghiệp đã khó càng khó hơn.",
    market: "Nhóm vật liệu xây dựng, hạ tầng thường được chú ý khi bắt đầu tái thiết; nhóm bảo hiểm chịu chi bồi thường.",
  },
  {
    id: "fed-cut", when: "Toàn cầu", scope: "Toàn cầu", title: "Fed bắt đầu chu kỳ hạ lãi suất",
    brief: "USD suy yếu trên toàn cầu, áp lực tỷ giá của các nước mới nổi giảm hẳn.",
    shock: { gdp: -0.6, cpi: -0.8, fx: -2.1 }, best: "cut",
    lesson: "Áp lực tỷ giá giảm mở ra dư địa nới lỏng. Hạ lãi suất hỗ trợ tăng trưởng mà không sợ VND mất giá.",
    market: "Dòng vốn ngoại thường quay lại các thị trường mới nổi; nhóm chứng khoán, bất động sản hưởng lợi khi lãi suất giảm.",
  },
  {
    id: "oil-spike", when: "Toàn cầu", scope: "Toàn cầu", title: "Giá dầu thế giới tăng vọt",
    brief: "Căng thẳng ở Trung Đông đẩy giá dầu Brent tăng mạnh trong một tháng, giá xăng trong nước điều chỉnh tăng.",
    shock: { gdp: -0.4, cpi: 0.6, fx: 0.3 }, best: "hold",
    lesson: "Đây là cú sốc cung: tăng lãi suất không làm giá dầu giảm mà chỉ làm tăng trưởng yếu thêm. Giữ nguyên và theo dõi lạm phát lõi.",
    market: "Nhóm dầu khí thường hưởng lợi; hàng không, vận tải, nhựa chịu áp lực chi phí đầu vào.",
  },
  {
    id: "harvest", when: "Việt Nam", scope: "Việt Nam", title: "Mùa vụ bội thu, giá lương thực giảm",
    brief: "Sản lượng lúa, rau quả tăng mạnh, giá thực phẩm giảm, CPI tháng này thấp hơn dự kiến.",
    shock: { gdp: 0.1, cpi: -0.6, fx: 0 }, best: "hold",
    lesson: "Bẫy quen thuộc: lạm phát giảm vì yếu tố mùa vụ chỉ là tạm thời, không phải lý do để hạ lãi suất. Giữ nguyên chờ số liệu các tháng sau.",
    market: "Nhóm phân bón, xuất khẩu gạo biến động theo giá nông sản; chỉ số chung ít phản ứng với tin tạm thời.",
  },
  {
    id: "fdi-inflow", when: "Việt Nam", scope: "Việt Nam", title: "Kiều hối và FDI đổ về kỷ lục",
    brief: "Vốn FDI giải ngân và kiều hối dịp cuối năm cao nhất nhiều năm, ngoại tệ dồi dào trên thị trường.",
    shock: { gdp: 0.3, cpi: -0.1, fx: -1.2 }, best: "hold",
    lesson: "Ngoại tệ dồi dào là lúc NHNN mua vào để tăng dự trữ, không cần đổi lãi suất. Dự trữ dày là tấm đệm cho lần Fed tăng lãi suất kế tiếp.",
    market: "VND ổn định có lợi cho doanh nghiệp vay nợ USD; nhóm khu công nghiệp được chú ý khi FDI tăng.",
  },
];

export const CRISES: Crisis[] = [
  {
    id: "2008", name: "Khủng hoảng 2008", period: "Q4/2007 → Q1/2009",
    tagline: "Lạm phát phi mã trong nước, rồi khủng hoảng tài chính toàn cầu.",
    start: { gdp: 6.8, cpi: 3.4, fx: 0 }, startRate: 8.25, rateName: "Lãi suất cơ bản",
    outcome: "VN-Index từ khoảng 930 điểm cuối 2007 xuống khoảng 315 điểm cuối 2008, đáy khoảng 235 điểm tháng 2/2009. Thắt chặt đúng lúc kéo lạm phát xuống; nới lỏng nhanh khi khủng hoảng toàn cầu nổ ra giúp tránh suy thoái sâu.",
    events: [
      {
        id: "08-q4-2007", when: "Q4/2007", scope: "Việt Nam", title: "Tín dụng và vốn ngoại tăng nóng",
        brief: "Sau khi gia nhập WTO, vốn ngoại đổ vào, tín dụng tăng rất nhanh, chứng khoán vừa qua đỉnh bong bóng đầu năm 2007.",
        shock: { gdp: 0.9, cpi: 1.1, fx: 1.4 }, best: "up",
        lesson: "Tiền vào nhanh hơn sức hấp thụ của nền kinh tế là mầm mống lạm phát. Siết sớm rẻ hơn siết muộn.",
        market: "Nhóm ngân hàng, chứng khoán, bất động sản tăng nóng nhờ tín dụng dễ dãi, cũng là nhóm giảm sâu nhất khi bị siết.",
        history: "NHNN tăng tỷ lệ dự trữ bắt buộc, siết cho vay đầu tư chứng khoán. VN-Index đã lên đỉnh khoảng 1.170 điểm tháng 3/2007.",
      },
      {
        id: "08-q1-2008", when: "Q1/2008", scope: "Việt Nam", title: "CPI tăng tốc vì giá lương thực, xăng dầu",
        brief: "Giá gạo, thịt, xăng dầu cùng tăng mạnh; lạm phát kỳ vọng của người dân bắt đầu bùng lên.",
        shock: { gdp: 0.9, cpi: 1.1, fx: 2.0 }, best: "up",
        lesson: "Khi lạm phát kỳ vọng đã hình thành, chần chừ sẽ phải trả giá đắt hơn. Phải hút bớt tiền ra khỏi lưu thông.",
        market: "Thanh khoản thị trường chứng khoán co lại nhanh khi ngân hàng thiếu vốn và lãi suất huy động bị đẩy lên.",
        history: "Tháng 3/2008 NHNN bắt các ngân hàng mua 20.300 tỷ đồng tín phiếu bắt buộc, tiếp tục tăng dự trữ bắt buộc.",
      },
      {
        id: "08-q2-2008", when: "Q2/2008", scope: "Việt Nam", title: "Lạm phát vượt 20%, tỷ giá căng thẳng",
        brief: "CPI so cùng kỳ lên trên 20%, nhập siêu lớn, giá USD trên thị trường tự do cao hơn nhiều so với giá niêm yết.",
        shock: { gdp: 0.7, cpi: 0.8, fx: 2.2 }, best: "up",
        lesson: "Lãi suất thực âm sâu khiến người dân rút tiền đồng mua vàng, USD. Tăng lãi suất mạnh để lãi suất thực trở lại dương.",
        market: "Lãi suất huy động có lúc lên gần 20%/năm; cổ phiếu mất sức hút so với gửi tiết kiệm, nhóm bất động sản chịu áp lực bán.",
        history: "NHNN nâng lãi suất cơ bản từ 8,75% lên 12% (5/2008) rồi 14% (6/2008), nới biên độ tỷ giá. CPI so cùng kỳ đạt đỉnh khoảng 28% tháng 8/2008.",
      },
      {
        id: "08-q3-2008", when: "Q3/2008", scope: "Toàn cầu", title: "Lạm phát lên đỉnh, giá dầu bắt đầu hạ",
        brief: "Giá dầu thế giới quay đầu giảm từ đỉnh gần 150 USD/thùng, CPI tháng bắt đầu chậm lại.",
        shock: { gdp: -0.2, cpi: -0.3, fx: 0.2 }, best: "hold",
        lesson: "Chính sách cần thời gian để ngấm. Lạm phát vừa chậm lại thì giữ nguyên, chưa nới vội cũng chưa siết thêm.",
        market: "Thị trường chứng khoán có nhịp hồi ngắn khi lạm phát qua đỉnh, nhưng niềm tin chưa trở lại.",
        history: "NHNN giữ lãi suất cơ bản 14% suốt quý III/2008.",
      },
      {
        id: "08-q4-2008", when: "Q4/2008", scope: "Toàn cầu", title: "Lehman Brothers sụp đổ, xuất khẩu lao dốc",
        brief: "Khủng hoảng tài chính Mỹ lan ra toàn cầu, đơn hàng xuất khẩu của Việt Nam giảm mạnh, doanh nghiệp cắt giảm lao động.",
        shock: { gdp: -0.9, cpi: -1.1, fx: -1.7 }, best: "cut",
        lesson: "Rủi ro đổi chiều: từ lạm phát sang suy thoái. Hạ lãi suất nhanh để giữ dòng vốn cho doanh nghiệp.",
        market: "VN-Index tiếp tục giảm theo chứng khoán thế giới; nhóm xuất khẩu chịu tác động trực tiếp nhất.",
        history: "NHNN hạ lãi suất cơ bản liên tiếp từ 21/10/2008, từ 14% xuống 8,5% vào cuối tháng 12/2008.",
      },
      {
        id: "08-q1-2009", when: "Q1/2009", scope: "Việt Nam", title: "Suy thoái toàn cầu, tăng trưởng chậm lại",
        brief: "Kinh tế thế giới suy thoái, tăng trưởng quý I của Việt Nam thấp nhất trong nhiều năm.",
        shock: { gdp: -0.7, cpi: -0.9, fx: -2.0 }, best: "cut",
        lesson: "Nới lỏng tiền tệ phối hợp với gói kích thích tài khóa giúp nền kinh tế qua đáy sớm hơn.",
        market: "VN-Index tạo đáy khoảng 235 điểm tháng 2/2009 rồi hồi phục mạnh trong năm 2009 khi tiền rẻ quay lại.",
        history: "NHNN hạ lãi suất cơ bản xuống 7% (2/2009); Chính phủ triển khai gói hỗ trợ lãi suất 4% cho vay vốn lưu động.",
      },
    ],
  },
  {
    id: "2022", name: "Khủng hoảng 2022", period: "Q1/2022 → Q2/2023",
    tagline: "Fed tăng lãi suất nhanh nhất 40 năm, thị trường trái phiếu doanh nghiệp đóng băng.",
    start: { gdp: 6.3, cpi: 2.8, fx: 0 }, startRate: 4.0, rateName: "Lãi suất tái cấp vốn",
    outcome: "VN-Index từ khoảng 1.500 điểm đầu 2022 xuống dưới 900 điểm tháng 11/2022. Nhóm bất động sản và chứng khoán chịu ảnh hưởng nặng nhất khi lãi suất và rủi ro trái phiếu cùng tăng; khi NHNN hạ lãi suất từ tháng 3/2023, thị trường hồi phục dần.",
    events: [
      {
        id: "22-q1-2022", when: "Q1/2022", scope: "Toàn cầu", title: "Phục hồi sau Covid, chiến sự Nga–Ukraine đẩy giá dầu",
        brief: "Kinh tế mở cửa trở lại, giá năng lượng và nguyên liệu thế giới tăng mạnh từ cuối tháng 2.",
        shock: { gdp: 0.3, cpi: 0.3, fx: 0.2 }, best: "hold",
        lesson: "Phục hồi còn non, lạm phát trong nước vẫn thấp: ưu tiên giữ nguyên để hỗ trợ phục hồi.",
        market: "Nhóm dầu khí, phân bón, thép tăng mạnh theo giá hàng hóa; thị trường chung dao động quanh vùng đỉnh.",
        history: "NHNN giữ lãi suất tái cấp vốn 4%, mức thấp từ thời Covid, ưu tiên phục hồi kinh tế.",
      },
      {
        id: "22-q2-2022", when: "Q2/2022", scope: "Toàn cầu", title: "Fed tăng 0,75 điểm %, vụ hủy trái phiếu Tân Hoàng Minh",
        brief: "Fed tăng lãi suất mạnh nhất từ 1994, USD lên giá. Trong nước, một đợt phát hành trái phiếu lớn bị hủy, niềm tin trái phiếu doanh nghiệp lung lay.",
        shock: { gdp: -0.1, cpi: 0.1, fx: 0.9 }, best: "hold",
        lesson: "Tỷ giá mới căng nhẹ: dùng dự trữ ngoại hối can thiệp trước, chưa cần tăng lãi suất làm khó phục hồi.",
        market: "Nhóm bất động sản, chứng khoán giảm mạnh khi kênh huy động trái phiếu bị siết; khối ngoại thận trọng hơn.",
        history: "NHNN bán ngoại tệ can thiệp tỷ giá, chưa đổi lãi suất điều hành.",
      },
      {
        id: "22-q3-2022", when: "Q3/2022", scope: "Toàn cầu", title: "Fed tiếp tục tăng, dự trữ ngoại hối giảm",
        brief: "Fed tăng lãi suất liên tiếp, chỉ số USD lên cao nhất 20 năm; dự trữ ngoại hối của Việt Nam giảm sau nhiều tháng bán can thiệp.",
        shock: { gdp: 0.8, cpi: 1.0, fx: 1.4 }, best: "up",
        lesson: "Dự trữ ngoại hối có hạn. Khi không thể bán mãi, phải tăng lãi suất để giữ giá trị VND.",
        market: "Nhóm ngân hàng, chứng khoán chịu áp lực; doanh nghiệp vay nợ USD ghi nhận lỗ tỷ giá.",
        history: "NHNN tăng lãi suất tái cấp vốn từ 4% lên 5% (22/9/2022), mỗi lần tăng 1 điểm %; trò chơi dùng bước 0,5%.",
      },
      {
        id: "22-q4-2022", when: "Q4/2022", scope: "Việt Nam", title: "Sự kiện SCB – Vạn Thịnh Phát, VND mất giá",
        brief: "Người dân xếp hàng rút tiền tại một ngân hàng, thanh khoản hệ thống căng thẳng, lãi suất liên ngân hàng tăng vọt.",
        shock: { gdp: 0.7, cpi: 0.9, fx: 1.6 }, best: "up",
        lesson: "Tỷ giá và niềm tin cùng chao đảo: tiếp tục tăng lãi suất giữ VND, đồng thời bơm thanh khoản cho hệ thống ngân hàng.",
        market: "VN-Index xuống dưới 900 điểm tháng 11/2022; nhóm bất động sản, chứng khoán giảm sâu nhất.",
        history: "NHNN tăng tiếp lên 6% (25/10/2022) và nới biên độ tỷ giá lên ±5% (17/10/2022).",
      },
      {
        id: "22-q1-2023", when: "Q1/2023", scope: "Việt Nam", title: "Tăng trưởng quý I chỉ khoảng 3,4%",
        brief: "Đơn hàng xuất khẩu giảm, doanh nghiệp bất động sản khó đảo nợ trái phiếu; tỷ giá đã hạ nhiệt khi Fed chậm lại.",
        shock: { gdp: -1.1, cpi: -0.8, fx: -1.6 }, best: "cut",
        lesson: "Tỷ giá ổn định trở lại là tín hiệu có dư địa nới lỏng. Hạ lãi suất để cứu tăng trưởng.",
        market: "Thị trường chứng khoán bắt đầu tạo đáy khi lãi suất đổi chiều; nhóm chứng khoán thường phản ứng sớm nhất.",
        history: "NHNN hạ lãi suất tái cấp vốn từ 6% xuống 5,5% (31/3/2023), sau lần hạ lãi suất tái chiết khấu 14/3/2023. GDP quý I/2023 tăng 3,41%.",
      },
      {
        id: "22-q2-2023", when: "Q2/2023", scope: "Việt Nam", title: "Doanh nghiệp khó khăn, tín dụng tăng chậm",
        brief: "Doanh nghiệp thiếu đơn hàng, ngại vay; tín dụng nửa đầu năm tăng thấp so với kế hoạch.",
        shock: { gdp: -0.6, cpi: -1.1, fx: -2.0 }, best: "cut",
        lesson: "Cầu tín dụng yếu thì cần hạ lãi suất tiếp và đủ lâu để doanh nghiệp quay lại vay vốn.",
        market: "Thanh khoản thị trường cải thiện; nhóm bất động sản, chứng khoán hồi phục theo kỳ vọng lãi suất thấp.",
        history: "NHNN hạ tiếp xuống 5% (23/5/2023) và 4,5% (16/6/2023).",
      },
    ],
  },
];
