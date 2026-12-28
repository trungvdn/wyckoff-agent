"use client";

// Khung Cài đặt theo mockup 28/12/2026: thay thanh menu chính bằng cột menu cố định ở mép trái (Quay lại ứng dụng, nhóm Cài
// đặt, nhóm Dịch vụ, dòng tên ở cuối mở popup hồ sơ), nội dung một cột rộng tối đa 754px căn giữa phần còn lại. Dưới 768px menu
// là ngăn kéo mở bằng nút ☰, popup hồ sơ mở từ ảnh tròn ở góc phải.
// Thanh menu, chân trang của ứng dụng ẩn ở các trang này (isSettingsPage, `data-frame="settings"`).
import { ArrowLeft, Bell, Cable, CreditCard, Menu, Monitor, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccountMenu, type AccountMenuProps } from "@/components/account/AccountMenu";
import { SeedWalletRow } from "@/components/games/arcade/SeedWalletRow";
import { cx } from "@/components/ui/Card";
import { getSubscription } from "@/lib/api";
import { ACCOUNT_BROKER_HREF, ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SECURITY_HREF, ACCOUNT_SETTINGS_HREF, BILLING_CHANGED_EVENT, BILLING_HREF, TODAY_HREF } from "@/lib/market";
import { PROFILE_CHANGED_EVENT } from "@/lib/profile";
import { appReturnHref } from "@/lib/settingsReturn";
import type { Subscription, UserProfile } from "@/lib/types";

type Item = { href: string; label: string; icon: LucideIcon };

const SETTINGS: Item[] = [
  { href: ACCOUNT_HREF, label: "Tài khoản", icon: UserRound },
  { href: ACCOUNT_SECURITY_HREF, label: "Bảo mật", icon: ShieldCheck },
  { href: ACCOUNT_NOTIFY_HREF, label: "Thông báo", icon: Bell },
  { href: ACCOUNT_SETTINGS_HREF, label: "Giao diện", icon: Monitor },
];
const BROKER: Item = { href: ACCOUNT_BROKER_HREF, label: "Kết nối DNSE", icon: Cable };
const BILLING: Item = { href: BILLING_HREF, label: "Gói dịch vụ", icon: CreditCard };

const ROW = "flex min-h-[41px] items-center gap-3 rounded-[9px] px-[13px] py-2 text-sm no-underline transition-colors hover:bg-raised max-md:min-h-11";
const noSubscribe = () => () => {};

function MenuBody({ groups, pathname, account, onNavigate }: {
  groups: { title: string; items: Item[] }[];
  pathname: string;
  /** Popup hồ sơ ở dòng tên; null khi không đọc được tài khoản */
  account: AccountMenuProps | null;
  onNavigate?: () => void;
}) {
  const back = useSyncExternalStore(noSubscribe, appReturnHref, () => TODAY_HREF);
  return (
    <div className="flex h-full flex-col overflow-y-auto px-[13px] py-5">
      <Link href={back} onClick={onNavigate} className={cx(ROW, "mb-[9px] flex-none text-muted")}>
        <ArrowLeft aria-hidden="true" className="size-[18px] flex-none" strokeWidth={1.7} />
        Quay lại ứng dụng
      </Link>
      <nav aria-label="Cài đặt" className="flex-none">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="mx-[13px] mt-[26px] mb-2.5 text-xs font-semibold text-muted">{g.title}</p>
            <ul className="m-0 flex list-none flex-col gap-[3px] p-0">
              {g.items.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== ACCOUNT_HREF && pathname.startsWith(`${href}/`));
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cx(ROW, "text-fg", active && "bg-raised font-semibold")}
                    >
                      <Icon aria-hidden="true" className="size-[18px] flex-none" strokeWidth={1.7} />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {account && (
        // Chọn một mục trong popup mở từ ngăn kéo thì đóng luôn ngăn kéo
        <div className="mt-auto flex-none pt-[22px]" onClick={(e) => { if ((e.target as Element).closest("a")) onNavigate?.(); }}>
          <AccountMenu {...account} variant="row" />
        </div>
      )}
    </div>
  );
}

export function SettingsShell({ broker, billing, account, sub: initialSub, profile: initial, children }: {
  broker: boolean;
  billing: boolean;
  account: Pick<AccountMenuProps, "login" | "isAdmin" | "canLogout"> | null;
  sub: Subscription | null;
  profile: UserProfile | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [newSub, setNewSub] = useState<Subscription | null>(null);
  const [changed, setChanged] = useState<UserProfile | null>(null);
  const profile = changed ?? initial;
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const onProfile = (e: Event) => setChanged((e as CustomEvent<UserProfile>).detail);
    window.addEventListener(PROFILE_CHANGED_EVENT, onProfile);
    return () => window.removeEventListener(PROFILE_CHANGED_EVENT, onProfile);
  }, []);
  // Trang Gói dịch vụ báo vừa thanh toán xong: đọc lại gói cho popup hồ sơ, như thanh menu chính (Sidebar)
  useEffect(() => {
    const ctrl = new AbortController();
    const load = () => { getSubscription(ctrl.signal).then(setNewSub).catch(() => {}); };
    window.addEventListener(BILLING_CHANGED_EVENT, load);
    return () => { ctrl.abort(); window.removeEventListener(BILLING_CHANGED_EVENT, load); };
  }, []);
  // Kéo rộng cửa sổ khi ngăn kéo đang mở: đóng lại, vì cột menu cố định đã hiện
  useEffect(() => {
    const wide = matchMedia("(min-width: 768px)");
    const close = () => { if (wide.matches) drawer.current?.close(); };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  const service = [broker && BROKER, billing && BILLING].filter((x): x is Item => !!x);
  const groups = [{ title: "Cài đặt", items: SETTINGS }, ...(service.length ? [{ title: "Dịch vụ", items: service }] : [])];
  // Mở thẳng bằng đường dẫn mục đang ẩn (Kết nối DNSE với người dùng thường) thì tiêu đề vẫn đúng tên mục
  const title = [...SETTINGS, BROKER, BILLING].find((i) => pathname === i.href || (i.href !== ACCOUNT_HREF && pathname.startsWith(`${i.href}/`)))?.label ?? "Tài khoản";
  const accountMenu = account && { ...account, profile, sub: newSub ?? initialSub, wallet: <SeedWalletRow /> };
  const menu = { groups, pathname, account: accountMenu };

  return (
    <div className="min-h-dvh bg-bg tabular-nums md:pl-[210px] min-[56.3125rem]:pl-[252px]">
      <a href="#settings-main" className="absolute top-2 -left-[9999px] z-50 rounded-lg bg-fg px-3 py-2 text-bg focus:left-2">Bỏ qua tới nội dung</a>
      <aside className="fixed inset-y-0 left-0 z-10 w-[210px] border-r border-line bg-sunken max-md:hidden min-[56.3125rem]:w-[252px]">
        <MenuBody {...menu} />
      </aside>
      <dialog
        ref={drawer}
        aria-label="Menu cài đặt"
        onMouseDown={(e) => { if (e.target === drawer.current) drawer.current.close(); }}
        className="m-0 h-dvh max-h-none w-[245px] max-w-[85vw] border-0 border-r border-line bg-sunken p-0 text-fg backdrop:bg-black/50"
      >
        <MenuBody {...menu} onNavigate={() => drawer.current?.close()} />
      </dialog>
      <main id="settings-main" className="px-4 pb-24 md:px-7 md:pt-8 min-[56.3125rem]:px-12 min-[56.3125rem]:pt-[53px]">
        <div className="mx-auto w-full max-w-[754px]">
          <div className="mb-2 flex items-center gap-2 py-2.5 text-sm text-muted md:hidden">
            <button
              type="button"
              aria-label="Mở menu cài đặt"
              onClick={() => drawer.current?.showModal()}
              className="-ml-2.5 grid size-11 cursor-pointer place-items-center rounded-lg text-fg transition-colors hover:bg-raised"
            >
              <Menu aria-hidden="true" className="size-[18px]" strokeWidth={1.7} />
            </button>
            Cài đặt
            {accountMenu && <div className="ml-auto"><AccountMenu {...accountMenu} variant="avatar" /></div>}
          </div>
          <h1 className="m-0 text-[23px] leading-normal font-semibold tracking-[-0.7px] md:text-[26px]">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
