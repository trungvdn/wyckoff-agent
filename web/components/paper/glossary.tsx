// Giải thích ngắn các thuật ngữ của Đầu tư giả lập (#85), hiện bằng dấu (?) cạnh nhãn.
import { HelpTip } from "@/components/ui/HelpTip";

export const GLOSSARY = {
  ref: ["Giá tham chiếu", "Giá đóng cửa phiên giao dịch gần nhất. Giá trần và giá sàn của phiên tính từ giá này."],
  ceiling: ["Giá trần", "Giá cao nhất được đặt trong phiên (HOSE +7%, HNX +10%, UPCoM +15% so với tham chiếu). Lệnh cao hơn trần bị từ chối."],
  floor: ["Giá sàn", "Giá thấp nhất được đặt trong phiên (HOSE −7%, HNX −10%, UPCoM −15% so với tham chiếu). Lệnh thấp hơn sàn bị từ chối."],
  kind: ["Loại lệnh", "LO: lệnh giới hạn, chỉ khớp ở giá bạn đặt hoặc tốt hơn. MTL (trước gọi là MP): lệnh thị trường, khớp theo giá đang giao dịch; phần chưa khớp chờ như lệnh LO, cách giá vừa khớp một bước giá. ATO, ATC: khớp ở giá mở cửa, đóng cửa của phiên. MTL, ATO, ATC không cần nhập giá."],
  price: ["Đơn vị giá", "Giá nhập theo nghìn đồng một cổ phiếu, như bảng giá chứng khoán: 20,4 nghĩa là 20.400 đồng."],
  lot: ["Khối lượng", "Số cổ phiếu của lệnh, bội số của 100 (lô chẵn), tối thiểu 100. Nút − và + đổi mỗi lần 100 cổ phiếu."],
  buyingPower: ["Sức mua", "Tiền mặt còn dùng được để đặt lệnh mua, đã trừ tiền phong tỏa cho lệnh chờ và tiền bán chưa về."],
  available: ["Khả dụng", "Số cổ phiếu đã về tài khoản và chưa bị giữ cho lệnh bán khác, nên bán được ngay."],
  pending: ["Chờ về (T+2)", "Cổ phiếu mua khớp phiên T về tài khoản sau 13:00 ngày làm việc thứ hai (T+2); trước đó chưa bán được."],
  lock: ["Phong tỏa", "Tiền (gồm phí) hoặc cổ phiếu bị giữ lại cho lệnh đang chờ khớp. Lệnh khớp hoặc hủy thì phần còn lại được trả lại."],
  avgCost: ["Giá vốn bình quân", "Tổng tiền đã mua (gồm phí mua) chia cho số cổ phiếu đang giữ."],
  realized: ["Lãi lỗ đã chốt", "Tiền lãi hoặc lỗ của phần cổ phiếu đã bán, sau phí mua, phí bán và thuế bán."],
  dayPnl: ["Lãi lỗ trong phiên", "Thay đổi giá trị danh mục trong phiên mới nhất: cổ phiếu giữ từ trước so với giá tham chiếu, cổ phiếu mua trong phiên so với giá khớp mua (gồm phí), cộng tiền bán trong phiên sau phí, thuế. Trong giờ giao dịch theo giá khớp trực tiếp; ngoài giờ theo giá cuối phiên đã lưu hoặc giá đóng cửa. Đứng giá tham chiếu thì 0 đ (0,00%)."],
  marketPrice: ["Giá thị trường", "Giá khớp gần nhất của phiên (ngoài giờ là giá đóng cửa). Màu so với giá tham chiếu: xanh lá tăng, đỏ giảm, vàng đứng giá, tím chạm trần, xanh lơ chạm sàn. Di chuột lên giá để xem tham chiếu, trần, sàn."],
  feeTax: ["Phí và thuế", "Phí giao dịch tính cả khi mua và bán; thuế 0,1% chỉ tính trên giá trị bán."],
  marginPower: ["Sức mua gồm Margin", "Số tiền tối đa một lệnh mua mã rổ VN30 dùng được: tiền khả dụng ÷ (1 − tỷ lệ vay), với Margin 50% là 2 lần. Lệnh chọn Margin chỉ trừ vốn tự có (50% giá trị + phí), 50% còn lại là dư nợ Margin, tính lãi theo ngày và được trả trước bằng tiền bán. Mã ngoài rổ chỉ dùng tiền mặt."],
  reason: ["Lý do vào lệnh", "Ghi lại vì sao bạn đặt lệnh này. Tab Lịch sử tổng hợp lãi lỗ đã chốt theo từng lý do để bạn tự xem lại."],
} as const satisfies Record<string, readonly [string, string]>;

export function Term({ k, className, float }: { k: keyof typeof GLOSSARY; className?: string; float?: boolean }) {
  const [term, text] = GLOSSARY[k];
  return <HelpTip term={term} className={className} float={float}>{text}</HelpTip>;
}
