"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { LockIcon } from "@/components/billing/PlanRequired";
import { cx } from "@/components/ui/Card";
import { getSession, getSubscription } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import type { Subscription, SubscriptionWithAccess } from "@/lib/types";
import { ADMIN_HREF, BILLING_CHANGED_EVENT, BILLING_HREF, COURSE_HREF, isBarePage, MARKET_HREF, PORTFOLIO_HREF, SCREENER_HREF, STOCKS_HREF, TODAY_HREF, WATCHLIST_HREF } from "@/lib/market";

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

/** Mục con của Danh mục (#43): chỉ hiện ở cột trái (từ 1280px); màn hẹp dùng hàng tab đầu trang Danh mục. */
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

/** Ô nhỏ cuối menu (màn hình rộng): gói đang dùng và hạn dùng; sắp hết hoặc đã hết hạn thì tô màu cảnh báo. */
function PlanBadge({ sub }: { sub: Subscription }) {
  const warn = sub.status === "expiring" || sub.status === "expired";
  return (
    <Link
      href={BILLING_HREF}
      className={cx(
        "grid gap-0.5 rounded-[10px] border px-3 py-2.5 text-xs text-muted max-xl:hidden",
        warn ? "border-event-dim bg-event-soft" : "border-line hover:border-line-strong",
      )}
    >
      {sub.status === "none" ? (
        <><b className="font-semibold text-fg">Chưa có gói</b>Chọn gói để dùng tiếp</>
      ) : (
        <>
          <b className={cx("font-semibold", warn ? "text-event" : "text-fg")}>{sub.plan_name}</b>
          {sub.status === "expired"
            ? <>Đã hết hạn <span className="font-mono">{fmtDate(sub.end)}</span></>
            : <>Còn {fmtInt(sub.days_left)} ngày · hết hạn <span className="font-mono">{fmtDate(sub.end)}</span></>}
        </>
      )}
    </Link>
  );
}

/** Gói khách mời (#59): không có ở bảng giá nên hiện ở menu, cạnh chỗ mục Quản trị; mọi cỡ màn hình.
 *  `compact`: nhãn gọn ở hàng đầu trang khi màn hẹp. Bấm vào mở trang Gói dịch vụ để chọn gói khi sắp hết hạn. */
function GuestBadge({ sub, compact = false }: { sub: Subscription; compact?: boolean }) {
  const expired = sub.status === "expired";
  const warn = expired || sub.status === "expiring";
  const text = expired ? "đã hết hạn" : `còn ${fmtInt(sub.days_left)} ngày`;
  return (
    <Link
      href={BILLING_HREF}
      title={expired ? `${sub.plan_name} đã hết hạn ${fmtDate(sub.end)}` : `${sub.plan_name}, hết hạn ${fmtDate(sub.end)}`}
      className={cx(
        "items-center rounded-lg border text-xs whitespace-nowrap",
        compact ? "inline-flex h-9 px-2.5 xl:hidden" : "flex h-11 px-3 max-xl:hidden",
        warn ? "border-event-dim bg-event-soft text-event" : "border-line text-fg-2 hover:border-line-strong",
      )}
    >
      <b className="font-semibold">{sub.plan_name}</b>
      <span className={cx(compact && "max-sm:hidden")}>&nbsp;· {text}</span>
    </Link>
  );
}

/** Mục Quản trị (#42): chỉ admin thấy; nằm cạnh nút Đăng xuất để hàng tab của người dùng thường không đổi. */
function AdminLink({ active, className }: { active: boolean; className?: string }) {
  return (
    <Link
      href={ADMIN_HREF}
      aria-current={active ? "page" : undefined}
      className={cx(
        "inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm whitespace-nowrap transition-colors max-sm:w-11 max-sm:justify-center max-sm:px-0",
        active ? "bg-pos-soft font-semibold text-pos-hover" : "font-medium text-fg-2 hover:bg-raised hover:text-fg",
        className,
      )}
    >
      <svg {...ICON}><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6Z" /><polyline points="9 12 11 14 15 10" /></svg>
      <span className="max-sm:sr-only">Quản trị</span>
    </Link>
  );
}

/** Menu trang: cột trái khi rộng từ 1280px, dưới mức đó thành logo và hàng tab ở đầu trang (điện thoại: hai hàng, bốn và ba tab). */
export function Sidebar() {
  const pathname = usePathname();
  const { symbol } = useParams<{ symbol?: string }>();
  // Nút Đăng xuất chỉ hiện khi máy chủ bật đăng nhập
  const [canLogout, setCanLogout] = useState(false);
  // Mục Quản trị: admin, hoặc máy chủ chưa bật đăng nhập (chỉ chạy trên máy này); API vẫn tự kiểm quyền
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    getSession(ctrl.signal).then((s) => {
      setCanLogout(s.enabled && s.authenticated);
      setIsAdmin(!s.enabled || s.role === "admin");
    }).catch(() => {});
    return () => ctrl.abort();
  }, []);
  // Hạn dùng của gói (#35): tải khi mở trang và khi trang Gói dịch vụ báo vừa thanh toán xong
  const [sub, setSub] = useState<SubscriptionWithAccess | null>(null);
  // Mục cần gói mà gói hiện tại chưa mở (#36): hiện biểu tượng khóa nhỏ. Danh mục luôn mở (#43: bản miễn phí giữ được 1 mã)
  const locked = (f: "screener") => sub != null && !sub.access.features[f];
  // Gói khách mời (#59): cộng một lần khi đăng ký bằng mã mời; hết hạn vẫn hiện để người dùng biết vì sao bị khóa
  const guest = sub != null && sub.plan_id === "guest" && !isAdmin ? sub : null;
  useEffect(() => {
    if (isBarePage(pathname)) return;
    const ctrl = new AbortController();
    const load = () => { getSubscription(ctrl.signal).then(setSub).catch(() => {}); };
    load();
    window.addEventListener(BILLING_CHANGED_EVENT, load);
    return () => { ctrl.abort(); window.removeEventListener(BILLING_CHANGED_EVENT, load); };
  }, [pathname]);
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
        <div className="flex items-center gap-1 xl:hidden">
          {isAdmin && <AdminLink active={pathname === ADMIN_HREF} />}
          {guest && <GuestBadge sub={guest} compact />}
          {canLogout && <LogoutButton />}
        </div>
      </div>
      <nav aria-label="Trang" className="grid grid-cols-4 gap-1 sm:max-w-[900px] sm:grid-cols-7 xl:max-w-none xl:grid-cols-1">
        <NavItem
          href={TODAY_HREF}
          active={pathname === TODAY_HREF}
          icon={<svg {...ICON}><rect x="3" y="5" width="18" height="16" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" /></svg>}
        >
          Hôm nay
        </NavItem>
        <NavItem
          href={MARKET_HREF}
          active={pathname === MARKET_HREF}
          icon={<svg {...ICON}><line x1="4" y1="20" x2="20" y2="20" /><polyline points="4 15 9 10 13 13 20 6" /></svg>}
        >
          Thị trường
        </NavItem>
        <NavItem
          href={PORTFOLIO_HREF}
          active={pathname.startsWith(PORTFOLIO_HREF)}
          icon={<svg {...ICON}><rect x="3" y="8" width="18" height="12" rx="2" /><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></svg>}
        >
          Danh mục
        </NavItem>
        <div className="ml-[21px] flex flex-col gap-0.5 max-xl:hidden">
          <SubItem href={PORTFOLIO_HREF} active={pathname === PORTFOLIO_HREF}>Nắm giữ</SubItem>
          <SubItem href={WATCHLIST_HREF} active={pathname === WATCHLIST_HREF}>Theo dõi</SubItem>
        </div>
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
        <NavItem
          href={BILLING_HREF}
          active={pathname.startsWith(BILLING_HREF)}
          icon={<svg {...ICON}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>}
        >
          <span className="xl:hidden">Gói</span>
          <span className="max-xl:hidden">Gói dịch vụ</span>
        </NavItem>
      </nav>
      <div className="mt-auto flex flex-col gap-3 max-xl:hidden">
        {isAdmin && <AdminLink active={pathname === ADMIN_HREF} />}
        {guest ? <GuestBadge sub={guest} /> : sub && <PlanBadge sub={sub} />}
        {canLogout && <LogoutButton />}
      </div>
    </aside>
  );
}
