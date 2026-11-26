// Giải thích ngắn các thuật ngữ của Đầu tư giả lập (#85), hiện bằng dấu (?) cạnh nhãn.
import { HelpTip } from "@/components/ui/HelpTip";

export const GLOSSARY = {
  ref: ["Giá tham chiếu", "Giá đóng cửa phiên giao dịch gần nhất. Giá trần và giá sàn của phiên tính từ giá này."],
  ceiling: ["Giá trần", "Giá cao nhất được đặt trong phiên (HOSE +7%, HNX +10%, UPCoM +15% so với tham chiếu). Lệnh cao hơn trần bị từ chối."],
  floor: ["Giá sàn", "Giá thấp nhất được đặt trong phiên (HOSE −7%, HNX −10%, UPCoM −15% so với tham chiếu). Lệnh thấp hơn sàn bị từ chối."],
  kind: ["Loại lệnh", "LO: lệnh giới hạn, chỉ khớp ở giá bạn đặt hoặc tốt hơn. ATO, ATC: khớp ở giá mở cửa, đóng cửa của phiên, không cần nhập giá."],
  price: ["Đơn vị giá", "Giá nhập theo nghìn đồng một cổ phiếu, như bảng giá chứng khoán: 20,4 nghĩa là 20.400 đồng."],
  lot: ["Lô 100", "Khối lượng mỗi lệnh phải là bội số của 100 cổ phiếu (lô chẵn)."],
  buyingPower: ["Sức mua", "Tiền mặt còn dùng được để đặt lệnh mua, đã trừ tiền phong tỏa cho lệnh chờ và tiền bán chưa về."],
  available: ["Khả dụng", "Số cổ phiếu đã về tài khoản và chưa bị giữ cho lệnh bán khác, nên bán được ngay."],
  pending: ["Chờ về (T+2)", "Cổ phiếu mua khớp phiên T về tài khoản sau 13:00 ngày làm việc thứ hai (T+2); trước đó chưa bán được."],
  lock: ["Phong tỏa", "Tiền (gồm phí) hoặc cổ phiếu bị giữ lại cho lệnh đang chờ khớp. Lệnh khớp hoặc hủy thì phần còn lại được trả lại."],
  avgCost: ["Giá vốn bình quân", "Tổng tiền đã mua (gồm phí mua) chia cho số cổ phiếu đang giữ."],
  realized: ["Lãi lỗ đã chốt", "Tiền lãi hoặc lỗ của phần cổ phiếu đã bán, sau phí mua, phí bán và thuế bán."],
  dayPnl: ["Lãi lỗ trong phiên", "Thay đổi giá trị danh mục hôm nay: cổ phiếu giữ từ trước so với giá tham chiếu, cổ phiếu mua hôm nay so với giá khớp mua (gồm phí), cộng tiền bán hôm nay sau phí, thuế. Theo giá khớp trực tiếp; thiếu giá trực tiếp thì hiện —."],
  feeTax: ["Phí và thuế", "Phí giao dịch tính cả khi mua và bán; thuế 0,1% chỉ tính trên giá trị bán."],
  reason: ["Lý do vào lệnh", "Ghi lại vì sao bạn đặt lệnh này. Tab Lịch sử tổng hợp lãi lỗ đã chốt theo từng lý do để bạn tự xem lại."],
} as const satisfies Record<string, readonly [string, string]>;

export function Term({ k, className }: { k: keyof typeof GLOSSARY; className?: string }) {
  const [term, text] = GLOSSARY[k];
  return <HelpTip term={term} className={className}>{text}</HelpTip>;
}
