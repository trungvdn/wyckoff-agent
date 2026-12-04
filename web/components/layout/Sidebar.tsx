"use client";

import { PanelLeftClose, PanelTop, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { LockIcon } from "@/components/billing/PlanRequired";
import { MamolaLogo } from "@/components/common/MamolaLogo";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { SidebarRealAccount, TopbarRealAccount } from "@/components/referral/RealAccountEntry";
import { QuickSearch } from "@/components/search/QuickSearch";
import { TrialAuthLinks } from "@/components/trial/TrialBar";
import { cx } from "@/components/ui/Card";
import { HoverTip } from "@/components/ui/HoverTip";
import { getContests, getSession, getSubscription } from "@/lib/api";
import { getDockMode, setDockMode, subscribeDock } from "@/lib/dock";
import { useDnseTradingEnabled } from "@/lib/dnseTrading";
import { BILLING_CHANGED_EVENT, DEFAULT_SYMBOL, DEMO_SYMBOL, isBarePage, isContestPage, isPortfolioPage, normalizeSymbol, SIGNUP_HREF } from "@/lib/market";
import type { SubscriptionWithAccess } from "@/lib/types";
import { SLIDE_EASE, useSlidingIndicator } from "@/lib/useSlidingIndicator";
import { buildNav, statusNote, type NavItem } from "./navItems";
import { TopNav } from "./TopNav";

/** Đường cong chung cho dock: khối sáng trượt, độ rộng khi thu gọn / mở rộng */
const EASE = SLIDE_EASE;

const DOCK_BTN = "group relative grid size-9 flex-none cursor-pointer place-items-center rounded-lg border border-transparent bg-transparent text-muted transition-colors hover:border-line hover:bg-raised/60 hover:text-fg";

/** Nhãn nổi bên phải icon khi dock thu gọn (hover hoặc focus bàn phím). Chỉ để nhìn: tên mục vẫn nằm trong link (sr-only). */
function DockTip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 translate-x-1 rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-fg opacity-0 shadow-xl transition duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 dock-collapsed:block"
    >
      {children}
    </span>
  );
}

const ITEM = "group relative z-10 flex h-11 items-center gap-3 rounded-xl border px-3 text-sm whitespace-nowrap transition-colors duration-150 dock-collapsed:justify-center dock-collapsed:px-0";

/** Mục của dock. Mục chưa mở cho người dùng ("soon"): xám, không bấm được; hơ chuột (hoặc focus) thì chữ đổi thành "Sắp ra
 *  mắt" màu vàng, hai dòng chữ chồng trong cùng ô lưới nên không đổi bề ngang. Mục đang chọn có mục con: chỉ mục con được
 *  nhấn, mục cha chỉ đậm chữ (dock mở rộng). */
function DockItem({ item }: { item: NavItem }) {
  const Icon = item.icon;
  const note = statusNote(item.status);
  const icon = <Icon size={18} aria-hidden="true" className="flex-none" />;
  if (item.status === "soon") {
    return (
      <span role="link" aria-disabled="true" tabIndex={0} className={cx(ITEM, "cursor-not-allowed border-transparent font-medium text-faint outline-none")}>
        {icon}
        <span className="grid dock-collapsed:sr-only">
          <span className="col-start-1 row-start-1 transition-opacity group-hover:opacity-0 group-focus:opacity-0">{item.label}</span>
          <span aria-hidden="true" className="col-start-1 row-start-1 font-semibold text-soon opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">Sắp ra mắt</span>
        </span>
        <span className="sr-only">(sắp ra mắt)</span>
        <DockTip>{item.label} · <span className="text-soon">Sắp ra mắt</span></DockTip>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={item.active ? "page" : undefined}
      data-nav-active={item.active ? "" : undefined}
      className={cx(
        ITEM,
        // Nền mục đang chọn do khối sáng trượt vẽ; trước khi khối sáng đo xong (lần vẽ đầu) thì tự tô
        item.active
          ? "border-pos/30 bg-pos/15 font-semibold text-pos-hover in-data-[pill=on]:border-transparent in-data-[pill=on]:bg-transparent"
          : "border-transparent font-medium text-fg-2 hover:bg-raised/60 hover:text-fg",
        item.active && item.sub && "dock-expanded:border-transparent dock-expanded:bg-transparent dock-expanded:text-fg",
      )}
    >
      {icon}
      <span className="dock-collapsed:sr-only">{item.label}</span>
      {item.status === "plan-soon" && (
        // Chưa mở bán gói (docs/subscription.md#mở-bán): chữ vàng thay biểu tượng khóa; dock thu gọn chỉ còn chấm vàng
        <>
          <span className="ml-auto text-2xs font-semibold text-soon dock-collapsed:hidden">Sắp ra mắt</span>
          <span aria-hidden="true" className="absolute top-1 right-1 hidden size-1.5 rounded-full bg-soon dock-collapsed:block" />
        </>
      )}
      {item.status === "plan" && (
        <>
          <LockIcon className="dock-collapsed:absolute dock-collapsed:top-1 dock-collapsed:right-1" size={10} />
          <span className="sr-only">(cần gói dịch vụ)</span>
        </>
      )}
      <DockTip>{item.label}{note ? ` · ${note}` : ""}</DockTip>
    </Link>
  );
}

/** Mục con (Thị trường, Danh mục #43, Đầu tư giả lập, Phân tích cổ phiếu): chỉ ở dock mở rộng và chỉ khi đang ở trang của
 *  mục (#71); thanh trên cùng dùng hàng tab đầu trang. */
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

/** Menu trang (cấu hình chung ở navItems.ts). Từ 1280px mặc định là dock kính nổi bên trái (mở rộng w-60 hoặc thu gọn w-16
 *  chỉ còn icon, nút cạnh logo); người dùng có thể chọn thanh trên cùng (lib/dock.ts). Dưới 1280px luôn là thanh trên
 *  cùng (TopNav): menu chính kèm nút Thêm, điện thoại là ngăn kéo.
 *  Tài khoản, gói, Quản trị và Đăng xuất nằm trong thẻ tài khoản (#50): đáy dock, hoặc ảnh đại diện ở thanh trên cùng. */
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
  // Phân tích cổ phiếu, Lọc cổ phiếu, Danh mục chưa mở cho tài khoản này: mục xám "Sắp ra mắt", ẩn Tìm nhanh
  const [soonPages, setSoonPages] = useState(false);
  // Phân tích cổ phiếu chỉ mở mã DEMO (chờ hợp đồng nguồn dữ liệu): mục menu mở, mã mặc định là DEMO
  const [demoOnly, setDemoOnly] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    getSession(ctrl.signal).then((s) => {
      setCanLogout(s.enabled && s.authenticated);
      setLogin(s.enabled ? (s.email ?? s.username) : null);
      setIsAdmin(!s.enabled || s.role === "admin");
      setTrial(!s.authenticated && s.trial != null);
      setSoonPages(!!s.soon_pages);
      setDemoOnly(!!s.analysis_demo_only);
    }).catch(() => {});
    return () => ctrl.abort();
  }, []);
  // Dock thu gọn: CSS đọc <html data-dock> (đặt trước khi vẽ), state này chỉ cho nhãn và aria-expanded của nút
  const mode = useSyncExternalStore(subscribeDock, getDockMode, () => "expanded" as const);
  const collapsed = mode === "collapsed";
  const toggleDock = () => setDockMode(collapsed ? "expanded" : "collapsed");
  const topMode = mode === "top";
  const toggleTop = () => setDockMode(topMode ? "expanded" : "top");
  // Hạn dùng của gói (#35): tải khi mở trang và khi trang Gói dịch vụ báo vừa thanh toán xong
  const [sub, setSub] = useState<SubscriptionWithAccess | null>(null);
  // Mục cần gói mà gói hiện tại chưa mở (#36): hiện biểu tượng khóa nhỏ. Danh mục khóa với bản miễn phí từ 29/11/2026
  const soon = sub != null && sub.sales_open !== true;   // chưa mở bán gói: mục khóa ghi "Sắp ra mắt"
  const locked = (f: "screener" | "portfolio") => sub != null && !sub.access.features[f];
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
  // Sổ lệnh trong mục con Danh mục cùng điều kiện với tab của #20: chỉ hỏi API khi là admin
  const inPortfolio = isPortfolioPage(pathname);
  // Phân tích cổ phiếu: hai mục con cùng mã đang xem (Phân tích cơ bản /co-phieu/HPG/co-ban, mặc định của menu; Phương pháp Wyckoff /co-phieu/HPG)
  const stockSymbol = symbol ? normalizeSymbol(symbol) : demoOnly ? DEMO_SYMBOL : DEFAULT_SYMBOL;
  const stocksOpen = !soonPages || demoOnly;
  const trading = useDnseTradingEnabled(inPortfolio && isAdmin);
  const groups = buildNav({
    pathname, trial, soonPages, stocksOpen, showContests, salesSoon: soon, trading, stockSymbol,
    locked: { portfolio: locked("portfolio"), screener: locked("screener") },
  });
  // Mục đang chọn có mục con (dock mở rộng): mục con được nhấn, khối sáng của mục cha ẩn để chỉ một chỗ sáng
  const activeHasSub = groups.some((g) => g.items.some((i) => i.active && i.sub));
  const nav = useRef<HTMLElement>(null);
  const pill = useSlidingIndicator(nav, "[data-nav-active]", [pathname, trial, showContests, trading, mode]);
  if (isBarePage(pathname)) return null;
  const member = trial === false;
  return (
    <aside
      className={cx(
        "relative z-30",
        // Từ 1280px (mặc định): khung ngoài giữ chiều cao cố định để ghim dock theo cuộn; dock thu gọn bên trong tự ôm nội dung
        "menu-side:pointer-events-none menu-side:sticky menu-side:top-3 menu-side:m-3 menu-side:mr-0 menu-side:flex menu-side:h-[calc(100dvh-1.5rem)] menu-side:w-60 menu-side:flex-none menu-side:self-start",
        "menu-side:transition-[width]", EASE,
        "menu-side:dock-collapsed:w-16",
        // Menu hàng trên cùng: ghim ở đỉnh khi cuộn
        "menu-top:sticky menu-top:top-0",
      )}
    >
      <a
        href={symbol ? "#ask-question" : "#content"}
        className="absolute top-2 -left-[9999px] z-50 rounded-lg bg-pos px-3 py-2 text-on-pos focus:left-2"
      >
        {symbol ? "Bỏ qua tới ô hỏi agent" : "Bỏ qua tới nội dung"}
      </a>
      {/* Thanh trên cùng: dưới 1280px, hoặc từ 1280px khi người dùng chọn menu hàng trên cùng */}
      <div className="menu-side:hidden">
        <TopNav
          groups={groups}
          topMode={topMode}
          onToggleTop={toggleTop}
          search={!trial && stocksOpen && <QuickSearch variant="bar" hotkey={false} />}
          realAccount={member && <TopbarRealAccount active />}
          notifications={trial !== null && <NotificationBell variant="top" tip={(label) => <HoverTip>{label}</HoverTip>} />}
          account={trial ? <TrialAuthLinks className="max-md:hidden" /> : <AccountMenu compact login={login} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />}
          drawerFooter={trial ? <TrialAuthLinks className="justify-center py-2" /> : member ? <TopbarRealAccount active variant="drawer" /> : undefined}
        />
      </div>
      {/* Dock kính nổi bên trái (từ 1280px, mặc định): logo ở đỉnh, tìm nhanh, menu theo nhóm, tài khoản ở đáy */}
      <div
        className={cx(
          "hidden menu-side:pointer-events-auto menu-side:flex h-full w-full flex-col gap-4 rounded-2xl border border-glass-edge bg-surface/80 px-3 pt-4 pb-3 shadow-2xl shadow-black/30 backdrop-blur-xl",
          "transition-[padding]", EASE,
          "dock-collapsed:gap-2 dock-collapsed:px-2.5",
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-1 dock-collapsed:flex-col dock-collapsed:gap-2">
          <Link href="/" className="flex min-h-11 min-w-0 items-center rounded-md px-1.5 dock-collapsed:px-0" aria-label="Mamola – trang chủ">
            {/* Dock thu gọn chỉ còn hình mầm */}
            <MamolaLogo size="sm" textClassName="dock-collapsed:sr-only" />
          </Link>
          <button
            type="button"
            onClick={toggleDock}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
            title={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
            className={DOCK_BTN}
          >
            <PanelLeftClose size={16} aria-hidden="true" className={cx("transition-transform", EASE, collapsed && "rotate-180")} />
          </button>
          {/* Đổi bố cục menu: dock bên trái -> hàng trên cùng */}
          <button
            type="button"
            onClick={toggleTop}
            aria-pressed={topMode}
            aria-label="Chuyển menu lên hàng trên cùng"
            className={DOCK_BTN}
          >
            <PanelTop size={16} aria-hidden="true" />
            <DockTip>Chuyển menu lên trên</DockTip>
          </button>
        </div>
        {/* Tìm nhanh mở trang Phân tích cổ phiếu: chỉ admin khi trang này chưa mở cho người dùng. Bản này giữ phím Ctrl+K */}
        {!trial && stocksOpen && <QuickSearch />}
        <div className="flex min-h-0 flex-1 flex-col gap-5 dock-collapsed:gap-2">
          <nav
            ref={nav}
            aria-label="Trang"
            data-pill={pill.box?.shown ? "on" : undefined}
            className="relative flex min-h-0 flex-1 flex-col gap-1.5 dock-expanded:overflow-y-auto"
          >
            <span
              aria-hidden="true"
              className={cx(
                "pointer-events-none absolute top-0 left-0 rounded-xl border border-pos/30 bg-pos/15",
                pill.animate && cx("transition-[transform,width,height,opacity]", EASE),
                pill.box?.shown ? "opacity-100" : "opacity-0",
                activeHasSub && "dock-expanded:opacity-0",
              )}
              style={pill.box ? { transform: `translate(${pill.box.x}px, ${pill.box.y}px)`, width: pill.box.w, height: pill.box.h } : undefined}
            />
            {groups.map((g, gi) => (
              <Fragment key={g.id}>
                {/* Vạch mảnh ngăn nhóm (Tổng quan, Đầu tư, Phân tích, Kiến thức) */}
                {gi > 0 && <span aria-hidden="true" className="mx-3 my-1 h-px flex-none bg-line/70 dock-collapsed:mx-2" />}
                {g.items.map((item) => (
                  <Fragment key={item.id}>
                    <DockItem item={item} />
                    {item.sub && (
                      <div aria-label={item.sub.label} role="group" className="ml-[21px] flex flex-col gap-0.5 dock-collapsed:hidden">
                        {item.sub.items.map((s) => <SubItem key={s.href} href={s.href} active={s.active} onClick={s.onClick}>{s.label}</SubItem>)}
                      </div>
                    )}
                  </Fragment>
                ))}
              </Fragment>
            ))}
          </nav>
          <div className="mt-auto shrink-0 border-t border-line/70 pt-3 dock-collapsed:pt-2">
            {trial ? (
              <>
                <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface/60 p-3 dock-collapsed:hidden">
                  <p className="m-0 text-[13px] leading-relaxed text-fg-2">
                    Bạn đang chơi thử. <Link href={SIGNUP_HREF} className="font-semibold text-pos underline underline-offset-2 hover:text-pos-hover">Đăng ký miễn phí</Link> để giữ danh mục qua ngày mai.
                  </p>
                  <TrialAuthLinks />
                </div>
                <NotificationBell variant="dock" tip={(label) => <DockTip>{label}</DockTip>} />
                <Link
                  href={SIGNUP_HREF}
                  className="group relative hidden size-11 place-items-center rounded-xl border border-pos/30 bg-pos/15 text-pos-hover dock-collapsed:grid"
                >
                  <UserPlus size={18} aria-hidden="true" />
                  <span className="sr-only">Đăng ký miễn phí</span>
                  <DockTip>Đăng ký miễn phí</DockTip>
                </Link>
              </>
            ) : (
              <>
                {/* Mở tài khoản thật (#87), ngay trên thẻ tài khoản: ẩn khi admin tắt link giới thiệu hoặc đã kết nối DNSE */}
                <SidebarRealAccount active={member} tip={(label) => <DockTip>{label}</DockTip>} />
                {member && <NotificationBell variant="dock" tip={(label) => <DockTip>{label}</DockTip>} />}
                <AccountMenu login={login} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
