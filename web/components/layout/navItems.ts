// Cấu hình menu trang dùng chung cho dock trái (Sidebar), thanh trên cùng (TopNav) và ngăn kéo điện thoại: một nguồn duy
// nhất cho nhóm, nhãn, đường dẫn, icon, trạng thái đang chọn (theo đường dẫn hiện tại, không theo lần bấm) và mục con.
// Thêm mục menu mới: thêm một dòng vào nhóm phù hợp trong `buildNav`, kèm `priority` (số nhỏ giữ trên thanh lâu hơn khi
// màn hẹp, số lớn vào mục Thêm trước).
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartCandlestick,
  ChartLine,
  Compass,
  Funnel,
  GraduationCap,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { MouseEvent } from "react";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { onPaperTabClick } from "@/components/paper/PaperTabShell";
import {
  CONTESTS_HREF, COURSE_HREF, fundamentalHref, isContestPage, isFundamentalPage, isPaperPage, isPortfolioPage, isStocksPage,
  JOURNEY_HREF, MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF, ORDER_BOOK_HREF, PAPER_ASSETS_HREF, PAPER_BOARD_HREF,
  PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, PORTFOLIO_HREF, SCREENER_HREF, STOCKS_HREF, symbolHref, TODAY_HREF,
  WATCHLIST_HREF,
} from "@/lib/market";

/** Trạng thái tài khoản mà menu cần biết (Sidebar tải từ /api/session, /api/subscription, /api/contests). */
export type NavContext = {
  pathname: string;
  /** Chơi thử không cần đăng ký (#88): chỉ Thị trường và Đầu tư giả lập. null: chưa biết */
  trial: boolean | null;
  /** Danh mục, Lọc cổ phiếu, Phân tích cổ phiếu chưa mở cho tài khoản: mục xám "Sắp ra mắt" */
  soonPages: boolean;
  /** Phân tích cổ phiếu mở được (kể cả khi chỉ mở mã DEMO) */
  stocksOpen: boolean;
  showContests: boolean;
  /** Chưa mở bán gói: mục khóa ghi "Sắp ra mắt" thay biểu tượng khóa */
  salesSoon: boolean;
  locked: { portfolio: boolean; screener: boolean };
  /** Sổ lệnh DNSE (#20) trong mục con Danh mục */
  trading: boolean;
  /** Mã của hai mục con Phân tích cổ phiếu */
  stockSymbol: string;
};

export type NavSubItem = { href: string; label: string; active: boolean; onClick?: (e: MouseEvent<HTMLAnchorElement>) => void };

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
  /** Mục con: chỉ hiện ở dock mở rộng và ngăn kéo khi đang ở trang của mục */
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
  const marketTab = (href: string, label: string): NavSubItem => ({ href, label, active: p === href, onClick: (e) => onMarketTabClick(e, href) });
  const paperTab = (href: string, label: string): NavSubItem => ({ href, label, active: p === href, onClick: (e) => onPaperTabClick(e, href) });

  const groups: NavGroup[] = [
    {
      id: "overview",
      label: "Tổng quan",
      items: [
        member && { id: "today", label: "Hôm nay", href: TODAY_HREF, icon: CalendarDays, active: p === TODAY_HREF, status: "open", priority: 1 },
        {
          id: "market", label: "Thị trường", href: MARKET_HREF, icon: ChartLine, active: inMarket, status: "open", priority: 1,
          sub: inMarket ? { label: "Mục con Thị trường", items: [marketTab(MARKET_HREF, "VN-Index"), marketTab(MACRO_VN_HREF, "Vĩ mô Việt Nam"), marketTab(MACRO_WORLD_HREF, "Thế giới")] } : undefined,
        },
      ],
    },
    {
      id: "invest",
      label: "Đầu tư",
      items: [
        member && {
          id: "portfolio", label: "Danh mục", href: PORTFOLIO_HREF, icon: BriefcaseBusiness, active: inPortfolio, priority: 2,
          status: c.soonPages ? "soon" : lockStatus(c.locked.portfolio, c.salesSoon),
          sub: inPortfolio && !c.soonPages ? {
            label: "Mục con Danh mục",
            items: [
              { href: PORTFOLIO_HREF, label: "Nắm giữ", active: p === PORTFOLIO_HREF },
              { href: WATCHLIST_HREF, label: "Theo dõi", active: p === WATCHLIST_HREF },
              ...(c.trading || p === ORDER_BOOK_HREF ? [{ href: ORDER_BOOK_HREF, label: "Sổ lệnh", active: p === ORDER_BOOK_HREF }] : []),
            ],
          } : undefined,
        },
        {
          id: "paper", label: "Đầu tư giả lập", short: "Giả lập", href: PAPER_BOARD_HREF, icon: Wallet, active: inPaper, status: "open", priority: 1,
          sub: inPaper ? {
            label: "Mục con Đầu tư giả lập",
            items: [paperTab(PAPER_BOARD_HREF, "Bảng giá"), paperTab(PAPER_HREF, "Đặt lệnh"), paperTab(PAPER_ORDERS_HREF, "Sổ lệnh"), paperTab(PAPER_ASSETS_HREF, "Tài sản"), paperTab(PAPER_HISTORY_HREF, "Lịch sử")],
          } : undefined,
        },
        c.showContests && { id: "contests", label: "Giải đấu", href: CONTESTS_HREF, icon: Trophy, active: isContestPage(p), status: "open", priority: 5 },
      ],
    },
    {
      id: "analysis",
      label: "Phân tích",
      items: [
        member && {
          id: "screener", label: "Lọc cổ phiếu", short: "Lọc mã", href: SCREENER_HREF, icon: Funnel, active: p === SCREENER_HREF, priority: 3,
          status: c.soonPages ? "soon" : lockStatus(c.locked.screener, c.salesSoon),
        },
        member && {
          id: "stocks", label: "Phân tích cổ phiếu", short: "Phân tích", href: STOCKS_HREF, icon: ChartCandlestick, active: inStocks, priority: 2,
          status: c.stocksOpen ? "open" : "soon",
          sub: inStocks && c.stocksOpen ? {
            label: "Mục con Phân tích cổ phiếu",
            items: [
              { href: fundamentalHref(c.stockSymbol), label: "Phân tích cơ bản", active: inFundamental },
              { href: symbolHref(c.stockSymbol), label: "Phương pháp Wyckoff", active: !inFundamental },
            ],
          } : undefined,
        },
      ],
    },
    {
      id: "learn",
      label: "Kiến thức",
      items: [
        member && { id: "course", label: "Khóa học", href: COURSE_HREF, icon: GraduationCap, active: p.startsWith(COURSE_HREF), status: "open", priority: 4 },
        // Hành trình đầu tư (#95): bản đồ 5 chặng
        member && { id: "journey", label: "Hành trình", href: JOURNEY_HREF, icon: Compass, active: p === JOURNEY_HREF, status: "open", priority: 6 },
      ],
    },
  ].map((g) => ({ ...g, items: g.items.filter((i): i is NavItem => !!i) }));
  return groups.filter((g) => g.items.length > 0);
}

/** Nhãn phụ đọc cho trình đọc màn hình và tooltip theo trạng thái mục. */
export function statusNote(status: NavItem["status"]): string {
  if (status === "soon" || status === "plan-soon") return "Sắp ra mắt";
  if (status === "plan") return "cần gói";
  return "";
}
