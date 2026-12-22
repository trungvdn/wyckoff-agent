// Câu chữ cố định của Hồ sơ Wyckoff (docs/wyckoff-reading.md): câu hỏi từng bước, cách đọc, vai Composite Man.
import type { Lean, StepId } from "@/lib/reading";

export const LEAN_LABEL: Record<Lean, string> = { [-1]: "Nghiêng về cung", 0: "Chưa rõ", 1: "Nghiêng về cầu" };
export const LEAN_TONE: Record<Lean, string> = { [-1]: "text-neg", 0: "text-event", 1: "text-pos" };

/** Câu hỏi và cách đọc của từng bước; `{ma}` thay bằng mã đang xem */
export const STEP_TEXT: Record<StepId, { question: string; how: string }> = {
  context: {
    question: "Thị trường chung và {ma} đang ở đâu trong chu kỳ?",
    how: "Xem chỉ số chung trước, rồi xem mã đã qua những nền nào và thoát hướng nào. Hai nền giống hệt nhau có ý nghĩa ngược nhau nếu xu hướng trước đó khác nhau.",
  },
  structure: {
    question: "Giá đã đi qua những bài kiểm tra nào?",
    how: "Mỗi sự kiện là một câu hỏi thị trường phải trả lời. Bấm từng dòng để đọc câu trả lời và xem vị trí trên biểu đồ.",
  },
  supply: {
    question: "Bên mua hay bên bán đang tốn ít sức hơn?",
    how: "So khối lượng với quãng đường giá đi được ở từng sóng. Bên thắng là bên đi xa hơn với ít khối lượng hơn.",
  },
  effort: {
    question: "Nến này bỏ ra bao nhiêu sức, đi được bao xa?",
    how: "Chọn một nến trên biểu đồ. Đọc khối lượng, biên độ, vị trí đóng cửa, rồi xem các nến sau trả lời.",
  },
  composite: {
    question: "Nếu bạn điều hành một quỹ lớn ở {ma}, bạn đang cần gì?",
    how: "Composite Man là mô hình tư duy, không phải một người có thật. Đừng đoán họ là ai, hãy hỏi dấu vết có khớp với mục tiêu không.",
  },
  decision: {
    question: "Với bằng chứng này, bạn chọn gì?",
    how: "Tin cậy càng thấp, phần vốn đưa vào càng nhỏ. Đứng ngoài cũng là một quyết định.",
  },
};

export const ROLES = [
  { id: "buying" as const, label: "Vai đang gom", need: "thêm hàng mà không đẩy giá lên.", fear: "giá tăng khi chưa mua đủ, và cung còn nhiều hơn mình tưởng.",
    phases: [["A", "Xem cung đã yếu chưa", "Sợ hãi"], ["B", "Gom, sợ giá tăng sớm", "Chán nản"], ["C", "Kiểm tra cung cuối", "Hoảng loạn"], ["D", "Chuẩn bị đẩy giá", "Nghi ngờ"], ["E", "Quản lý xu hướng", "Hưng phấn"]] },
  { id: "selling" as const, label: "Vai đang xả", need: "bán lượng hàng lớn mà giá không sập.", fear: "người mua cạn trước khi bán xong.",
    phases: [["A", "Nghi ngờ đà tăng", "Lạc quan"], ["B", "Bán dần, giữ giá", "Chờ tăng tiếp"], ["C", "Thử xem cầu còn không", "Sợ lỡ sóng"], ["D", "Bán nốt", "Mua khi giảm"], ["E", "Đã rời đi", "Hy vọng"]] },
];

export const SELF_CHECK = [
  "Điều gì sẽ chứng minh tôi sai, và tôi làm gì khi đó?",
  "Tôi muốn mua vì bằng chứng, hay vì sợ lỡ?",
  "Nếu mất hết phần rủi ro này, tôi có vẫn ổn không?",
];

/** Mã chỉ số -> tên quen gọi */
export const indexName = (code: string | null) => (code === "VNINDEX" || !code ? "VN-Index" : code === "HNXINDEX" ? "HNX-Index" : code === "UPCOMINDEX" ? "UPCoM-Index" : code);
