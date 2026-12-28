"use client";

// Thẻ tài khoản trên menu (#50): gom tài khoản, gói và hạn dùng, thông báo, Quản trị và Đăng xuất vào một chỗ.
// Màn hình rộng (từ 1280px): thẻ cuối menu trái, bấm mở menu nổi phía trên. Màn hẹp: nút tròn ở hàng logo, mở bảng từ dưới lên.
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ProfileAvatar } from "@/components/account/ProfileAvatar";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import { ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SETTINGS_HREF, ADMIN_HREF, BILLING_HREF } from "@/lib/market";
import type { Subscription, UserProfile } from "@/lib/types";

const ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export interface AccountMenuProps {
  /** Email hoặc tên đăng nhập; null khi máy chủ chưa bật đăng nhập */
  login: string | null;
  isAdmin: boolean;
  canLogout: boolean;
  sub: Subscription | null;
  /** Tên hiển thị và ảnh đại diện (trang Tài khoản); null thì chữ viết tắt của tên đăng nhập */
  profile?: UserProfile | null;
  /** Ví Hạt Mầm, Giọt Sương dưới tên tài khoản (chỉ thành viên) */
  wallet?: ReactNode;
}

/** Một dòng về gói: tên gói và số ngày còn lại; `warn` khi sắp hết hoặc đã hết hạn. */
function planLine(sub: Subscription | null, isAdmin: boolean): { text: string; warn: boolean } | null {
  if (isAdmin && (!sub || sub.status === "none")) return { text: "Quản trị viên", warn: false };
  if (!sub) return null;
  if (sub.status === "none") return { text: "Chưa có gói", warn: false };
  if (sub.status === "expired") return { text: `${sub.plan_name} · đã hết hạn`, warn: true };
  return { text: `${sub.plan_name} · còn ${fmtInt(sub.days_left)} ngày`, warn: sub.status === "expiring" };
}

function MenuLink({ href, icon, active, note, children }: { href: string; icon: ReactNode; active: boolean; note?: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
        active ? "bg-pos-soft font-semibold text-pos-hover" : "font-medium text-fg-2 hover:bg-raised hover:text-fg",
      )}
    >
      {icon}
      {children}
      {note && <span className="ml-auto text-2xs text-muted">{note}</span>}
    </Link>
  );
}

export function AccountMenu({ login, isAdmin, canLogout, sub, profile = null, wallet, compact = false }: AccountMenuProps & { compact?: boolean }) {
  const pathname = usePathname();
  // Menu gắn với trang lúc mở: đổi trang (bấm một mục) thì tự đóng, không cần effect
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const salesOpen = isAdmin || sub?.sales_open === true;   // chưa mở bán thì ẩn gói, hạn dùng, hóa đơn
  const plan = salesOpen ? planLine(sub, isAdmin) : isAdmin ? { text: "Quản trị viên", warn: false } : null;
  const name = profile?.display_name ?? login ?? "Máy này";
  const here = pathname.startsWith(ACCOUNT_HREF) || pathname.startsWith(BILLING_HREF) || pathname === ADMIN_HREF;

  // Esc đóng và trả focus về nút; bấm ra ngoài thì đóng
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenOn(null);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpenOn(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const avatar = (size: string) => (
    login ? <ProfileAvatar profile={profile} login={login} className={cx("font-semibold", size)} /> : (
    <span aria-hidden="true" className={cx("grid flex-none place-items-center rounded-full bg-pos-soft font-semibold text-pos-hover", size)}>
      {(
        <svg {...ICON} width={16} height={16}><rect x="3" y="4" width="18" height="12" rx="2" /><line x1="8" y1="20" x2="16" y2="20" /><line x1="12" y1="16" x2="12" y2="20" /></svg>
      )}
    </span>
    )
  );

  return (
    <div ref={box} className={cx("relative", compact ? "" : "max-xl:hidden menu-top:hidden")}>
      {compact ? (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Tài khoản: ${name}${plan ? `, ${plan.text}` : ""}`}
          onClick={() => setOpen(!open)}
          // Avatar tròn 36px, một viền mảnh màu chữ của thanh, không nền (22/12/2026)
          className={cx(
            "relative grid size-9 max-md:after:absolute max-md:after:-inset-1 cursor-pointer place-items-center rounded-full border-[1.5px] p-0 text-[13px] font-semibold text-fg outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-fg/70 focus-visible:ring-offset-2 focus-visible:ring-offset-nav-teal",
            open || here ? "border-fg bg-nav-chip-hover" : "border-fg/60 bg-transparent hover:border-fg hover:bg-nav-chip-hover",
          )}
        >
          {login ? <ProfileAvatar profile={profile} login={login} className="size-full [&>.ct-crest]:size-[82%] [--color-avatar-fg:var(--color-fg)] [--color-avatar-bg:transparent]" /> : (
            <span aria-hidden="true">
              <svg {...ICON} width={14} height={14}><rect x="3" y="4" width="18" height="12" rx="2" /><line x1="8" y1="20" x2="16" y2="20" /><line x1="12" y1="16" x2="12" y2="20" /></svg>
            </span>
          )}
          {plan?.warn && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-nav-teal bg-event" />}
        </button>
      ) : (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          className={cx(
            "group relative flex min-h-14 w-full cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-fg transition-colors",
            // Dock thu gọn (lib/dock.ts): chỉ còn ảnh đại diện, tên và gói hiện khi rê chuột
            "xl:dock-collapsed:min-h-11 xl:dock-collapsed:justify-center xl:dock-collapsed:px-0 xl:dock-collapsed:py-1.5",
            plan?.warn ? "border-event-dim bg-event-soft" : open || here ? "border-line-strong bg-raised" : "border-line bg-transparent hover:border-line-strong",
          )}
        >
          {avatar("size-8 text-[13px]")}
          <span className="flex min-w-0 flex-1 flex-col xl:dock-collapsed:sr-only">
            <span className="truncate text-[13px] font-semibold">{name}</span>
            {plan && <span className={cx("truncate text-xs", plan.warn ? "text-event" : "text-muted")}>{plan.text}</span>}
          </span>
          {plan?.warn && <span aria-hidden="true" className="absolute top-1 right-1 hidden size-2 rounded-full bg-event xl:dock-collapsed:block" />}
          <svg {...ICON} width={16} height={16} className={cx("flex-none text-muted transition-transform xl:dock-collapsed:hidden", !open && "rotate-180")}><polyline points="18 15 12 9 6 15" /></svg>
          {!open && (
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden max-w-[240px] -translate-y-1/2 flex-col rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-left whitespace-nowrap opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 xl:dock-collapsed:flex">
              <span className="truncate text-[13px] font-semibold text-fg">{name}</span>
              {plan && <span className={cx("truncate text-xs", plan.warn ? "text-event" : "text-muted")}>{plan.text}</span>}
            </span>
          )}
        </button>
      )}

      {open && (
        <>
          {/* Màn hẹp: nền tối phía sau bảng, bấm vào thì đóng */}
          <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-black/60 xl:hidden" />
          <div
            id={panelId}
            data-nav-panel=""
            role="dialog"
            aria-label="Tài khoản"
            className={cx(
              "z-40 flex flex-col gap-0.5 border border-line-strong bg-surface p-2 text-fg shadow-2xl",
              "max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:max-h-[85vh] max-xl:overflow-y-auto max-xl:rounded-t-2xl max-xl:px-4 max-xl:pb-[max(1.5rem,env(safe-area-inset-bottom))] overscroll-contain",
              "xl:absolute xl:max-h-[calc(100dvh-8rem)] xl:overflow-y-auto xl:w-[308px] xl:rounded-2xl menu-side:bottom-full menu-side:left-0 menu-side:mb-2",
              // Menu hàng trên cùng: bảng thả xuống dưới ảnh đại diện, mép phải thẳng hàng
              "menu-top:top-full menu-top:right-0 menu-top:mt-2",
              // Dock thu gọn: bảng mở sang phải icon, đáy ngang thẻ
              "xl:dock-collapsed:bottom-0 xl:dock-collapsed:left-full xl:dock-collapsed:mb-0 xl:dock-collapsed:ml-3",
            )}
          >
            <span aria-hidden="true" className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-strong xl:hidden" />
            <div className="mb-2 flex items-center gap-3 rounded-xl border border-line bg-gradient-to-br from-pos-soft to-surface p-3">
              {avatar("size-11 shrink-0 text-base")}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate font-semibold">{name}</span>
                {login && !isAdmin && !plan && <span className="text-xs text-muted">Thành viên</span>}
                {(!login || isAdmin) && (
                  <span className="text-xs text-muted">{!login ? "Chưa bật đăng nhập, chỉ chạy trên máy này" : "Quản trị viên"}</span>
                )}
                {salesOpen && sub && sub.status !== "none" && (
                  <span className={cx("mt-1.5 self-start rounded-md px-2 py-0.5 text-xs font-semibold", plan?.warn ? "bg-event-soft text-event" : "bg-pos-soft text-pos-hover")}>
                    {sub.plan_name} · {sub.status === "expired" ? "đã hết hạn" : "hết hạn"} <span className="font-mono">{fmtDate(sub.end)}</span>
                  </span>
                )}
              </div>
              <button type="button" aria-label="Đóng bảng tài khoản" onClick={() => { setOpen(false); button.current?.focus(); }}
                className="grid size-11 shrink-0 place-items-center rounded-full text-fg-2 hover:bg-raised xl:hidden">
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            {wallet}
            <MenuLink href={ACCOUNT_HREF} active={pathname === ACCOUNT_HREF} icon={<svg {...ICON}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>}>
              Tài khoản
            </MenuLink>
            {salesOpen && (
              <MenuLink href={BILLING_HREF} active={pathname.startsWith(BILLING_HREF)} icon={<svg {...ICON}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>}>
                Gói dịch vụ và hóa đơn
              </MenuLink>
            )}
            <MenuLink href={ACCOUNT_NOTIFY_HREF} active={pathname === ACCOUNT_NOTIFY_HREF} icon={<svg {...ICON}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>}>
              Thông báo
            </MenuLink>
            <MenuLink href={ACCOUNT_SETTINGS_HREF} active={pathname === ACCOUNT_SETTINGS_HREF} icon={<svg {...ICON}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></svg>}>
              Cài đặt
            </MenuLink>
            {isAdmin && (
              <MenuLink href={ADMIN_HREF} active={pathname === ADMIN_HREF} icon={<svg {...ICON}><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6Z" /><polyline points="9 12 11 14 15 10" /></svg>}>
                Quản trị
              </MenuLink>
            )}
            {canLogout && (
              <div className="mt-1 border-t border-line pt-1">
                <LogoutButton className="w-full px-2.5" />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
