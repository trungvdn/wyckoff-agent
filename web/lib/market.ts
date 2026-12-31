// Quy ước dùng chung giữa server và client: mã cổ phiếu, khung thời gian, đường dẫn.
import type { Timeframe } from "./types";

export const SYMBOL_RE = /^[A-Z0-9]{3,10}$/;
export const DEFAULT_SYMBOL = process.env.NEXT_PUBLIC_DEFAULT_SYMBOL || "HPG";
export const TODAY_HREF = "/";
export const MARKET_HREF = "/thi-truong";
export const MACRO_VN_HREF = "/thi-truong/vi-mo";      // vĩ mô Việt Nam (#83)
export const MACRO_WORLD_HREF = "/thi-truong/the-gioi"; // vĩ mô thế giới (#83)
export const PORTFOLIO_HREF = "/danh-muc";
/** Danh sách theo dõi (#43): mục con của Danh mục, cạnh Nắm giữ. */
export const WATCHLIST_HREF = "/danh-muc/theo-doi";
/** Bộ quy tắc bán dùng chung cho nhiều mã (#38): mục con thứ ba của Danh mục. */
export const RULE_SETS_HREF = "/danh-muc/bo-quy-tac";
/** Giả lập mua bán cũ (#60): bỏ khỏi giao diện ở #85, đường dẫn chuyển hướng sang PAPER_HREF. */
export const FORWARD_TEST_HREF = "/danh-muc/kiem-tra-quy-tac-ban";
// Đầu tư giả lập (#85): menu riêng, ba tab; trang Giả lập mua bán cũ chuyển hướng về đây
export const PAPER_HREF = "/dau-tu-gia-lap";
export const PAPER_ORDERS_HREF = "/dau-tu-gia-lap/so-lenh";
export const PAPER_HISTORY_HREF = "/dau-tu-gia-lap/lich-su";
export const PAPER_ASSETS_HREF = "/dau-tu-gia-lap/tai-san";
export const PAPER_PORTFOLIO_HREF = "/dau-tu-gia-lap/danh-muc";
export const PAPER_BOARD_HREF = "/dau-tu-gia-lap/bang-gia";
/** Mã chọn sẵn ở tab Đặt lệnh khi mở từ Bảng giá (`?ma=HPG`). */
export const PAPER_SYMBOL_PARAM = "ma";
/** `?gia=28.85`: giá bấm ở bên mua / bán của Bảng giá, điền sẵn vào ô Giá của Đặt lệnh */
export const PAPER_PRICE_PARAM = "gia";
/** `&quy-tac=1` kèm `?ma=`: mở sẵn hộp thêm quy tắc bán của mã (nút + Thiết lập ở trang Hôm nay) */
export const PAPER_RULE_PARAM = "quy-tac";
/** Tab Đặt lệnh với mã chọn sẵn; `rule` mở luôn hộp thêm quy tắc bán. */
export function paperOrderHref(symbol: string, rule = false): string {
  const q = `${PAPER_SYMBOL_PARAM}=${encodeURIComponent(symbol)}`;
  return `${PAPER_HREF}?${q}${rule ? `&${PAPER_RULE_PARAM}=1` : ""}`;
}
export function isPaperPage(pathname: string): boolean {
  return pathname === PAPER_HREF || pathname.startsWith(`${PAPER_HREF}/`);
}
/** Tài khoản đang xem ở Đầu tư giả lập (#86): `?tai-khoan=<mã giải>`, trống là tài khoản tập luyện. */
export const PAPER_ACCOUNT_PARAM = "tai-khoan";
export function paperHref(href: string, account?: string | null): string {
  return account ? `${href}?${PAPER_ACCOUNT_PARAM}=${encodeURIComponent(account)}` : href;
}
/** Giải đấu đầu tư giả lập (#86): danh sách giải, chi tiết giải, thể lệ. */
export const CONTESTS_HREF = "/giai-dau";
export const AVATAR_HREF = "/giai-dau/nhan-vat";   // nhân vật ở lễ trao giải (#86 bước 7b)
/** Thẻ chia sẻ công khai (#86 bước 6): xem được khi chưa đăng nhập, không có menu */
export const SHARE_HREF = "/chia-se";
export const shareHref = (token: string) => `${SHARE_HREF}/${encodeURIComponent(token)}`;
export const isSharePage = (pathname: string) => pathname.startsWith(`${SHARE_HREF}/`) || pathname.startsWith("/chung-nhan/");
/** Tham số trên link đăng ký từ thẻ chia sẻ, để đếm lượt đăng ký */
export const SHARE_SIGNUP_PARAM = "chia-se";
export const CONTEST_RULES_HREF = "/giai-dau/the-le";
/** Giải nhóm (#102): danh sách, tạo giải, trang giải (sảnh chờ), trang mời theo mã MML-XXXXXX */
export const LEAGUES_HREF = "/giai-dau/nhom";
export const LEAGUE_NEW_HREF = "/giai-dau/nhom/tao";
export const leagueHref = (code: string) => `${LEAGUES_HREF}/${encodeURIComponent(code)}`;
export const leagueInviteHref = (invite: string) => `/giai-dau/vao/${encodeURIComponent(invite)}`;
export const isLeaguePage = (pathname: string) => /^\/giai-dau\/(nhom|vao)(\/|$)/.test(pathname);
export function contestHref(code: string): string {
  return `${CONTESTS_HREF}/${encodeURIComponent(code)}`;
}
/** Lễ trao giải của giải (#86 bước 7c): đếm ngược, Nhắc tôi; hội trường 3D ở bước 7d */
export function ceremonyHref(code: string): string {
  return `${contestHref(code)}/le-trao-giai`;
}
export function isContestPage(pathname: string): boolean {
  return pathname === CONTESTS_HREF || pathname.startsWith(`${CONTESTS_HREF}/`);
}
/** Mục Trò chơi (#103): trang tổng hợp 5 trò chơi; Đấu trí bảng điện là giải đấu ở /giai-dau (giữ đường dẫn cho link mời, thẻ chia sẻ cũ) */
export const GAMES_HREF = "/tro-choi";
export const REPLAY_GAME_HREF = "/tro-choi/bat-nhip-song";   // Bắt Nhịp Sóng Wyckoff
export const REDFLAG_GAME_HREF = "/tro-choi/tham-tu-bctc";    // Thám Tử Báo Cáo Tài Chính
export const CYCLE_GAME_HREF = "/tro-choi/vong-quay-khung-hoang";    // Vòng Quay Khủng Hoảng
export const VALUATION_GAME_HREF = "/tro-choi/can-dinh-gia";    // Cân Định Giá: Đắt Hay Rẻ?
export const GOVERNOR_GAME_HREF = "/tro-choi/thong-doc";    // Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất
export const SIGNAL_GAME_HREF = "/tro-choi/tin-hieu-vi-mo";    // Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên?
export const DUEL_GAME_HREF = "/tro-choi/dau-truong-nen-mu";  // Đấu Trường Nến Mù
export const PULSE_GAME_HREF = "/tro-choi/du-doan-phien-mai";  // Dự Đoán Phiên Mai
export const ORDER_GAME_HREF = "/tro-choi/ban-linh-vao-lenh";  // Thử Thách Bản Lĩnh Vào Lệnh
export const COMPOSITE_GAME_HREF = "/tro-choi/tham-tu-composite-man";  // Thám tử Composite Man
export const COMPASS_GAME_HREF = "/tro-choi/la-ban-dong-tien";  // La Bàn Dòng Tiền
/** Đấu Trường Nến Mù mở từ giải nhóm: lời thách đấu tạo sau trận gửi tới thành viên giải (#103) */
export const duelLeagueHref = (code: string) => `${DUEL_GAME_HREF}?giai=${encodeURIComponent(code)}`;
export function isGamePage(pathname: string): boolean {
  return pathname === GAMES_HREF || pathname.startsWith(`${GAMES_HREF}/`) || isContestPage(pathname);
}
/** Sổ lệnh DNSE (#20): đặt, sửa, hủy lệnh LO; chỉ admin, máy chủ bật WYCKOFF_DNSE_TRADING. */
export const ORDER_BOOK_HREF = "/danh-muc/so-lenh";
/** Trang thuộc Danh mục (/danh-muc và /danh-muc/*): menu trái chỉ mở mục con ở các trang này (#71). */
export function isPortfolioPage(pathname: string): boolean {
  return pathname === PORTFOLIO_HREF || pathname.startsWith(`${PORTFOLIO_HREF}/`);
}
/** Mã lỗi 409 khi Nắm giữ hoặc Theo dõi đã đủ số mã của gói (#43). */
export const LIMIT_CODES = ["portfolio_full", "watchlist_full"];
export const STOCKS_HREF = "/co-phieu";
/** Đoạn cuối đường dẫn của mục con Phân tích cơ bản: `/co-phieu/HPG/co-ban` (mặc định của menu, `/co-phieu` chuyển tới đây).
 *  Mục con Phương pháp Wyckoff là `/co-phieu/HPG`. */
export const FUNDAMENTAL_SEGMENT = "co-ban";
/** Trang Phương pháp Wyckoff mở sẵn hộp Kế hoạch của bạn; tin ở chuông ghi cùng đường dẫn (wyckoff/reading_plans.py). */
export const PLAN_PARAM = "ke-hoach";
export function planHref(symbol: string): string {
  return `${STOCKS_HREF}/${symbol}?${PLAN_PARAM}=1`;
}
/** Trang Phương pháp Wyckoff mở sẵn tab Mẫu hình và lớp vẽ LTSR; tin ở chuông ghi cùng đường dẫn (wyckoff/ltsr/alerts.py). */
export const PATTERN_PARAM = "mau-hinh";
export function patternHref(symbol: string): string {
  return `${STOCKS_HREF}/${symbol}?${PATTERN_PARAM}=1`;
}
/** Trang Phân tích cổ phiếu (cả hai mục con). */
export function isStocksPage(pathname: string): boolean {
  return pathname === STOCKS_HREF || pathname.startsWith(`${STOCKS_HREF}/`);
}
/** Mục con Phân tích cơ bản của Phân tích cổ phiếu. */
export function isFundamentalPage(pathname: string): boolean {
  return isStocksPage(pathname) && pathname.endsWith(`/${FUNDAMENTAL_SEGMENT}`);
}
export function fundamentalHref(symbol: string): string {
  return `${STOCKS_HREF}/${symbol}/${FUNDAMENTAL_SEGMENT}`;
}
/** Nút "Xem trên mã thật" của bài khóa Cơ bản (#100 giai đoạn 2): mở đúng tab (`muc`), cuộn tới hình (`hinh`) và nhớ bài
 *  để quay lại (`tu-bai`). Tab Tổng quan không ghi `muc`. */
export function practiceHref(symbol: string, tab: string, chart: string, lessonId: string): string {
  const q = new URLSearchParams();
  if (tab !== "tong-quan") q.set("muc", tab);
  q.set("hinh", chart);
  q.set("tu-bai", lessonId);
  return `${fundamentalHref(symbol)}?${q}`;
}
export const SCREENER_HREF = "/loc-co-phieu";
/** Toàn cảnh Wyckoff: vị trí mọi mã trong chu kỳ (docs/wyckoff-overview.md) */
export const OVERVIEW_HREF = "/toan-canh-wyckoff";
/** Bảng giai đoạn theo ngành trong Toàn cảnh Wyckoff */
export const SECTOR_STAGES_HREF = `${OVERVIEW_HREF}#nganh`;
/** Thử nắm giữ: mua một mã rồi giữ thì trước đây phải chịu những gì (docs/holding-test.md) */
export const HOLDING_HREF = "/thu-nam-giu";
/** Mở với mã đang xem; mã DEMO quá ngắn để tính nên về mã mặc định của trang. */
export function holdingHref(symbol: string): string {
  return symbol === DEMO_SYMBOL ? HOLDING_HREF : `${HOLDING_HREF}?ma=${symbol}`;
}
/** Mã và thời gian giữ (phiên, HORIZONS của wyckoff/holding_test.py) trong `?ma=&phien=`; thiếu hoặc sai thì mã mặc định, 6 tháng */
export function holdingTarget(ma: string, phien: string): { symbol: string; sessions: number } {
  const symbol = ma.trim().toUpperCase(), sessions = Number(phien);
  return { symbol: SYMBOL_RE.test(symbol) ? symbol : DEFAULT_SYMBOL, sessions: [20, 60, 120, 250, 500].includes(sessions) ? sessions : 120 };
}
/** Cổ tức hay gửi tiết kiệm: cùng số vốn, giữ cổ phiếu nhận cổ tức hay gửi sổ 12 tháng (docs/dividend-deposit.md) */
export const DIVIDEND_HREF = "/co-tuc-tiet-kiem";
/** Trang chưa mở cho người dùng (chỉ admin vào được): menu xám, hơ vào hiện "Sắp ra mắt", proxy chuyển về Bảng giá.
 *  `demoOnly` (phiên báo `analysis_demo_only`): Phân tích cổ phiếu đã mở, chỉ cho mã DEMO, nên không còn là trang khóa. */
export function isSoonPage(pathname: string, demoOnly = false): boolean {
  return [...(demoOnly ? [] : [STOCKS_HREF]), SCREENER_HREF, OVERVIEW_HREF, HOLDING_HREF, DIVIDEND_HREF, PORTFOLIO_HREF].some((href) => pathname === href || pathname.startsWith(`${href}/`));
}
/** Mã dữ liệu tổng hợp, xem được khi Phân tích cổ phiếu chỉ mở mã DEMO (chờ hợp đồng nguồn dữ liệu). */
export const DEMO_SYMBOL = "DEMO";
export const LOGIN_HREF = "/dang-nhap";
export const COURSE_HREF = "/khoa-hoc";
/** Khung hẹp căn giữa của trang Giải đấu: tiêu đề, thông báo và nội dung dùng chung lớp này để thẳng hàng. */
export const NARROW_FRAME = "mx-auto w-full max-w-[1200px]";
/** Khung của trang Giải tháng (/giai-dau), Giải nhóm và một giải nhóm: rộng hơn để biểu đồ và bảng xếp hạng nằm cạnh nhau. */
export const MONTH_FRAME = "mx-auto w-full max-w-[1352px]";
/** Trang Giải tháng (/giai-dau), Giải nhóm (/giai-dau/nhom, /giai-dau/nhom/<mã>) dùng MONTH_FRAME; chi tiết một giải (/giai-dau/<mã>), Tạo giải
 *  nhóm và trang mời (/giai-dau/vao/<mã>) dùng khung hẹp; trang nhân vật, thể lệ, lễ trao giải thì không. */
export function pageFrameClass(pathname: string): string {
  if (pathname === CONTESTS_HREF || (isLeaguePage(pathname) && pathname !== LEAGUE_NEW_HREF && !pathname.startsWith(`${CONTESTS_HREF}/vao/`))) return MONTH_FRAME;
  if (isLeaguePage(pathname)) return NARROW_FRAME;
  const m = /^\/giai-dau(?:\/([^/]+))?$/.exec(pathname);
  return m && m[1] !== "nhan-vat" && m[1] !== "the-le" ? NARROW_FRAME : "";
}
export const JOURNEY_HREF = "/hanh-trinh";   // Hành trình đầu tư (#95)
export const CERT_HREF = "/hanh-trinh/chung-nhan";   // Giấy chứng nhận đầu tư (#104)
export const certExamHref = (level: number) => `${CERT_HREF}/thi/${level}`;
/** Trang xác minh công khai của một chứng nhận (mã QR trên bằng), không cần đăng nhập */
export const CERT_VERIFY_HREF = "/chung-nhan";
export const certVerifyHref = (code: string) => `${CERT_VERIFY_HREF}/${encodeURIComponent(code)}`;
export const NOTIFICATIONS_HREF = "/thong-bao";   // chuông thông báo (docs/notifications.md)
export const GEM_SHOP_HREF = "/cua-hang";    // cửa hàng Ngọc của Hành trình (#95): chưa mở, trang báo sắp ra mắt
/** Mã bài của khóa học: "5-24", hoặc "5-p2" cho bài mở đầu Part II. */
export const LESSON_ID_RE = /^\d+-(\d+|p\d+)$/;

/** Mã khóa học trên URL: "wyckoff". */
export const COURSE_ID_RE = /^[a-z0-9-]{1,40}$/;

export function courseHref(courseId: string): string {
  return `${COURSE_HREF}/${courseId}`;
}

/** Neo của chương ở trang khóa học: `/khoa-hoc/wyckoff#chuong-3` mở sẵn chương 3. */
export const chapterAnchor = (chapter: number) => `chuong-${chapter}`;

export function chapterHref(courseId: string, chapter: number): string {
  return `${courseHref(courseId)}#${chapterAnchor(chapter)}`;
}

export function lessonHref(courseId: string, id: string): string {
  return `${COURSE_HREF}/${courseId}/${id}`;
}

/** Bài tập đánh dấu sự kiện của một khóa (#45). Mã đề: "demo" hoặc 10 ký tự hex. */
export const EXERCISE_ID_RE = /^[a-z0-9-]{1,16}$/;

export function exercisesHref(courseId: string): string {
  return `${COURSE_HREF}/${courseId}/bai-tap`;
}

export function exerciseHref(courseId: string, id: string): string {
  return `${COURSE_HREF}/${courseId}/bai-tap/${id}`;
}

/** Số chương trên URL kiểm tra cuối chương: /khoa-hoc/wyckoff/kiem-tra/1. */
export const CHAPTER_RE = /^[1-9]\d{0,2}$/;

export function chapterQuizHref(courseId: string, chapter: number): string {
  return `${COURSE_HREF}/${courseId}/kiem-tra/${chapter}`;
}

/** Khóa của bài kiểm tra cuối chương trong `progress.quiz` (cạnh mã bài), khớp `chapter_quiz_key` ở server. */
export function chapterQuizKey(chapter: number): string {
  return `chuong-${chapter}`;
}
export const BILLING_HREF = "/goi-dang-ky";
/** Trang Tài khoản (#50): thông tin tài khoản, gói, bảo mật; thông báo ở trang con. */
export const ACCOUNT_HREF = "/tai-khoan";
/** Trang Tài khoản > Bảo mật và phiên đăng nhập: hai lớp (#78), mật khẩu, Google, phiên, điều khoản đã đồng ý. */
export const ACCOUNT_SECURITY_HREF = "/tai-khoan/bao-mat";
/** Trang Bảo mật kèm lời nhắc bật xác thực hai lớp (#78) */
export const MFA_HREF = `${ACCOUNT_SECURITY_HREF}?hai-lop=1`;
export const ACCOUNT_NOTIFY_HREF = "/tai-khoan/thong-bao";
export const ACCOUNT_BROKER_HREF = "/tai-khoan/ket-noi";
export const ACCOUNT_SETTINGS_HREF = "/tai-khoan/cai-dat";   // cài đặt cá nhân (#73)
/** Khung Cài đặt (components/settings/SettingsShell.tsx): Tài khoản và Gói dịch vụ có menu trái riêng, không có thanh menu, tiêu đề
 *  lớn và chân trang của ứng dụng. */
export const isSettingsPage = (pathname: string) =>
  [ACCOUNT_HREF, BILLING_HREF].some((h) => pathname === h || pathname.startsWith(`${h}/`));
/** Trang quản trị (#42): chỉ admin thấy mục này trên menu, API trả 403 với người khác. */
export const ADMIN_HREF = "/quan-tri";
export const ADMIN_LOG_HREF = "/quan-tri/nhat-ky";
export const ADMIN_USERS_HREF = "/quan-tri/nguoi-dung";
export const ADMIN_INVITES_HREF = "/quan-tri/ma-moi";
export const ADMIN_FEEDBACK_HREF = "/quan-tri/gop-y";
export const ADMIN_REVENUE_HREF = "/quan-tri/doanh-thu";
export const ADMIN_AGENT_HREF = "/quan-tri/chi-phi-agent";
export const ADMIN_PAPER_HREF = "/quan-tri/dau-tu-gia-lap";
export const ADMIN_CONTESTS_HREF = "/quan-tri/giai-dau";
/** Khung quản trị (AdminShell) có menu trái riêng: ẩn thanh menu, chân trang, nút Hỗ trợ của ứng dụng. */
export const isAdminPage = (pathname: string) => pathname === ADMIN_HREF || pathname.startsWith(`${ADMIN_HREF}/`);
/** Điều khoản, quyền riêng tư, miễn trừ (#40): xem được khi chưa đăng nhập. */
export const LEGAL_PAGES = [
  { slug: "dieu-khoan", href: "/dieu-khoan", label: "Điều khoản sử dụng" },
  { slug: "quyen-rieng-tu", href: "/quyen-rieng-tu", label: "Quyền riêng tư" },
  { slug: "mien-tru", href: "/mien-tru", label: "Miễn trừ trách nhiệm" },
] as const;
export type LegalSlug = (typeof LEGAL_PAGES)[number]["slug"];
/** Tài khoản (#34): xem được khi chưa đăng nhập. */
export const SIGNUP_HREF = "/dang-ky";
/** Đăng ký bằng Google (#34): FastAPI chuyển tới đây khi email Google chưa có tài khoản; chỉ còn bước đồng ý điều khoản */
export const GOOGLE_SIGNUP_HREF = "/dang-ky/google";
/** Đăng ký bằng Facebook: nhập email, đồng ý điều khoản, rồi xác nhận qua link gửi tới email */
export const FACEBOOK_SIGNUP_HREF = "/dang-ky/facebook";
export const VERIFY_HREF = "/xac-minh-email";
export const FORGOT_HREF = "/quen-mat-khau";
export const RESET_HREF = "/dat-lai-mat-khau";
/** Kích hoạt bằng mã mời (#98): email đã xác minh, dán mã mời tự gửi tới email để vào hệ thống. */
export const ACTIVATE_HREF = "/kich-hoat";
/** Trang tài khoản dùng khi chưa đăng nhập; đã đăng nhập mà mở đăng ký hay quên mật khẩu thì proxy chuyển đi. */
export const ACCOUNT_PAGES = [SIGNUP_HREF, GOOGLE_SIGNUP_HREF, FACEBOOK_SIGNUP_HREF, VERIFY_HREF, FORGOT_HREF, RESET_HREF, ACTIVATE_HREF];
/** Trang đồng ý điều khoản sau khi đăng nhập. */
export const CONSENT_HREF = "/dong-y";
export const isLegalPath = (pathname: string) => LEGAL_PAGES.some((p) => p.href === pathname);
/** Khung một slide để scripts/build_video.py chụp ảnh (#37): không gọi API, dữ liệu do script đẩy vào. */
export const SLIDE_FRAME_HREF = "/khung-slide";
/** Trang Bắt đầu chơi thử không cần đăng ký (#88): nhập tên rồi vào Đầu tư giả lập. */
export const TRIAL_START_HREF = "/bat-dau";
/** Trang giới thiệu công khai: lộ trình học trước khi đầu tư thật; người chưa đăng nhập mở "/" thì tới đây. */
export const INTRO_HREF = "/gioi-thieu";
/** Trang người chơi thử (#88) mở được: Đầu tư giả lập (và thông báo lệnh); trang khác chuyển tới Đăng ký. */
export const isTrialPage = (pathname: string) =>
  isPaperPage(pathname) || pathname === NOTIFICATIONS_HREF;
/** Trang không có menu trái và thanh mã: đăng nhập, đồng ý điều khoản, văn bản pháp lý, khung slide, Bắt đầu, Giới thiệu. */
export const isBarePage = (pathname: string) =>
  pathname === LOGIN_HREF || pathname === CONSENT_HREF || isLegalPath(pathname) || ACCOUNT_PAGES.includes(pathname) || pathname === SLIDE_FRAME_HREF || pathname === TRIAL_START_HREF || pathname === INTRO_HREF || isSharePage(pathname);
/** Sự kiện trên window khi hạn dùng thay đổi (thanh toán xong), để menu trái tải lại hạn dùng. */
export const BILLING_CHANGED_EVENT = "wyckoff:billing-changed";
/** Tên cookie phiên, khớp COOKIE_NAME trong wyckoff/web/auth.py. */
export const SESSION_COOKIE = "wyckoff_session";
/** Cookie phiên chơi thử (#88), khớp COOKIE trong wyckoff/trial.py. */
export const TRIAL_COOKIE = "wyckoff_trial";

/** Đích sau khi đăng nhập: chỉ nhận đường dẫn trong trang, tránh bị dẫn sang trang khác qua ?next=.
 *  Không có `next` hợp lệ thì vào Đầu tư giả lập (Bảng giá) làm trang mặc định. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || next.startsWith(LOGIN_HREF)) return PAPER_BOARD_HREF;
  return next;
}

export function parseTimeframe(raw: string | string[] | undefined): Timeframe {
  return raw === "1W" ? "1W" : "1D";
}

export function normalizeSymbol(raw: string): string {
  return decodeURIComponent(raw).trim().toUpperCase();
}

export function symbolHref(symbol: string, tf: Timeframe = "1D"): string {
  return tf === "1D" ? `/co-phieu/${symbol}` : `/co-phieu/${symbol}?tf=${tf}`;
}

/** Trang Lọc cổ phiếu mở sẵn một bộ lọc đã lưu. */
export function screenerFilterHref(id: number): string {
  return `${SCREENER_HREF}?bo-loc=${id}`;
}

/** Trang cần tràn hết chiều ngang màn hình để thấy đủ thông tin (bảng giá, biểu đồ, bảng lọc, danh mục): Đầu tư giả lập,
 *  Thị trường, Phân tích Wyckoff, Lọc cổ phiếu, Danh mục, Giới thiệu, Sảnh Gieo Hạt (không gồm trang từng trò). Mọi trang khác nằm trong khung 1440px căn giữa (`app-frame`,
 *  FrameRoot đặt `data-frame`). */
export function isWideFramePage(pathname: string): boolean {
  return isPaperPage(pathname) || isPortfolioPage(pathname) || pathname === SCREENER_HREF || pathname === OVERVIEW_HREF || pathname === INTRO_HREF || pathname === GAMES_HREF
    || pathname === MARKET_HREF || pathname.startsWith(`${MARKET_HREF}/`)
    || (isStocksPage(pathname) && !isFundamentalPage(pathname));
}
