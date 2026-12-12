// Dữ liệu minh họa của trang giới thiệu /gioi-thieu: chỉ để khách hình dung giao diện, không gọi API, không phải giá thật
// hay khuyến nghị. Mọi khung hiển thị số này đều ghi rõ "Số liệu minh họa". Phí, thuế, T+2 lấy đúng mặc định của
// config/paper.yaml (fee_pct 0,15; sell_tax_pct 0,1; settle_days 2, settle_time 13:00) để phép tính thử khớp với app.
import type { PaperPriceState } from "@/lib/types";
import {
  CERT_HREF, CONTESTS_HREF, GAMES_HREF, JOURNEY_HREF, LEAGUES_HREF, LOGIN_HREF, MARKET_HREF, PAPER_BOARD_HREF,
  PORTFOLIO_HREF, SCREENER_HREF, SIGNUP_HREF, STOCKS_HREF, TODAY_HREF, TRIAL_START_HREF, courseHref, fundamentalHref,
} from "@/lib/market";
import type { SessionInfo } from "@/lib/types";

export const DEMO_FEE_PCT = 0.15;
export const DEMO_TAX_PCT = 0.1;
export const DEMO_CAPITAL = 100_000_000;
export const DEMO_SETTLE = "T+2, 13:00";

/** Dòng bảng giá minh họa: giá nghìn đồng, trần/sàn theo biên độ HOSE 7% và bước giá đã làm tròn sẵn. */
export interface DemoQuote {
  symbol: string;
  name: string;
  ref: number;
  ceiling: number;
  floor: number;
  price: number;
  /** % so với tham chiếu, tính sẵn từ giá trên */
  pct: number;
  state: PaperPriceState;
  /** Thẻ phân tích đa chiều minh họa của mã: điểm sức khỏe BCTC (0–100), pha và sự kiện Wyckoff, độ tin cậy (%), một câu
   *  diễn giải kiểu Agent. Chỉ mô tả trạng thái, không khuyến nghị. */
  view: { health: number; phase: string; event: string; confidence: number; note: string };
}

export const DEMO_QUOTES: DemoQuote[] = [
  { symbol: "FPT", name: "Tập đoàn FPT", ref: 128, ceiling: 136.9, floor: 119.1, price: 131.5, pct: 2.73, state: "up",
    view: { health: 82, phase: "Pha D", event: "SOS", confidence: 76, note: "Giá vượt kháng cự của range, khối lượng tăng; chờ LPS để xác nhận." } },
  { symbol: "VCB", name: "Vietcombank", ref: 92, ceiling: 98.4, floor: 85.6, price: 92, pct: 0, state: "ref",
    view: { health: 74, phase: "Pha B", event: "ST", confidence: 62, note: "Giá đi ngang trong range, các nhịp kiểm tra có khối lượng giảm dần." } },
  { symbol: "HPG", name: "Hòa Phát", ref: 26.5, ceiling: 28.35, floor: 24.65, price: 28.35, pct: 6.98, state: "ceiling",
    view: { health: 78, phase: "Pha C", event: "Spring", confidence: 84, note: "Cấu trúc tích lũy gần hoàn tất; phiên kiểm tra khối lượng thấp đã giữ được hỗ trợ." } },
  { symbol: "MWG", name: "Thế Giới Di Động", ref: 61.2, ceiling: 65.4, floor: 57, price: 59.8, pct: -2.29, state: "down",
    view: { health: 59, phase: "Pha A", event: "SC", confidence: 55, note: "Giảm mạnh kèm khối lượng cao, có thể là SC; chưa đủ phiên xác nhận." } },
];

export interface Cta { href: string; label: string }

export interface LandingCtas {
  /** Nút chính ở phần đầu và dải cuối */
  main: Cta;
  /** Dòng chữ nhỏ ngay dưới nút chính */
  micro: string;
  /** Nút trên thanh điều hướng; `short` cho màn hẹp */
  nav: Cta & { short: string };
  authenticated: boolean;
}

/**
 * Nút theo phiên: đã đăng nhập thì vào thẳng Đầu tư giả lập; khách thì chơi thử không cần đăng ký khi máy chủ bật
 * (`WYCKOFF_TRIAL=1`), không thì đăng ký (hoặc đăng nhập khi tắt đăng ký). API lỗi (`session` null) coi như tắt đăng ký.
 */
export function landingCtas(session: SessionInfo | null): LandingCtas {
  if (session?.authenticated) {
    return {
      main: { href: PAPER_BOARD_HREF, label: "Vào Đầu tư giả lập" },
      micro: "Tài khoản vốn ảo của bạn đang chờ",
      nav: { href: JOURNEY_HREF, label: "Vào ứng dụng", short: "Vào" },
      authenticated: true,
    };
  }
  if (session?.trial_enabled) {
    return {
      main: { href: TRIAL_START_HREF, label: "Giao dịch vốn ảo ngay" },
      micro: "Miễn phí 100% · Không cần tạo tài khoản",
      // Đầu tư giả lập: khách chưa có phiên chơi thử được proxy.ts chuyển qua /bat-dau để đặt tên rồi vào Bảng giá
      nav: { href: PAPER_BOARD_HREF, label: "Chơi thử miễn phí", short: "Chơi thử" },
      authenticated: false,
    };
  }
  if (session != null && session.signup !== "off") {
    return {
      main: { href: SIGNUP_HREF, label: "Mở tài khoản vốn ảo miễn phí" },
      micro: "Miễn phí 100% · Không cần thẻ thanh toán",
      nav: { href: SIGNUP_HREF, label: "Đăng ký miễn phí", short: "Đăng ký" },
      authenticated: false,
    };
  }
  return {
    main: { href: LOGIN_HREF, label: "Đăng nhập để bắt đầu" },
    micro: "Miễn phí 100% · Không cần thẻ thanh toán",
    nav: { href: LOGIN_HREF, label: "Đăng nhập", short: "Đăng nhập" },
    authenticated: false,
  };
}

/** Liên kết chân trang theo 6 nhóm của menu ứng dụng. */
export const FOOTER_GROUPS: { title: string; links: [string, string][] }[] = [
  { title: "Tổng quan", links: [[TODAY_HREF, "Hôm nay"], [MARKET_HREF, "Thị trường"]] },
  { title: "Phân tích", links: [[`${STOCKS_HREF}/DEMO`, "Phương pháp Wyckoff"], [fundamentalHref("DEMO"), "Phân tích cơ bản"], [SCREENER_HREF, "Lọc cổ phiếu"]] },
  { title: "Đầu tư giả lập", links: [[PAPER_BOARD_HREF, "Bảng giá"], [TRIAL_START_HREF, "Chơi thử"]] },
  { title: "Danh mục", links: [[PORTFOLIO_HREF, "Nắm giữ và cảnh báo"]] },
  { title: "Kiến thức", links: [[courseHref("nhap-mon"), "Khóa Nhập môn"], [courseHref("co-ban"), "Phân tích cơ bản"], [courseHref("wyckoff"), "Khóa Wyckoff"], [JOURNEY_HREF, "Hành trình đầu tư"], [CERT_HREF, "Chứng nhận"]] },
  { title: "Thử thách", links: [[GAMES_HREF, "Sảnh Gieo Hạt"], [CONTESTS_HREF, "Giải đấu"], [LEAGUES_HREF, "Giải nhóm"]] },
];
