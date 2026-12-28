"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { PaperAccountChip } from "@/components/account/PaperAccountChip";
import { SeedWalletRow } from "@/components/games/arcade/SeedWalletRow";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { DrawerRealAccount } from "@/components/referral/RealAccountEntry";
import { DrawerSearchButton, QuickSearch } from "@/components/search/QuickSearch";
import { TrialAuthLinks } from "@/components/trial/TrialBar";
import { HoverTip } from "@/components/ui/HoverTip";
import { sharedSession, getSubscription } from "@/lib/api";
import { useDnseTradingEnabled } from "@/lib/dnseTrading";
import { BILLING_CHANGED_EVENT, DEFAULT_SYMBOL, DEMO_SYMBOL, isBarePage, isPortfolioPage, isReadingPage, isSettingsPage, normalizeSymbol, PAPER_BOARD_HREF, PAPER_HREF } from "@/lib/market";
import { PROFILE_CHANGED_EVENT } from "@/lib/profile";
import type { SubscriptionWithAccess, UserProfile } from "@/lib/types";
import { MarketTicker } from "./MarketTicker";
import { buildNav } from "./navItems";
import { TopNav } from "./TopNav";

/** Menu trang (cấu hình chung ở navItems.ts) theo kiểu Client Portal của IBKR (05/12/2026): dải chỉ số trên cùng
 *  (MarketTicker), dưới là thanh menu ngang (TopNav) có menu con xổ xuống; cả hai ghim ở đỉnh khi cuộn (từ 1280px). Không còn dock
 *  bên trái. Điện thoại: menu chính là ngăn kéo.
 *  Tài khoản, gói, Quản trị và Đăng xuất nằm trong thẻ tài khoản (#50): ảnh đại diện ở thanh trên cùng. */
export function Sidebar() {
  const pathname = usePathname();
  const { symbol } = useParams<{ symbol?: string }>();
  // Nút Đăng xuất chỉ hiện khi máy chủ bật đăng nhập
  const [canLogout, setCanLogout] = useState(false);
  const [login, setLogin] = useState<string | null>(null);
  // Tên hiển thị, ảnh đại diện (trang Tài khoản): lưu ở đó thì đổi ngay qua PROFILE_CHANGED_EVENT, không tải lại trang
  const [profile, setProfile] = useState<UserProfile | null>(null);
  // Mục Quản trị: admin, hoặc máy chủ chưa bật đăng nhập (chỉ chạy trên máy này); API vẫn tự kiểm quyền
  const [isAdmin, setIsAdmin] = useState(false);
  // Chơi thử không cần đăng ký (#88): chỉ có Đầu tư giả lập và nút Đăng ký. null: chưa biết
  const [trial, setTrial] = useState<boolean | null>(null);
  // Phân tích cổ phiếu, Lọc cổ phiếu, Danh mục chưa mở cho tài khoản này: mục xám "Sắp ra mắt", ẩn Tìm nhanh
  const [soonPages, setSoonPages] = useState(false);
  // Phân tích cổ phiếu chỉ mở mã DEMO (chờ hợp đồng nguồn dữ liệu): mục menu mở, mã mặc định là DEMO
  const [demoOnly, setDemoOnly] = useState(false);
  useEffect(() => {
    let alive = true;
    sharedSession().then((s) => {
      if (!alive) return;
      setCanLogout(s.enabled && s.authenticated);
      setLogin(s.enabled ? (s.email ?? s.username) : null);
      setProfile(s.profile ?? null);
      setIsAdmin(!s.enabled || s.role === "admin");
      setTrial(!s.authenticated && s.trial != null);
      setSoonPages(!!s.soon_pages);
      setDemoOnly(!!s.analysis_demo_only);
    }).catch(() => {});
    const onProfile = (e: Event) => setProfile((e as CustomEvent<UserProfile>).detail);
    window.addEventListener(PROFILE_CHANGED_EVENT, onProfile);
    return () => { alive = false; window.removeEventListener(PROFILE_CHANGED_EVENT, onProfile); };
  }, []);
  // Hạn dùng của gói (#35): tải khi mở trang và khi trang Gói dịch vụ báo vừa thanh toán xong
  const [sub, setSub] = useState<SubscriptionWithAccess | null>(null);
  // Mục cần gói mà gói hiện tại chưa mở (#36): hiện biểu tượng khóa nhỏ. Danh mục khóa với bản miễn phí từ 29/11/2026
  const soon = sub != null && sub.sales_open !== true;   // chưa mở bán gói: mục khóa ghi "Sắp ra mắt"
  const locked = (f: "screener" | "portfolio") => sub != null && !sub.access.features[f];
  // Theo mục đang mở, không theo từng đường dẫn: đổi tab trong Đầu tư giả lập không hỏi lại gói
  const bare = isBarePage(pathname);
  const section = pathname.split("/")[1];
  useEffect(() => {
    if (bare || trial !== false) return; // người chơi thử không có gói
    const ctrl = new AbortController();
    const load = () => { getSubscription(ctrl.signal).then(setSub).catch(() => {}); };
    load();
    window.addEventListener(BILLING_CHANGED_EVENT, load);
    return () => { ctrl.abort(); window.removeEventListener(BILLING_CHANGED_EVENT, load); };
  }, [bare, section, trial]);
  // Mục Trò chơi (#103, gồm Đấu trí bảng điện là Giải đấu cũ): luôn hiện với thành viên, chơi thử thì không
  const showGames = trial === false;
  // Sổ lệnh trong mục con Danh mục cùng điều kiện với tab của #20: chỉ hỏi API khi là admin
  const inPortfolio = isPortfolioPage(pathname);
  // Phân tích cổ phiếu: hai mục con cùng mã đang xem (Phân tích cơ bản /co-phieu/HPG/co-ban, mặc định của menu; Phương pháp Wyckoff /co-phieu/HPG)
  const stockSymbol = symbol ? normalizeSymbol(symbol) : demoOnly ? DEMO_SYMBOL : DEFAULT_SYMBOL;
  const stocksOpen = !soonPages || demoOnly;
  const trading = useDnseTradingEnabled(inPortfolio && isAdmin);
  const groups = buildNav({
    pathname, trial, soonPages, stocksOpen, showGames, salesSoon: soon, trading, stockSymbol,
    locked: { portfolio: locked("portfolio"), screener: locked("screener") },
  });
  if (bare || isSettingsPage(pathname)) return null;   // khung Cài đặt có menu trái riêng
  const member = trial === false;
  const canSearch = member && !soonPages && !demoOnly;
  const askTarget = symbol && !isReadingPage(pathname);   // Hồ sơ Wyckoff không có ô hỏi agent
  return (
    // Ghim ở đỉnh từ 1280px (cao 104px: dải chỉ số 40px + menu 64px, các trang ghim phần tử của mình ở `xl:top-26`);
    // màn hẹp cuộn theo trang như trước
    <div className="relative z-30 has-[[data-nav-panel]]:z-50 xl:sticky xl:top-0">
      <a
        href={askTarget ? "#ask-question" : "#content"}
        className="absolute top-2 -left-[9999px] z-50 rounded-lg bg-pos px-3 py-2 text-on-pos focus:left-2"
      >
        {askTarget ? "Bỏ qua tới ô hỏi agent" : "Bỏ qua tới nội dung"}
      </a>
      <MarketTicker />
      <TopNav
        groups={groups}
        // Tìm mã nhanh mở trang cổ phiếu: chỉ khi Phân tích cổ phiếu mở đủ mã cho tài khoản này (không chơi thử, không
        // "Sắp ra mắt", không chỉ mã DEMO)
        search={canSearch && <QuickSearch />}
        drawerSearch={canSearch ? (close) => <DrawerSearchButton onOpen={close} /> : undefined}
        // Số dư tài khoản giả lập, đổi tài khoản và mở tài khoản thật. Suspense: đọc `?tai-khoan=` (useSearchParams)
        paper={trial !== null && <Suspense fallback={null}><PaperAccountChip member={member} /></Suspense>}
        notifications={trial !== null && <NotificationBell variant="top" settings={trial === false} tip={(label) => <HoverTip>{label}</HoverTip>} />}
        account={trial ? <TrialAuthLinks className="max-md:hidden" /> : <AccountMenu wallet={showGames && <SeedWalletRow />} login={login} profile={profile} isAdmin={isAdmin} canLogout={canLogout} sub={sub} />}
        // Nút chính như nút Trade của IBKR: mở khung Đặt lệnh của Đầu tư giả lập (mọi tài khoản, kể cả chơi thử); chỉ
        // hiện ở Bảng giá (05/12/2026), trang khác đã có mục Đặt lệnh trong menu
        cta={trial !== null && pathname === PAPER_BOARD_HREF && (
          <Link
            href={PAPER_HREF}
            className="inline-flex h-10 items-center rounded-lg bg-fg px-4 text-sm font-semibold whitespace-nowrap text-nav-teal transition-colors hover:bg-fg/90 focus-visible:ring-2 focus-visible:ring-fg/70 focus-visible:ring-offset-2 focus-visible:ring-offset-nav-teal focus-visible:outline-none max-lg:hidden"
          >
            Đặt lệnh
          </Link>
        )}
        drawerFooter={trial ? <TrialAuthLinks className="justify-center py-2" /> : member ? <DrawerRealAccount active /> : undefined}
      />
    </div>
  );
}
