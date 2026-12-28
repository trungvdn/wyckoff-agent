"use client";

// Popup hồ sơ (#50, mockup 28/12/2026): email, vai trò, gói và hạn dùng, ví Hạt Mầm / Giọt Sương, các trang tài khoản, Quản
// trị và Đăng xuất. Ba chỗ mở, cùng một popup: ảnh tròn ở thanh trên cùng của ứng dụng (`bar`), dòng tên ở cuối menu của
// khung Cài đặt (`row`), ảnh tròn ở đầu khung Cài đặt trên điện thoại (`avatar`).
// Dùng popover của trình duyệt: nằm lớp trên cùng nên không bị thanh menu hay ngăn kéo cắt; Esc, bấm ra ngoài thì tự đóng và
// trả con trỏ về nút. Bộ màu xám trung tính của khung Cài đặt đặt qua `data-set-scope` (globals.css) nên giống nhau ở mọi trang.
import { Bell, ChevronsUpDown, CreditCard, LogOut, Monitor, Settings, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ProfileAvatar } from "@/components/account/ProfileAvatar";
import { useLogout } from "@/components/auth/LogoutButton";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import { ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SETTINGS_HREF, ADMIN_HREF, BILLING_HREF } from "@/lib/market";
import { profileName } from "@/lib/profile";
import type { Subscription, UserProfile } from "@/lib/types";

export interface AccountMenuProps {
  /** Email hoặc tên đăng nhập; null khi máy chủ chưa bật đăng nhập */
  login: string | null;
  isAdmin: boolean;
  canLogout: boolean;
  sub: Subscription | null;
  /** Tên hiển thị và ảnh đại diện (trang Tài khoản); null thì chữ viết tắt của tên đăng nhập */
  profile?: UserProfile | null;
  /** Ví Hạt Mầm, Giọt Sương dưới tên tài khoản (chỉ thành viên); chỉ vẽ, tải số dư khi popup mở */
  wallet?: ReactNode;
  variant?: "bar" | "row" | "avatar";
}

/** Một dòng về gói cho nút mở: tên gói và số ngày còn lại; `warn` khi sắp hết hoặc đã hết hạn. */
function planLine(sub: Subscription | null, isAdmin: boolean): { text: string; warn: boolean } | null {
  if (isAdmin && (!sub || sub.status === "none")) return { text: "Quản trị viên", warn: false };
  if (!sub) return null;
  if (sub.status === "none") return { text: "Chưa có gói", warn: false };
  if (sub.status === "expired") return { text: `${sub.plan_name} · đã hết hạn`, warn: true };
  return { text: `${sub.plan_name} · còn ${fmtInt(sub.days_left)} ngày`, warn: sub.status === "expiring" };
}

const ITEM = "flex min-h-[39px] w-full cursor-pointer items-center gap-3 rounded-[10px] border-0 bg-transparent px-[11px] py-[9px] text-left text-sm text-fg no-underline transition-colors hover:bg-set-btn focus-visible:bg-set-btn focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg max-md:min-h-11";
const ITEM_ICON = "size-[17px] flex-none";

function MenuLink({ href, icon: Icon, active, onPick, children }: { href: string; icon: LucideIcon; active: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <Link href={href} onClick={onPick} aria-current={active ? "page" : undefined} className={ITEM}>
      <Icon aria-hidden="true" className={ITEM_ICON} strokeWidth={1.7} />
      {children}
    </Link>
  );
}

function LogoutItem() {
  const { logout, busy } = useLogout();
  return (
    <button type="button" onClick={logout} disabled={busy} className={cx(ITEM, "hover:text-neg disabled:cursor-progress disabled:opacity-60")}>
      <LogOut aria-hidden="true" className={ITEM_ICON} strokeWidth={1.7} />
      Đăng xuất
    </button>
  );
}

const Divider = () => <div aria-hidden="true" className="mx-2.5 my-[5px] h-px bg-fg/12" />;

const EDGE = 12;   // khoảng cách tối thiểu tới mép màn hình
const MAX_WIDTH = 302;

export function AccountMenu({ login, isAdmin, canLogout, sub, profile = null, wallet, variant = "bar" }: AccountMenuProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const salesOpen = isAdmin || sub?.sales_open === true;   // chưa mở bán thì ẩn gói, hạn dùng, hóa đơn
  const plan = salesOpen ? planLine(sub, isAdmin) : isAdmin ? { text: "Quản trị viên", warn: false } : null;
  const role = !login ? "Chưa bật đăng nhập, chỉ chạy trên máy này" : isAdmin ? "Quản trị viên" : "Thành viên";
  const name = profileName(profile, login);
  const here = pathname.startsWith(ACCOUNT_HREF) || pathname.startsWith(BILLING_HREF) || pathname === ADMIN_HREF;
  const close = () => panel.current?.hidePopover();

  // Đặt popup theo nút: dòng tên ở cuối menu thì mở lên trên, ảnh tròn ở đầu trang thì thả xuống, mép phải thẳng hàng
  const place = useCallback(() => {
    const el = panel.current;
    const r = button.current?.getBoundingClientRect();
    if (!el || !r) return;
    if (!r.width || r.bottom < 0) { el.hidePopover(); return; }   // nút đã ẩn (đổi cỡ màn hình) hoặc cuộn khỏi màn hình
    const width = Math.min(MAX_WIDTH, document.documentElement.clientWidth - 2 * EDGE);
    const vh = window.innerHeight;
    el.style.width = `${width}px`;
    if (variant === "row") {
      el.style.left = `${Math.max(EDGE, r.left)}px`;
      el.style.bottom = `${vh - r.top + EDGE}px`;
      el.style.maxHeight = `${r.top - 2 * EDGE}px`;
    } else {
      el.style.left = `${Math.max(EDGE, r.right - width)}px`;
      el.style.top = `${r.bottom + 8}px`;
      el.style.maxHeight = `${vh - r.bottom - 8 - EDGE}px`;
    }
  }, [variant]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);
  useEffect(() => { panel.current?.hidePopover(); }, [pathname]);   // đổi trang bằng nút Lùi, Tiến của trình duyệt

  const avatar = (size: string) => (login ? <ProfileAvatar profile={profile} login={login} className={cx("font-semibold", size)} /> : (
    <span aria-hidden="true" className={cx("grid flex-none place-items-center rounded-full bg-avatar-bg text-avatar-fg", size)}>
      <Monitor className="size-1/2" strokeWidth={1.7} />
    </span>
  ));
  const trigger = {
    ref: button,
    type: "button",
    popoverTarget: panelId,
    "aria-expanded": open,
    "aria-label": `Tài khoản: ${name}${plan ? `, ${plan.text}` : ""}`,
  } as const;

  return (
    <div className={variant === "row" ? undefined : "relative"}>
      {variant === "row" ? (
        <button
          {...trigger}
          className={cx(
            "flex w-full cursor-pointer items-center gap-2.5 rounded-[9px] border-0 p-2.5 text-left text-fg transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg",
            open ? "bg-raised" : "bg-transparent",
          )}
        >
          {avatar("size-8 text-xs")}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className={cx("block truncate text-[13px]", plan?.warn ? "text-event" : "text-muted")}>
              {!plan ? role : plan.warn || !sub || sub.status === "none" ? plan.text : sub.plan_name}
            </span>
          </span>
          <ChevronsUpDown aria-hidden="true" className="size-[18px] flex-none" strokeWidth={1.7} />
        </button>
      ) : variant === "avatar" ? (
        <button {...trigger} className="relative grid cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 after:absolute after:-inset-[7px] after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">
          {avatar("size-[30px] text-xs")}
          {plan?.warn && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-bg bg-event" />}
        </button>
      ) : (
        <button
          {...trigger}
          // Avatar tròn 36px, một viền mảnh màu chữ của thanh, không nền (22/12/2026)
          className={cx(
            "relative grid size-9 max-md:after:absolute max-md:after:-inset-1 cursor-pointer place-items-center rounded-full border-[1.5px] p-0 text-[13px] font-semibold text-fg outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-fg/70 focus-visible:ring-offset-2 focus-visible:ring-offset-nav-teal",
            open || here ? "border-fg bg-nav-chip-hover" : "border-fg/60 bg-transparent hover:border-fg hover:bg-nav-chip-hover",
          )}
        >
          {login ? <ProfileAvatar profile={profile} login={login} className="size-full [&>.ct-crest]:size-[82%] [--color-avatar-fg:var(--color-fg)] [--color-avatar-bg:transparent]" />
            : <Monitor aria-hidden="true" className="size-3.5" strokeWidth={2} />}
          {plan?.warn && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-nav-teal bg-event" />}
        </button>
      )}

      <div
        ref={panel}
        id={panelId}
        popover="auto"
        // Popup đóng vẫn nằm trong trang: chỉ là dialog khi mở, vì trò chơi có giờ tự dừng khi thấy `[role=dialog]` (CaseClock)
        role={open ? "dialog" : undefined}
        aria-label={open ? "Tài khoản" : undefined}
        data-set-scope=""
        onBeforeToggle={(e) => { if (e.newState === "open") { place(); setOpen(true); } }}
        onToggle={(e) => setOpen(e.newState === "open")}
        className="fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-[18px] border border-menu-line bg-menu p-1.5 text-sm font-normal text-fg [box-shadow:var(--shadow-menu)]"
      >
        {open && (
          <>
            <div className="flex items-center gap-3 px-[11px] pt-2.5 pb-1.5">
              {avatar("size-[38px] text-sm")}
              <div className="min-w-0">
                <p title={login ?? undefined} className="m-0 truncate font-semibold">{login ?? "Máy này"}</p>
                <p className="m-0 text-[13px] text-muted">{role}</p>
              </div>
            </div>
            {salesOpen && sub && sub.status !== "none" && (
              <p className={cx("m-0 pr-[11px] pb-1 pl-[61px] text-xs tabular-nums", plan?.warn ? "text-event" : "text-muted")}>
                {sub.plan_name} · {sub.status === "expired" ? "Đã hết hạn" : "Hết hạn"} {fmtDate(sub.end)}
              </p>
            )}
            {/* Bấm một link trong ví cũng đóng popup, kể cả khi đang ở đúng trang đó */}
            {wallet && <div onClick={(e) => { if ((e.target as Element).closest("a")) close(); }}>{wallet}</div>}
            <Divider />
            <MenuLink href={ACCOUNT_HREF} icon={UserRound} active={pathname === ACCOUNT_HREF} onPick={close}>Tài khoản</MenuLink>
            {salesOpen && <MenuLink href={BILLING_HREF} icon={CreditCard} active={pathname.startsWith(BILLING_HREF)} onPick={close}>Gói dịch vụ và hóa đơn</MenuLink>}
            <MenuLink href={ACCOUNT_NOTIFY_HREF} icon={Bell} active={pathname === ACCOUNT_NOTIFY_HREF} onPick={close}>Thông báo</MenuLink>
            <MenuLink href={ACCOUNT_SETTINGS_HREF} icon={Settings} active={pathname === ACCOUNT_SETTINGS_HREF} onPick={close}>Cài đặt</MenuLink>
            {isAdmin && <MenuLink href={ADMIN_HREF} icon={ShieldCheck} active={pathname === ADMIN_HREF} onPick={close}>Quản trị</MenuLink>}
            {canLogout && <><Divider /><LogoutItem /></>}
          </>
        )}
      </div>
    </div>
  );
}
