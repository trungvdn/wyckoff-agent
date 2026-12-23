// Thông báo quan trọng của từng trang, hiện một dòng giữa thanh menu và tiêu đề trang (components/layout/PageNotice.tsx).
// Không bắt buộc: trang nào không có mục ở đây thì không có dòng này. Người dùng tắt bằng nút X, lựa chọn nhớ trong trình
// duyệt theo `id`. Sửa nội dung thông báo thì đổi `id` (thêm hậu tố -2, -3...) để người đã tắt bản cũ thấy bản mới.
import { CONTESTS_HREF, COURSE_HREF, JOURNEY_HREF, isContestPage, isLeaguePage, isStocksPage } from "@/lib/market";

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Trạng thái tài khoản mà điều kiện hiện thông báo cần biết. */
export type NoticeContext = { pathname: string; demoOnly: boolean };

export type PageNotice = {
  id: string;
  /** Trang và tài khoản nào thì hiện. */
  applies: (c: NoticeContext) => boolean;
  text: string;
  /** `warn`: chữ và viền vàng cho điều cần chú ý hơn; mặc định `info`. */
  tone?: "info" | "warn";
};

/** Thêm thông báo mới vào đây, kèm `id` duy nhất. Dòng đầu tiên khớp thì hiện, mỗi trang tối đa một dòng. */
export const PAGE_NOTICES: PageNotice[] = [
  {
    id: "stocks-demo-only-1",
    applies: (c) => c.demoOnly && isStocksPage(c.pathname),
    text: "Phân tích cổ phiếu hiện chỉ mở mã DEMO (dữ liệu tổng hợp). Các mã thật sẽ mở khi có hợp đồng nguồn dữ liệu.",
    tone: "warn",
  },
  {
    id: "journey-rewards-1",
    // Trang Hành trình ghi câu này ở cuối trang (JourneyView), không nhắc hai lần
    applies: (c) => under(c.pathname, JOURNEY_HREF) && c.pathname !== JOURNEY_HREF,
    text: "XP và Ngọc chỉ để theo dõi tiến độ học, không đổi ra gói dịch vụ hay tiền, và không tính theo lãi lỗ.",
  },
  {
    id: "course-education-1",
    applies: (c) => under(c.pathname, COURSE_HREF),
    text: "Nội dung khóa học chỉ để học phương pháp, không phải khuyến nghị mua bán cổ phiếu.",
  },
  {
    // Giải nhóm (#102): luật do chủ giải đặt, hiện ở trang giải; đứng trước để không nhận thông báo của giải tháng
    id: "leagues-rules-1",
    applies: (c) => isLeaguePage(c.pathname),
    text: "Giải nhóm dùng tài khoản tiền ảo riêng: vốn cố định, không đặt lại vốn, không dùng Margin. Luật xếp hạng do chủ giải chọn, xem ở trang giải.",
  },
  {
    id: "contests-rules-1",
    applies: (c) => isContestPage(c.pathname) || under(c.pathname, CONTESTS_HREF),
    text: "Tài khoản giải đấu tách riêng với tài khoản tập luyện: vốn cố định, không đặt lại vốn, không dùng Margin. Xếp hạng theo ROI, xem chi tiết ở Thể lệ.",
  },
];

export function noticeFor(c: NoticeContext): PageNotice | null {
  return PAGE_NOTICES.find((n) => n.applies(c)) ?? null;
}
