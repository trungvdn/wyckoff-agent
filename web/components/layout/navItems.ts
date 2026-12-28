// Cấu hình menu trang dùng chung cho dock trái (Sidebar), thanh trên cùng (TopNav) và ngăn kéo điện thoại: một nguồn duy
// nhất cho nhóm, nhãn, đường dẫn, icon, trạng thái đang chọn (theo đường dẫn hiện tại, không theo lần bấm) và mục con.
// Thêm mục menu mới: thêm một dòng vào nhóm phù hợp trong `buildNav`, kèm `priority` (số nhỏ giữ trên thanh lâu hơn khi
// màn hẹp, số lớn vào mục Thêm trước).
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartCandlestick,
  ChartLine,
  Gamepad2,
  GraduationCap,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { MouseEvent } from "react";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { onPaperTabClick } from "@/components/paper/PaperTabShell";
import {
  COMPASS_GAME_HREF, COMPOSITE_GAME_HREF, CONTESTS_HREF, COURSE_HREF, CYCLE_GAME_HREF, VALUATION_GAME_HREF, GOVERNOR_GAME_HREF, SIGNAL_GAME_HREF, GAMES_HREF, isGamePage, DUEL_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, fundamentalHref, isContestPage, isFundamentalPage, isPaperPage, isPortfolioPage, isStocksPage,
  JOURNEY_HREF, MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF, ORDER_BOOK_HREF, OVERVIEW_HREF, HOLDING_HREF, holdingHref, DIVIDEND_HREF, PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_PORTFOLIO_HREF,
  PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, PORTFOLIO_HREF, SCREENER_HREF, STOCKS_HREF, readingHref, TODAY_HREF,
  WATCHLIST_HREF,
} from "@/lib/market";

/** Hôm nay và Danh mục chưa hoàn thiện để ra mắt: ẩn khỏi menu với mọi tài khoản kể cả admin (trang vẫn còn, admin vào bằng
 *  đường dẫn). Đặt false khi hai trang xong. Lọc cổ phiếu đã là mục con của Công cụ. */
const HIDE_UNFINISHED: boolean = true;

/** Trạng thái tài khoản mà menu cần biết (Sidebar tải từ /api/session, /api/subscription, /api/contests). */
export type NavContext = {
  pathname: string;
  /** Chơi thử không cần đăng ký (#88): chỉ Đầu tư giả lập. null: chưa biết */
  trial: boolean | null;
  /** Danh mục, Lọc cổ phiếu, Phân tích cổ phiếu chưa mở cho tài khoản: Danh mục, Lọc cổ phiếu, Hôm nay bị ẩn; Phân tích cổ phiếu xám "Sắp ra mắt" */
  soonPages: boolean;
  /** Phân tích cổ phiếu mở được (kể cả khi chỉ mở mã DEMO) */
  stocksOpen: boolean;
  /** Mục Trò chơi (#103): mọi thành viên, không cho chơi thử */
  showGames: boolean;
  /** Chưa mở bán gói: mục khóa ghi "Sắp ra mắt" thay biểu tượng khóa */
  salesSoon: boolean;
  locked: { portfolio: boolean; screener: boolean };
  /** Sổ lệnh DNSE (#20) trong mục con Danh mục */
  trading: boolean;
  /** Mã của hai mục con Phân tích cổ phiếu */
  stockSymbol: string;
};

export type NavSubItem = { href: string; label: string; active: boolean; /** Vạch ngăn mảnh dưới mục (bảng menu con) */ sepAfter?: boolean; onClick?: (e: MouseEvent<HTMLAnchorElement>) => void };

export type NavItem = {
  id: string;
  label: string;
  /** Nhãn ngắn ở hàng tab hẹp (không bắt buộc) */
  short?: string;
  href: string;
  icon: LucideIcon;
  active: boolean;
  /** "soon": mục chưa mở cho tài khoản, không bấm được. "plan": cần gói. "plan-soon": cần gói, gói chưa mở bán */
  status: "open" | "soon" | "plan" | "plan-soon";
  /** Số nhỏ giữ trên thanh trên cùng lâu hơn khi thiếu chỗ */
  priority: number;
  /** Mục con: luôn có (menu xổ của thanh trên cùng); ngăn kéo điện thoại chỉ hiện khi đang ở trang của mục */
  sub?: { label: string; items: NavSubItem[] };
};

export type NavGroup = { id: string; label: string; items: NavItem[] };

function lockStatus(locked: boolean, salesSoon: boolean): NavItem["status"] {
  if (!locked) return "open";
  return salesSoon ? "plan-soon" : "plan";
}

/** Nhóm menu theo luồng làm việc: Tổng quan → Đầu tư → Phân tích → Kiến thức. Nhóm rỗng (chơi thử) bị bỏ. */
export function buildNav(c: NavContext): NavGroup[] {
  const p = c.pathname;
  const member = !c.trial;
  const inMarket = p === MARKET_HREF || p.startsWith(`${MARKET_HREF}/`);
  const inPortfolio = isPortfolioPage(p);
  const inPaper = isPaperPage(p);
  const inStocks = isStocksPage(p);
  const inFundamental = isFundamentalPage(p);
  const inScreener = p === SCREENER_HREF;
  const inOverview = p === OVERVIEW_HREF;
  const inHolding = p === HOLDING_HREF;
  const inDividend = p === DIVIDEND_HREF;
  const inCourse = p.startsWith(COURSE_HREF);
  const inJourney = p === JOURNEY_HREF || p.startsWith(`${JOURNEY_HREF}/`);
  const marketTab = (href: string, label: string): NavSubItem => ({ href, label, active: p === href, onClick: (e) => onMarketTabClick(e, href) });
  const paperTab = (href: string, label: string): NavSubItem => ({ href, label, active: p === href, onClick: (e) => onPaperTabClick(e, href) });

  const raw: { id: string; label: string; items: (NavItem | false)[] }[] = [
    {
      id: "overview",
      label: "Tổng quan",
      items: [
        member && !HIDE_UNFINISHED && { id: "today", label: "Hôm nay", href: TODAY_HREF, icon: CalendarDays, active: p === TODAY_HREF, status: "open", priority: 1 },
        member && {
          id: "market", label: "Thị trường", href: MARKET_HREF, icon: ChartLine, active: inMarket, status: "open", priority: 1,
          sub: { label: "Mục con Thị trường", items: [marketTab(MARKET_HREF, "VN-Index"), marketTab(MACRO_VN_HREF, "Vĩ mô Việt Nam"), marketTab(MACRO_WORLD_HREF, "Thế giới")] },
        },
      ],
    },
    {
      id: "invest",
      label: "Đầu tư",
      items: [
        member && !HIDE_UNFINISHED && {
          id: "portfolio", label: "Danh mục", href: PORTFOLIO_HREF, icon: BriefcaseBusiness, active: inPortfolio, priority: 2,
          status: lockStatus(c.locked.portfolio, c.salesSoon),
          sub: {
            label: "Mục con Danh mục",
            items: [
              { href: PORTFOLIO_HREF, label: "Nắm giữ", active: p === PORTFOLIO_HREF },
              { href: WATCHLIST_HREF, label: "Theo dõi", active: p === WATCHLIST_HREF },
              ...(c.trading || p === ORDER_BOOK_HREF ? [{ href: ORDER_BOOK_HREF, label: "Sổ lệnh", active: p === ORDER_BOOK_HREF }] : []),
            ],
          },
        },
        {
          id: "paper", label: "Đầu tư giả lập", short: "Giả lập", href: PAPER_BOARD_HREF, icon: Wallet, active: inPaper, status: "open", priority: 1,
          sub: {
            label: "Mục con Đầu tư giả lập",
            items: [paperTab(PAPER_BOARD_HREF, "Bảng giá"), paperTab(PAPER_HREF, "Đặt lệnh"), paperTab(PAPER_PORTFOLIO_HREF, "Danh mục"), paperTab(PAPER_ORDERS_HREF, "Sổ lệnh"), paperTab(PAPER_ASSETS_HREF, "Tài sản"), paperTab(PAPER_HISTORY_HREF, "Lịch sử")],
          },
        },
      ],
    },
    {
      id: "analysis",
      label: "Phân tích",
      items: [
        member && {
          id: "stocks", label: "Công cụ", short: "Công cụ", href: STOCKS_HREF, icon: ChartCandlestick, active: inStocks || inScreener || inOverview || inHolding || inDividend, priority: 2,
          status: c.stocksOpen ? "open" : "soon",
          sub: c.stocksOpen ? {
            label: "Mục con Công cụ",
            items: [
              { href: fundamentalHref(c.stockSymbol), label: "Phân tích cơ bản", active: inStocks && inFundamental },
              { href: readingHref(c.stockSymbol), label: "Phương pháp Wyckoff", active: inStocks && !inFundamental },
              // Toàn cảnh Wyckoff, Lọc cổ phiếu, Thử nắm giữ, Cổ tức hay tiết kiệm: mục con của Công cụ; tài khoản còn "Sắp ra mắt" (proxy.ts chuyển hướng) thì không hiện
              ...(!c.soonPages ? [{ href: OVERVIEW_HREF, label: "Toàn cảnh Wyckoff", active: inOverview }, { href: SCREENER_HREF, label: "Lọc cổ phiếu", active: inScreener }, { href: holdingHref(c.stockSymbol), label: "Thử nắm giữ", active: inHolding }, { href: DIVIDEND_HREF, label: "Cổ tức hay tiết kiệm", active: inDividend }] : []),
            ],
          } : undefined,
        },
      ],
    },
    {
      id: "learn",
      label: "Kiến thức",
      items: [
        // Khóa học (/khoa-hoc*) và Hành trình đầu tư (#95) cùng một mục cha
        member && {
          id: "learn", label: "Kiến thức", href: COURSE_HREF, icon: GraduationCap, active: inCourse || inJourney, status: "open", priority: 4,
          sub: {
            label: "Mục con Kiến thức và Hành trình",
            items: [
              { href: COURSE_HREF, label: "Khóa học", active: inCourse },
              { href: JOURNEY_HREF, label: "Hành trình", active: inJourney },
            ],
          },
        },
      ],
    },
    // Trò chơi (#103, trước là Giải đấu) nằm nhóm riêng ở cuối: ngoài cùng bên phải thanh menu
    {
      id: "games",
      label: "Thử thách",
      items: [
        c.showGames && {
          id: "games", label: "Thử thách", href: GAMES_HREF, icon: Gamepad2, active: isGamePage(p), status: "open", priority: 5,
          sub: {
            label: "Mục con Thử thách",
            items: [
              { href: GAMES_HREF, label: "Sảnh Gieo Hạt", active: p === GAMES_HREF },
              { href: CONTESTS_HREF, label: "Đấu Trí Bảng Điện", active: isContestPage(p), sepAfter: true },
              { href: REPLAY_GAME_HREF, label: "Bắt Nhịp Sóng Wyckoff", active: p === REPLAY_GAME_HREF },
              { href: REDFLAG_GAME_HREF, label: "Thám Tử Báo Cáo Tài Chính", active: p === REDFLAG_GAME_HREF },
              { href: DUEL_GAME_HREF, label: "Đấu Trường Nến Mù", active: p === DUEL_GAME_HREF },
              { href: PULSE_GAME_HREF, label: "Dự Đoán Phiên Mai", active: p === PULSE_GAME_HREF },
              { href: CYCLE_GAME_HREF, label: "Vòng Quay Khủng Hoảng", active: p === CYCLE_GAME_HREF },
              { href: VALUATION_GAME_HREF, label: "Cân Định Giá: Đắt Hay Rẻ?", active: p === VALUATION_GAME_HREF },
              { href: GOVERNOR_GAME_HREF, label: "Thống Đốc Ngân Hàng", active: p === GOVERNOR_GAME_HREF },
              { href: SIGNAL_GAME_HREF, label: "Tín Hiệu Vĩ Mô", active: p === SIGNAL_GAME_HREF },
              { href: COMPOSITE_GAME_HREF, label: "Thám tử Composite Man", active: p === COMPOSITE_GAME_HREF },
              { href: COMPASS_GAME_HREF, label: "La Bàn Dòng Tiền", active: p === COMPASS_GAME_HREF },
            ],
          },
        },
      ],
    },
  ];
  const groups: NavGroup[] = raw.map((g) => ({ ...g, items: g.items.filter((i): i is NavItem => !!i) }));
  return groups.filter((g) => g.items.length > 0);
}

/** Nhãn phụ đọc cho trình đọc màn hình và tooltip theo trạng thái mục. */
export function statusNote(status: NavItem["status"]): string {
  if (status === "soon" || status === "plan-soon") return "Sắp ra mắt";
  if (status === "plan") return "cần gói";
  return "";
}
