"use client";

// Khung Cài đặt theo mockup 28/12/2026: thay thanh menu chính bằng cột menu trái (Quay lại ứng dụng, nhóm Cài đặt, nhóm
// Dịch vụ, tên người dùng ở cuối), nội dung rộng tối đa 754px. Từ 768px cả menu và nội dung nằm trong khung 1024px giữa trang. Dưới 768px menu là ngăn kéo mở bằng nút ☰.
// Thanh menu, chân trang của ứng dụng ẩn ở các trang này (isSettingsPage, `data-frame="settings"`).
import { ArrowLeft, Bell, Cable, CreditCard, Menu, Monitor, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ProfileAvatar } from "@/components/account/ProfileAvatar";
import { cx } from "@/components/ui/Card";
import { ACCOUNT_BROKER_HREF, ACCOUNT_HREF, ACCOUNT_NOTIFY_HREF, ACCOUNT_SECURITY_HREF, ACCOUNT_SETTINGS_HREF, BILLING_HREF, TODAY_HREF } from "@/lib/market";
import { profileName, PROFILE_CHANGED_EVENT } from "@/lib/profile";
import { appReturnHref } from "@/lib/settingsReturn";
import type { UserProfile } from "@/lib/types";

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

function MenuBody({ groups, pathname, login, profile, onNavigate }: {
  groups: { title: string; items: Item[] }[];
  pathname: string;
  login: string | null;
  profile: UserProfile | null;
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
      <div className="mt-auto flex items-center gap-2.5 px-[11px] pt-[22px]">
        <ProfileAvatar profile={profile} login={login} className="size-8 text-xs font-semibold" />
        <div className="min-w-0">
          <p className="m-0 truncate text-sm font-medium">{profileName(profile, login)}</p>
          <p className="m-0 text-[13px] text-muted">Paper2Pro</p>
        </div>
      </div>
    </div>
  );
}

export function SettingsShell({ broker, billing, login, profile: initial, children }: {
  broker: boolean;
  billing: boolean;
  login: string | null;
  profile: UserProfile | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [changed, setChanged] = useState<UserProfile | null>(null);
  const profile = changed ?? initial;
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const onProfile = (e: Event) => setChanged((e as CustomEvent<UserProfile>).detail);
    window.addEventListener(PROFILE_CHANGED_EVENT, onProfile);
    return () => window.removeEventListener(PROFILE_CHANGED_EVENT, onProfile);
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
  const menu = { groups, pathname, login, profile };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl items-stretch overflow-clip bg-bg tabular-nums md:my-8 md:min-h-[calc(100dvh-4rem)] md:w-[calc(100%-2rem)] md:rounded-2xl md:border md:border-line">
      <a href="#settings-main" className="absolute top-2 -left-[9999px] z-50 rounded-lg bg-fg px-3 py-2 text-bg focus:left-2">Bỏ qua tới nội dung</a>
      <aside className="w-[210px] flex-none border-r border-line bg-sunken max-md:hidden">
        <div className="sticky top-8 h-[calc(100dvh-4rem)]"><MenuBody {...menu} /></div>
      </aside>
      <dialog
        ref={drawer}
        aria-label="Menu cài đặt"
        onMouseDown={(e) => { if (e.target === drawer.current) drawer.current.close(); }}
        className="m-0 h-dvh max-h-none w-[245px] max-w-[85vw] border-0 border-r border-line bg-sunken p-0 text-fg backdrop:bg-black/50"
      >
        <MenuBody {...menu} onNavigate={() => drawer.current?.close()} />
      </dialog>
      <main id="settings-main" className="min-w-0 flex-1 px-4 pb-24 md:px-7 md:pt-8">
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
          </div>
          <h1 className="m-0 text-[23px] leading-normal font-semibold tracking-[-0.7px] md:text-[26px]">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
