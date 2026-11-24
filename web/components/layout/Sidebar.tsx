"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { LockIcon } from "@/components/billing/PlanRequired";
import { TrialAuthLinks } from "@/components/trial/TrialBar";
import { cx } from "@/components/ui/Card";
import { getContests, getSession, getSubscription } from "@/lib/api";
import { useDnseTradingEnabled } from "@/lib/dnseTrading";
import type { SubscriptionWithAccess } from "@/lib/types";
import { BILLING_CHANGED_EVENT, CONTESTS_HREF, COURSE_HREF, isBarePage, isContestPage, isPaperPage, isPortfolioPage, MARKET_HREF, ORDER_BOOK_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, PORTFOLIO_HREF, SCREENER_HREF, SIGNUP_HREF, STOCKS_HREF, TODAY_HREF, WATCHLIST_HREF } from "@/lib/market";

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

function NavItem({ href, active, icon, locked = false, children }: { href: string; active: boolean; icon: ReactNode; locked?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex h-11 items-center justify-center gap-2 rounded-lg px-1 text-[13px] whitespace-nowrap max-[359px]:px-0 max-[359px]:text-xs transition-colors sm:px-3 sm:text-sm xl:justify-start xl:gap-3",
        active ? "bg-pos-soft font-semibold text-pos-hover" : "font-medium text-fg-2 hover:bg-raised hover:text-fg",
      )}
    >
      <span className="flex max-sm:hidden">{icon}</span>
      {children}
      {locked && (
        <>
          <LockIcon className="max-[399px]:hidden" />
          <span className="sr-only">(cần gói dịch vụ)</span>
        </>
      )}
    </Link>
  );
}

/** Mục con của Danh mục (#43): chỉ hiện ở cột trái (từ 1280px) và chỉ khi đang ở trang /danh-muc/* (#71); màn hẹp dùng hàng tab đầu trang Danh mục. */
function SubItem({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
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

/** Menu trang: cột trái khi rộng từ 1280px, dưới mức đó thành logo và hàng tab ở đầu trang (điện thoại: hai hàng bốn tab).
 *  Tài khoản, gói, thông báo, Quản trị và Đăng xuất nằm trong thẻ tài khoản (#50): cuối cột trái, hoặc nút tròn cạnh logo khi màn hẹp. */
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
  const trading = useDnseTradingEnabled(inPortfolio && isAdmin);
  if (isBarePage(pathname)) return null;
  return (
    <aside className="flex flex-col gap-3 border-line bg-sunken p-4 sm:px-7 sm:pt-6 sm:pb-0 xl:sticky xl:top-0 xl:h-screen xl:w-[220px] xl:flex-none xl:gap-6 xl:border-r xl:px-4 xl:py-6">
      <a
        href={symbol ? "#ask-question" : "#content"}
        className="absolute top-2 -left-[9999px] z-10 rounded-lg bg-pos px-3 py-2 text-on-pos focus:left-2"
      >
        {symbol ? "Bỏ qua tới ô hỏi agent" : "Bỏ qua tới nội dung"}
      </a>
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-md text-pos xl:px-2" aria-label="Wyckoff Agent – trang chủ">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 17 9 11 13 15 21 7" />
            <polyline points="15 7 21 7 21 13" />
          </svg>
          <span className="text-[19px] font-bold tracking-tight text-fg">Wyckoff Agent</span>
        </Link>
        {trial ? <TrialAuthLinks className="xl:hidden" /> : <AccountMenu compact login={login} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />}
      </div>
      <nav
        aria-label="Trang"
        className={cx("grid gap-1 xl:max-w-none xl:grid-cols-1", trial ? "grid-cols-2 sm:max-w-[400px]" : showContests ? "grid-cols-4 sm:max-w-[1020px] sm:grid-cols-8" : "grid-cols-4 sm:max-w-[900px] sm:grid-cols-7")}
      >
        {!trial && <NavItem
          href={TODAY_HREF}
          active={pathname === TODAY_HREF}
          icon={<svg {...ICON}><rect x="3" y="5" width="18" height="16" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" /></svg>}
        >
          Hôm nay
        </NavItem>}
        <NavItem
          href={MARKET_HREF}
          active={pathname === MARKET_HREF || pathname.startsWith(`${MARKET_HREF}/`)}
          icon={<svg {...ICON}><line x1="4" y1="20" x2="20" y2="20" /><polyline points="4 15 9 10 13 13 20 6" /></svg>}
        >
          Thị trường
        </NavItem>
        {!trial && <NavItem
          href={PORTFOLIO_HREF}
          active={inPortfolio}
          icon={<svg {...ICON}><rect x="3" y="8" width="18" height="12" rx="2" /><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></svg>}
        >
          Danh mục
        </NavItem>}
        {inPortfolio && (
          <div aria-label="Mục con Danh mục" role="group" className="ml-[21px] flex flex-col gap-0.5 max-xl:hidden">
            <SubItem href={PORTFOLIO_HREF} active={pathname === PORTFOLIO_HREF}>Nắm giữ</SubItem>
            <SubItem href={WATCHLIST_HREF} active={pathname === WATCHLIST_HREF}>Theo dõi</SubItem>
            {(trading || pathname === ORDER_BOOK_HREF) && (
              <SubItem href={ORDER_BOOK_HREF} active={pathname === ORDER_BOOK_HREF}>Sổ lệnh</SubItem>
            )}
          </div>
        )}
        <NavItem
          href={PAPER_HREF}
          active={inPaper}
          icon={<svg {...ICON}><circle cx="12" cy="12" r="9" /><polyline points="7 14 10 11 13 13 17 9" /></svg>}
        >
          <span className="xl:hidden">Giả lập</span>
          <span className="max-xl:hidden">Đầu tư giả lập</span>
        </NavItem>
        {inPaper && (
          <div aria-label="Mục con Đầu tư giả lập" role="group" className="ml-[21px] flex flex-col gap-0.5 max-xl:hidden">
            <SubItem href={PAPER_HREF} active={pathname === PAPER_HREF}>Tổng quan</SubItem>
            <SubItem href={PAPER_ORDERS_HREF} active={pathname === PAPER_ORDERS_HREF}>Sổ lệnh</SubItem>
            <SubItem href={PAPER_HISTORY_HREF} active={pathname === PAPER_HISTORY_HREF}>Lịch sử</SubItem>
          </div>
        )}
        {showContests && (
          <NavItem
            href={CONTESTS_HREF}
            active={inContests}
            icon={<svg {...ICON}><path d="M8 21h8" /><path d="M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0Z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></svg>}
          >
            Giải đấu
          </NavItem>
        )}
        {!trial && <>
        <NavItem
          href={SCREENER_HREF}
          active={pathname === SCREENER_HREF}
          locked={locked("screener")}
          icon={<svg {...ICON}><path d="M3 5h18l-7 8v6l-4 2v-8Z" /></svg>}
        >
          <span className="sm:hidden">Lọc mã</span>
          <span className="max-sm:hidden">Lọc cổ phiếu</span>
        </NavItem>
        <NavItem
          href={STOCKS_HREF}
          active={pathname.startsWith(STOCKS_HREF)}
          icon={<svg {...ICON}><line x1="7" y1="3" x2="7" y2="21" /><rect x="4" y="7" width="6" height="9" rx="1" /><line x1="17" y1="3" x2="17" y2="21" /><rect x="14" y="10" width="6" height="7" rx="1" /></svg>}
        >
          Cổ phiếu
        </NavItem>
        <NavItem
          href={COURSE_HREF}
          active={pathname.startsWith(COURSE_HREF)}
          icon={<svg {...ICON}><path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2Z" /><path d="M4 20a2 2 0 0 0 2 2h13" /><line x1="9" y1="8" x2="15" y2="8" /></svg>}
        >
          Khóa học
        </NavItem>
        </>}
      </nav>
      <div className="mt-auto max-xl:hidden">
        {trial ? (
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3">
            <p className="m-0 text-[13px] leading-relaxed text-fg-2">
              Bạn đang chơi thử. <Link href={SIGNUP_HREF} className="font-semibold text-pos underline underline-offset-2 hover:text-pos-hover">Đăng ký miễn phí</Link> để giữ danh mục qua ngày mai.
            </p>
            <TrialAuthLinks />
          </div>
        ) : (
          <AccountMenu login={login} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />
        )}
      </div>
    </aside>
  );
}
