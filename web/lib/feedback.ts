// Hỗ trợ và góp ý (docs/feedback.md): loại góp ý, gợi ý nhập và thang cảm xúc cho SupportWidget.

/** Mã loại khớp CATEGORIES trong wyckoff/feedback.py. */
export type FeedbackCategory = "question" | "idea" | "bug";

export type FeedbackInput = {
  category: FeedbackCategory;
  message: string;
  rating: number | null;
  contact: string | null;
  /** Trang đang mở (chỉ đường dẫn, không gồm tham số) */
  page: string;
  /** Cỡ cửa sổ và giao diện; User-Agent máy chủ tự lấy từ header */
  screen: string;
};

export const FEEDBACK_CATEGORIES: { id: FeedbackCategory; icon: string; label: string; placeholder: string }[] = [
  { id: "question", icon: "❓", label: "Hỏi đáp kiến thức / Sử dụng",
    placeholder: "Bạn đang thắc mắc về chỉ số, thuật ngữ hay cách đặt lệnh giả lập nào?" },
  { id: "idea", icon: "💡", label: "Đề xuất tính năng mới",
    placeholder: "Bạn muốn Paper2Pro có thêm tính năng gì? Nó giúp bạn việc gì?" },
  { id: "bug", icon: "🐛", label: "Báo lỗi giao diện / Dữ liệu",
    placeholder: "Mô tả lỗi bạn gặp phải: đang làm gì, thấy gì, đúng ra phải thế nào?" },
];

/** Thang 1–5, từ Rất tệ tới Rất hài lòng. */
export const FEEDBACK_RATINGS: { value: number; icon: string; label: string }[] = [
  { value: 1, icon: "😞", label: "Rất tệ" },
  { value: 2, icon: "😕", label: "Chưa tốt" },
  { value: 3, icon: "😐", label: "Bình thường" },
  { value: 4, icon: "🙂", label: "Hài lòng" },
  { value: 5, icon: "😍", label: "Rất hài lòng" },
];

/** Khớp MESSAGE_MIN, MESSAGE_MAX, CONTACT_MAX ở máy chủ. */
export const FEEDBACK_MIN = 5;
export const FEEDBACK_MAX = 2000;
export const FEEDBACK_CONTACT_MAX = 200;
