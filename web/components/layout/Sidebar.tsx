"use client";

import { QuickSearch } from "@/components/search/QuickSearch";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { LockIcon } from "@/components/billing/PlanRequired";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { onPaperTabClick } from "@/components/paper/PaperTabShell";
import { SidebarRealAccount } from "@/components/referral/RealAccountEntry";
import { TrialAuthLinks } from "@/components/trial/TrialBar";
import { cx } from "@/components/ui/Card";
import { getContests, getSession, getSubscription } from "@/lib/api";
import { isDockCollapsed, setDockCollapsed, subscribeDock } from "@/lib/dock";
import { useDnseTradingEnabled } from "@/lib/dnseTrading";
import type { SubscriptionWithAccess } from "@/lib/types";
import { SLIDE_EASE, useSlidingIndicator } from "@/lib/useSlidingIndicator";
import { BILLING_CHANGED_EVENT, CONTESTS_HREF, COURSE_HREF, isBarePage, isContestPage, isPaperPage, isPortfolioPage, MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF, ORDER_BOOK_HREF, PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, PORTFOLIO_HREF, SCREENER_HREF, SIGNUP_HREF, STOCKS_HREF, TODAY_HREF, WATCHLIST_HREF } from "@/lib/market";

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** Đường cong chung cho dock: khối sáng trượt, độ rộng khi thu gọn / mở rộng */
const EASE = SLIDE_EASE;

/** Nhãn nổi bên phải icon khi dock thu gọn (hover hoặc focus bàn phím). Chỉ để nhìn: tên mục vẫn nằm trong link (sr-only). */
function DockTip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 translate-x-1 rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-fg opacity-0 shadow-xl transition duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 xl:dock-collapsed:block"
    >
      {children}
    </span>
  );
}

/** `subOpen`: mục đang chọn có hàng mục con hiện bên dưới (dock mở rộng): chỉ mục con được nhấn, mục cha chỉ đậm chữ. */
function NavItem({ href, active, icon, label, locked = false, subOpen = false, children }: { href: string; active: boolean; icon: ReactNode; label: string; locked?: boolean; subOpen?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      data-nav-active={active ? "" : undefined}
      className={cx(
        "group relative z-10 flex h-11 items-center justify-center gap-2 rounded-xl px-1 xl:border text-[13px] whitespace-nowrap max-[359px]:px-0 max-[359px]:text-xs transition-colors sm:px-3 sm:text-sm xl:justify-start xl:gap-3 xl:dock-collapsed:justify-center xl:dock-collapsed:px-0",
        // Nền mục đang chọn do khối sáng trượt (ActivePill) vẽ; trước khi khối sáng đo xong (lần vẽ đầu) thì tự tô
        active
          ? "border-pos/30 bg-pos/15 font-semibold text-pos-hover in-data-[pill=on]:border-transparent in-data-[pill=on]:bg-transparent"
          : "border-transparent font-medium text-fg-2 hover:bg-raised/60 hover:text-fg",
        active && subOpen && "xl:dock-expanded:border-transparent xl:dock-expanded:bg-transparent xl:dock-expanded:text-fg",
      )}
    >
      <span className="flex max-sm:hidden">{icon}</span>
      <span className="xl:dock-collapsed:sr-only">{children}</span>
      {locked && (
        <>
          <LockIcon className="max-[399px]:hidden xl:dock-collapsed:absolute xl:dock-collapsed:top-1 xl:dock-collapsed:right-1" size={10} />
          <span className="sr-only">(cần gói dịch vụ)</span>
        </>
      )}
      <DockTip>{label}{locked ? " · cần gói" : ""}</DockTip>
    </Link>
  );
}

/** Mục con của Danh mục (#43): chỉ hiện ở cột trái (từ 1280px) và chỉ khi đang ở trang /danh-muc/* (#71); màn hẹp dùng hàng tab đầu trang Danh mục. */
function SubItem({ href, active, onClick, children }: { href: string; active: boolean; onClick?: (e: MouseEvent<HTMLAnchorElement>) => void; children: ReactNode }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex h-9 items-center rounded-lg border-l-2 pl-3 text-sm transition-colors",
        active ? "border-pos font-semibold text-pos-hover" : "border-line font-medium text-muted hover:text-fg",
      )}
    >
      {children}
    </Link>
  );
}

/** Menu trang: từ 1280px là dock kính nổi bên trái (mở rộng w-60 hoặc thu gọn w-16 chỉ còn icon, nút cạnh logo),
 *  dưới mức đó thành logo và hàng tab ở đầu trang (điện thoại: hai hàng bốn tab).
 *  Tài khoản, gói, thông báo, Quản trị và Đăng xuất nằm trong thẻ tài khoản (#50): đáy dock, hoặc nút tròn cạnh logo khi màn hẹp. */
export function Sidebar() {
  const pathname = usePathname();
  const { symbol } = useParams<{ symbol?: string }>();
  // Nút Đăng xuất chỉ hiện khi máy chủ bật đăng nhập
  const [canLogout, setCanLogout] = useState(false);
  const [login, setLogin] = useState<string | null>(null);
  // Mục Quản trị: admin, hoặc máy chủ chưa bật đăng nhập (chỉ chạy trên máy này); API vẫn tự kiểm quyền
  const [isAdmin, setIsAdmin] = useState(false);
  // Chơi thử không cần đăng ký (#88): chỉ có Thị trường, Đầu tư giả lập và nút Đăng ký. null: chưa biết
  const [trial, setTrial] = useState<boolean | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    getSession(ctrl.signal).then((s) => {
      setCanLogout(s.enabled && s.authenticated);
      setLogin(s.enabled ? (s.email ?? s.username) : null);
      setIsAdmin(!s.enabled || s.role === "admin");
      setTrial(!s.authenticated && s.trial != null);
    }).catch(() => {});
    return () => ctrl.abort();
  }, []);
  // Dock thu gọn: CSS đọc <html data-dock> (đặt trước khi vẽ), state này chỉ cho nhãn và aria-expanded của nút
  const collapsed = useSyncExternalStore(subscribeDock, isDockCollapsed, () => false);
  const toggleDock = () => setDockCollapsed(!collapsed);
  // Hạn dùng của gói (#35): tải khi mở trang và khi trang Gói dịch vụ báo vừa thanh toán xong
  const [sub, setSub] = useState<SubscriptionWithAccess | null>(null);
  // Mục cần gói mà gói hiện tại chưa mở (#36): hiện biểu tượng khóa nhỏ. Danh mục luôn mở (#43: bản miễn phí giữ được 1 mã)
  const locked = (f: "screener") => sub != null && !sub.access.features[f];
  useEffect(() => {
    if (isBarePage(pathname) || trial !== false) return; // người chơi thử không có gói
    const ctrl = new AbortController();
    const load = () => { getSubscription(ctrl.signal).then(setSub).catch(() => {}); };
    load();
    window.addEventListener(BILLING_CHANGED_EVENT, load);
    return () => { ctrl.abort(); window.removeEventListener(BILLING_CHANGED_EVENT, load); };
  }, [pathname, trial]);
  // Mục Giải đấu (#86): chỉ hiện khi có giải sắp mở, đang diễn ra hoặc mình đã tham gia (`menu` của /api/contests)
  const [contestsMenu, setContestsMenu] = useState(false);
  useEffect(() => {
    // Trang không có menu (đăng nhập, đăng ký...) thì không hỏi: chưa đăng nhập API trả 401 và trang tự chuyển về đăng nhập
    if (isBarePage(pathname) || trial !== false) return;
    const ctrl = new AbortController();
    getContests(ctrl.signal).then((c) => setContestsMenu(c.menu)).catch(() => {});
    return () => ctrl.abort();
  }, [pathname, trial]);
  const inContests = isContestPage(pathname);
  const showContests = trial === false && (contestsMenu || inContests);
  // Sub menu Danh mục chỉ mở ở trang Danh mục (#71). Sổ lệnh cùng điều kiện với tab của #20: chỉ hỏi API khi là admin
  const inPortfolio = isPortfolioPage(pathname);
  const inPaper = isPaperPage(pathname);
  const inMarket = pathname === MARKET_HREF || pathname.startsWith(`${MARKET_HREF}/`);
  const trading = useDnseTradingEnabled(inPortfolio && isAdmin);
  const nav = useRef<HTMLElement>(null);
  const pill = useSlidingIndicator(nav, "[data-nav-active]", [pathname, trial, showContests, trading]);
  if (isBarePage(pathname)) return null;
  return (
    <aside
      className={cx(
        // Khung ngoài giữ chiều cao cố định để ghim theo cuộn; dock thu gọn bên trong tự ôm nội dung và nằm giữa
        "xl:pointer-events-none xl:sticky xl:top-3 xl:z-30 xl:m-3 xl:mr-0 xl:flex xl:h-[calc(100dvh-1.5rem)] xl:w-60 xl:flex-none xl:self-start",
        "xl:transition-[width]", EASE,
        "xl:dock-collapsed:w-16",
      )}
    >
    <div
      className={cx(
        "flex flex-col gap-3 border-line bg-sunken p-4 max-xl:w-full sm:px-7 sm:pt-6 sm:pb-0",
        // Dock kính nổi toàn chiều cao: logo ở đỉnh, tìm nhanh, menu, tài khoản ở đáy
        "xl:pointer-events-auto xl:h-full xl:w-full xl:gap-5 xl:rounded-2xl xl:border xl:border-glass-edge xl:bg-surface/80 xl:px-3 xl:pt-4 xl:pb-3 xl:shadow-2xl xl:shadow-black/30 xl:backdrop-blur-xl",
        "xl:transition-[padding]", EASE,
        "xl:dock-collapsed:gap-2 xl:dock-collapsed:px-2.5",
      )}
    >
      <a
        href={symbol ? "#ask-question" : "#content"}
        className="absolute top-2 -left-[9999px] z-10 rounded-lg bg-pos px-3 py-2 text-on-pos focus:left-2"
      >
        {symbol ? "Bỏ qua tới ô hỏi agent" : "Bỏ qua tới nội dung"}
      </a>
      <div className="flex shrink-0 items-center justify-between gap-3 xl:gap-1 xl:dock-collapsed:flex-col xl:dock-collapsed:gap-2">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-md text-pos xl:px-1.5 xl:dock-collapsed:px-0" aria-label="Wyckoff Agent – trang chủ">
          <svg className="flex-none" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 17 9 11 13 15 21 7" />
            <polyline points="15 7 21 7 21 13" />
          </svg>
          <span className="truncate text-[19px] font-bold tracking-tight text-fg xl:text-[17px] xl:dock-collapsed:sr-only">Wyckoff Agent</span>
        </Link>
        <button
          type="button"
          onClick={toggleDock}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          title={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          className="grid size-9 flex-none cursor-pointer place-items-center rounded-lg border border-transparent bg-transparent text-muted transition-colors hover:border-line hover:bg-raised/60 hover:text-fg max-xl:hidden"
        >
          <svg {...ICON} width={16} height={16} className={cx("transition-transform", EASE, collapsed && "rotate-180")}>
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <line x1="9" y1="4" x2="9" y2="20" />
            <polyline points="15.5 10 13.5 12 15.5 14" />
          </svg>
        </button>
        {trial ? <TrialAuthLinks className="xl:hidden" /> : <AccountMenu compact login={login} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />}
      </div>
      {!trial && <QuickSearch />}
      <div className="contents xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:gap-5 xl:dock-collapsed:gap-2">
      <nav
        ref={nav}
        aria-label="Trang"
        data-pill={pill.box?.shown ? "on" : undefined}
        className={cx("relative grid gap-1 xl:min-h-0 xl:max-w-none xl:flex-1 xl:flex-col xl:justify-center-safe xl:dock-collapsed:justify-start xl:gap-1.5 xl:flex xl:grid-cols-1 xl:dock-expanded:overflow-y-auto",trial ? "grid-cols-2 sm:max-w-[400px]" : showContests ? "grid-cols-4 sm:max-w-[1020px] sm:grid-cols-8" : "grid-cols-4 sm:max-w-[900px] sm:grid-cols-7")}
      >
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute top-0 left-0 rounded-xl border border-pos/30 bg-pos/15",
            pill.animate && cx("transition-[transform,width,height,opacity]", EASE),
            pill.box?.shown ? "opacity-100" : "opacity-0",
            // Đang ở mục có mục con (dock mở rộng): mục con được nhấn, khối sáng của mục cha ẩn để chỉ một chỗ sáng
            (inPortfolio || inPaper || inMarket) && "xl:dock-expanded:opacity-0",
          )}
          style={pill.box ? { transform: `translate(${pill.box.x}px, ${pill.box.y}px)`, width: pill.box.w, height: pill.box.h } : undefined}
        />
        {!trial && <NavItem
          href={TODAY_HREF}
          label="Hôm nay"
          active={pathname === TODAY_HREF}
          icon={<svg {...ICON}><rect x="3" y="5" width="18" height="16" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" /></svg>}
        >
          Hôm nay
        </NavItem>}
        <NavItem
          href={MARKET_HREF}
          label="Thị trường"
          active={inMarket}
          subOpen
          icon={<svg {...ICON}><line x1="4" y1="20" x2="20" y2="20" /><polyline points="4 15 9 10 13 13 20 6" /></svg>}
        >
          Thị trường
        </NavItem>
        {inMarket && (
          <div aria-label="Mục con Thị trường" role="group" className="ml-[21px] flex flex-col gap-0.5 max-xl:hidden xl:dock-collapsed:hidden">
            <SubItem href={MARKET_HREF} active={pathname === MARKET_HREF} onClick={(e) => onMarketTabClick(e, MARKET_HREF)}>VN-Index</SubItem>
            <SubItem href={MACRO_VN_HREF} active={pathname === MACRO_VN_HREF} onClick={(e) => onMarketTabClick(e, MACRO_VN_HREF)}>Vĩ mô Việt Nam</SubItem>
            <SubItem href={MACRO_WORLD_HREF} active={pathname === MACRO_WORLD_HREF} onClick={(e) => onMarketTabClick(e, MACRO_WORLD_HREF)}>Thế giới</SubItem>
          </div>
        )}
        {!trial && <NavItem
          href={PORTFOLIO_HREF}
          label="Danh mục"
          active={inPortfolio}
          subOpen
          icon={<svg {...ICON}><rect x="3" y="8" width="18" height="12" rx="2" /><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></svg>}
        >
          Danh mục
        </NavItem>}
        {inPortfolio && (
          <div aria-label="Mục con Danh mục" role="group" className="ml-[21px] flex flex-col gap-0.5 max-xl:hidden xl:dock-collapsed:hidden">
            <SubItem href={PORTFOLIO_HREF} active={pathname === PORTFOLIO_HREF}>Nắm giữ</SubItem>
            <SubItem href={WATCHLIST_HREF} active={pathname === WATCHLIST_HREF}>Theo dõi</SubItem>
            {(trading || pathname === ORDER_BOOK_HREF) && (
              <SubItem href={ORDER_BOOK_HREF} active={pathname === ORDER_BOOK_HREF}>Sổ lệnh</SubItem>
            )}
          </div>
        )}
        <NavItem
          href={PAPER_HREF}
          label="Đầu tư giả lập"
          active={inPaper}
          subOpen
          icon={<svg {...ICON}><circle cx="12" cy="12" r="9" /><polyline points="7 14 10 11 13 13 17 9" /></svg>}
        >
          <span className="xl:hidden">Giả lập</span>
          <span className="max-xl:hidden">Đầu tư giả lập</span>
        </NavItem>
        {inPaper && (
          <div aria-label="Mục con Đầu tư giả lập" role="group" className="ml-[21px] flex flex-col gap-0.5 max-xl:hidden xl:dock-collapsed:hidden">
            <SubItem href={PAPER_BOARD_HREF} active={pathname === PAPER_BOARD_HREF} onClick={(e) => onPaperTabClick(e, PAPER_BOARD_HREF)}>Bảng giá</SubItem>
            <SubItem href={PAPER_HREF} active={pathname === PAPER_HREF} onClick={(e) => onPaperTabClick(e, PAPER_HREF)}>Đặt lệnh</SubItem>
            <SubItem href={PAPER_ORDERS_HREF} active={pathname === PAPER_ORDERS_HREF} onClick={(e) => onPaperTabClick(e, PAPER_ORDERS_HREF)}>Sổ lệnh</SubItem>
            <SubItem href={PAPER_ASSETS_HREF} active={pathname === PAPER_ASSETS_HREF} onClick={(e) => onPaperTabClick(e, PAPER_ASSETS_HREF)}>Tài sản</SubItem>
            <SubItem href={PAPER_HISTORY_HREF} active={pathname === PAPER_HISTORY_HREF} onClick={(e) => onPaperTabClick(e, PAPER_HISTORY_HREF)}>Lịch sử</SubItem>
          </div>
        )}
        {showContests && (
          <NavItem
            href={CONTESTS_HREF}
            label="Giải đấu"
            active={inContests}
            icon={<svg {...ICON}><path d="M8 21h8" /><path d="M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0Z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></svg>}
          >
            Giải đấu
          </NavItem>
        )}
        {!trial && <>
        <NavItem
          href={SCREENER_HREF}
          label="Lọc cổ phiếu"
          active={pathname === SCREENER_HREF}
          locked={locked("screener")}
          icon={<svg {...ICON}><path d="M3 5h18l-7 8v6l-4 2v-8Z" /></svg>}
        >
          <span className="sm:hidden">Lọc mã</span>
          <span className="max-sm:hidden">Lọc cổ phiếu</span>
        </NavItem>
        <NavItem
          href={STOCKS_HREF}
          label="Cổ phiếu"
          active={pathname.startsWith(STOCKS_HREF)}
          icon={<svg {...ICON}><line x1="7" y1="3" x2="7" y2="21" /><rect x="4" y="7" width="6" height="9" rx="1" /><line x1="17" y1="3" x2="17" y2="21" /><rect x="14" y="10" width="6" height="7" rx="1" /></svg>}
        >
          Cổ phiếu
        </NavItem>
        <NavItem
          href={COURSE_HREF}
          label="Khóa học"
          active={pathname.startsWith(COURSE_HREF)}
          icon={<svg {...ICON}><path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2Z" /><path d="M4 20a2 2 0 0 0 2 2h13" /><line x1="9" y1="8" x2="15" y2="8" /></svg>}
        >
          Khóa học
        </NavItem>
        </>}
      </nav>
      <div className="mt-auto shrink-0 border-t border-line/70 pt-3 max-xl:hidden xl:dock-collapsed:pt-2">
        {trial ? (
          <>
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface/60 p-3 xl:dock-collapsed:hidden">
              <p className="m-0 text-[13px] leading-relaxed text-fg-2">
                Bạn đang chơi thử. <Link href={SIGNUP_HREF} className="font-semibold text-pos underline underline-offset-2 hover:text-pos-hover">Đăng ký miễn phí</Link> để giữ danh mục qua ngày mai.
              </p>
              <TrialAuthLinks />
            </div>
            <Link
              href={SIGNUP_HREF}
              className="group relative hidden size-11 place-items-center rounded-xl border border-pos/30 bg-pos/15 text-pos-hover xl:dock-collapsed:grid"
            >
              <svg {...ICON}><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0" /><line x1="19" y1="8" x2="19" y2="14" /><line x1="16" y1="11" x2="22" y2="11" /></svg>
              <span className="sr-only">Đăng ký miễn phí</span>
              <DockTip>Đăng ký miễn phí</DockTip>
            </Link>
          </>
        ) : (
          <>
            {/* Mở tài khoản thật (#87): ẩn khi admin tắt link giới thiệu hoặc đã kết nối DNSE */}
            <SidebarRealAccount active={trial === false} tip={(label) => <DockTip>{label}</DockTip>} />
            <AccountMenu login={login} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />
          </>
        )}
      </div>
      </div>
    </div>
    </aside>
  );
}
