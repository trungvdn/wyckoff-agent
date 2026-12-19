// Thanh điều hướng dính đỉnh của trang giới thiệu: logo, nhãn VN Stock, 4 mục trên trang, Đăng nhập và nút chơi thử.
// Server Component; menu màn hẹp dùng <details> nên không cần JavaScript, nút chuyển nền là client.
import { MobileMenu } from "./MobileMenu";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import { LOGIN_HREF } from "@/lib/market";
import { LandingThemeToggle } from "./LandingThemeToggle";
import type { LandingCtas } from "./landingData";
import { FOCUS, WRAP } from "./parts";

export const NAV_LINKS: [string, string][] = [
  ["#lo-trinh", "Lộ trình"],
  ["#tinh-nang", "Tính năng"],
  ["#dau-tu-gia-lap", "Đầu tư giả lập"],
  ["#thu-thach", "Thử thách"],
];

export function LandingNav({ cta }: { cta: LandingCtas }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className={`${WRAP} flex h-16 items-center gap-2 sm:gap-4`}>
        <Link href="#" aria-label="Paper2Pro, về đầu trang" className={`flex min-h-11 shrink-0 items-center gap-2 rounded-md ${FOCUS}`}>
          <Paper2ProLogo />
          <span className="hidden rounded-md border border-line-strong px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-muted uppercase sm:inline">VN Stock</span>
        </Link>
        <nav aria-label="Mục trên trang" className="mx-auto hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map(([href, label]) => (
            <a key={href} href={href} className={`rounded-lg px-3.5 py-2.5 text-[15px] font-medium text-fg-2 transition-colors duration-150 hover:bg-sunken hover:text-fg ${FOCUS}`}>{label}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
          <span className="max-sm:hidden"><LandingThemeToggle authenticated={cta.authenticated} /></span>
          {!cta.authenticated && (
            <Link href={LOGIN_HREF} className={`${FOCUS} inline-flex items-center text-muted hover:text-fg min-h-11 px-4 text-[15px] max-sm:hidden`}>Đăng nhập</Link>
          )}
          <Link href={cta.nav.href} className={`${FOCUS} inline-flex min-h-11 items-center px-2 text-[15px] font-semibold text-path-4 hover:underline sm:px-4`}>
            <span className="sm:hidden">{cta.nav.short}</span><span className="hidden sm:inline">{cta.nav.label}</span>
          </Link>
          <MobileMenu>
            <summary aria-label="Mở menu mục trên trang" className={`grid size-11 cursor-pointer list-none place-items-center rounded-xl border border-line bg-surface text-fg-2 transition-colors duration-150 hover:border-line-strong hover:text-fg [&::-webkit-details-marker]:hidden ${FOCUS}`}>
              <Menu className="size-5" aria-hidden="true" />
            </summary>
            <nav aria-label="Mục trên trang (màn hẹp)" className="absolute right-0 mt-2 grid w-56 gap-0.5 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
              {NAV_LINKS.map(([href, label]) => (
                <a key={href} href={href} className={`flex min-h-11 items-center rounded-lg px-3 text-[15px] font-medium text-fg-2 hover:bg-sunken hover:text-fg ${FOCUS}`}>{label}</a>
              ))}
              <div className="flex items-center justify-between border-t border-line px-3 pt-1.5 text-[15px] font-medium text-fg-2 sm:hidden">
                Nền sáng / tối<LandingThemeToggle authenticated={cta.authenticated} />
              </div>
              {!cta.authenticated && (
                <Link href={LOGIN_HREF} className={`flex min-h-11 items-center rounded-lg border-t border-line px-3 text-[15px] font-semibold text-fg hover:bg-sunken sm:hidden ${FOCUS}`}>Đăng nhập</Link>
              )}
            </nav>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
