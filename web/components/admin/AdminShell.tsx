"use client";

// Khung Quản trị (#42) theo mockup đã duyệt 31/12/2026: menu trái riêng thay thanh điều hướng của ứng dụng, đầu trang có tên mục,
// đổi Sáng / Tối, tìm tài khoản. Dữ liệu GET /api/admin tải một lần ở layout, các trang con đọc qua `useAdmin`; đổi mục hoặc
// xong một thao tác thì tải lại phía sau (router.refresh), không xóa số đang xem.
import { ArrowLeft, Bot, ChartColumn, Contrast, LayoutDashboard, Mail, MessageSquareText, ScrollText, Search, TrendingUp, Trophy, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import { cx } from "@/components/ui/Card";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { type UserFilter } from "@/lib/admin";
import { updateUserSettings } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import {
  ADMIN_AGENT_HREF, ADMIN_CONTESTS_HREF, ADMIN_FEEDBACK_HREF, ADMIN_HREF, ADMIN_INVITES_HREF, ADMIN_LOG_HREF, ADMIN_PAPER_HREF,
  ADMIN_REVENUE_HREF, ADMIN_USERS_HREF, TODAY_HREF,
} from "@/lib/market";
import { appReturnHref } from "@/lib/settingsReturn";
import { applyChoice, parseChoice } from "@/lib/theme";
import type { AdminContest, AdminData } from "@/lib/types";
import { useTheme } from "@/lib/useTheme";
import { ConfirmDialog, errText, INPUT, type Confirm } from "./ui";
import { UserDrawer } from "./UserDrawer";

type AdminContextValue = {
  data: AdminData;
  /** null: không tải được danh sách giải */
  contests: AdminContest[] | null;
  self: string | null;
  /** Lúc server đọc dữ liệu, để tính số giờ quá hạn giống nhau ở server và trình duyệt */
  now: string;
  refresh: () => void;
  refreshing: boolean;
  say: (text: string, tone?: ToastMessage["tone"]) => void;
  confirm: (c: Confirm) => void;
  openUser: (login: string) => void;
  query: string;
  filter: UserFilter;
  setFilter: (f: UserFilter) => void;
  /** Góp ý đang mở; null: góp ý đầu danh sách */
  feedbackId: number | null;
  setFeedbackId: (id: number | null) => void;
};

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const v = useContext(AdminContext);
  if (!v) throw new Error("useAdmin chỉ dùng trong AdminShell");
  return v;
}

type NavItem = { href: string; label: string; icon: LucideIcon; count?: number };

const noSubscribe = () => () => {};

export function AdminShell({ data, contests, self, now, children }: {
  data: AdminData; contests: AdminContest[] | null; self: string | null; now: string; children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const theme = useTheme();
  const back = useSyncExternalStore(noSubscribe, appReturnHref, () => TODAY_HREF);
  const [refreshing, startTransition] = useTransition();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [ask, setAsk] = useState<Confirm | null>(null);
  const [user, setUser] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [feedbackId, setFeedbackId] = useState<number | null>(null);
  const rail = useRef<HTMLElement>(null);

  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);
  const say = useCallback((text: string, tone?: ToastMessage["tone"]) => setToast({ id: Date.now(), text, tone }), []);

  // Đổi mục: tải lại số liệu phía sau (layout không tự tải lại), và đưa mục đang mở vào tầm nhìn của hàng menu ngang
  const last = useRef(pathname);
  useEffect(() => {
    rail.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    if (last.current === pathname) return;
    last.current = pathname;
    refresh();
  }, [pathname, refresh]);

  const groups: { title: string; items: NavItem[] }[] = [
    { title: "Theo dõi", items: [
      { href: ADMIN_HREF, label: "Tổng quan", icon: LayoutDashboard },
      { href: ADMIN_LOG_HREF, label: "Nhật ký", icon: ScrollText },
    ] },
    { title: "Khách hàng", items: [
      { href: ADMIN_USERS_HREF, label: "Người dùng", icon: UsersRound },
      { href: ADMIN_INVITES_HREF, label: "Mã mời", icon: Mail, count: data.invite_requests.filter((r) => r.status === "pending").length },
      { href: ADMIN_FEEDBACK_HREF, label: "Góp ý", icon: MessageSquareText, count: data.feedback.waiting },
    ] },
    { title: "Kinh doanh", items: [
      { href: ADMIN_REVENUE_HREF, label: "Doanh thu", icon: ChartColumn },
      { href: ADMIN_AGENT_HREF, label: "Chi phí Agent", icon: Bot },
    ] },
    { title: "Sản phẩm", items: [
      { href: ADMIN_PAPER_HREF, label: "Đầu tư giả lập", icon: TrendingUp },
      { href: ADMIN_CONTESTS_HREF, label: "Giải đấu", icon: Trophy, count: contests?.filter((c) => c.status === "review").length },
    ] },
  ];
  const title = groups.flatMap((g) => g.items).find((i) => i.href === pathname)?.label ?? "Quản trị";

  async function flipTheme() {
    const before = parseChoice(document.documentElement.getAttribute("data-theme-choice"));
    const next = theme === "light" ? "dark" : "light";
    applyChoice(next);
    try {
      await updateUserSettings({ theme: next });
    } catch (err) {
      applyChoice(before);
      say(errText(err), "error");
    }
  }

  function search(value: string) {
    setQuery(value);
    setFilter("all");
    if (value && pathname !== ADMIN_USERS_HREF) router.push(ADMIN_USERS_HREF);
  }

  const value = useMemo<AdminContextValue>(() => ({
    data, contests, self, now, refresh, refreshing, say, confirm: setAsk, openUser: setUser, query, filter, setFilter, feedbackId, setFeedbackId,
  }), [data, contests, self, now, refresh, refreshing, say, query, filter, feedbackId]);

  const selected = user == null ? undefined : data.users.find((u) => u.login === user);
  const row = "flex h-[38px] flex-none items-center gap-[11px] rounded-lg px-2.5 font-medium whitespace-nowrap no-underline transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn max-[820px]:h-11";
  const themeLabel = theme === "light" ? "Đổi sang giao diện tối" : "Đổi sang giao diện sáng";

  return (
    <AdminContext.Provider value={value}>
      <div className="flex min-h-dvh bg-bg text-sm text-fg tabular-nums max-[820px]:flex-col">
        <a href="#admin-main" className="absolute top-2 -left-[9999px] z-50 rounded-lg bg-fg px-3 py-2 text-bg focus:left-2">Bỏ qua tới nội dung</a>
        <nav
          ref={rail} aria-label="Menu quản trị"
          className="sticky top-0 flex h-dvh w-[236px] flex-none flex-col overflow-y-auto border-r border-line bg-sunken px-3 pt-[18px] pb-3 max-[820px]:relative max-[820px]:h-auto max-[820px]:w-full max-[820px]:flex-row max-[820px]:items-center max-[820px]:gap-1 max-[820px]:overflow-x-auto max-[820px]:border-r-0 max-[820px]:border-b max-[820px]:py-2"
        >
          <div className="px-2 pb-5 max-[820px]:hidden"><Paper2ProLogo /></div>
          {groups.map((g) => (
            <div key={g.title} className="mb-4 flex flex-none flex-col gap-px max-[820px]:mb-0 max-[820px]:flex-row">
              <p className="m-0 px-2.5 pb-1.5 text-xs text-faint max-[820px]:hidden">{g.title}</p>
              {g.items.map(({ href, label, icon: Icon, count }) => {
                const on = href === pathname;
                return (
                  <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cx(row, on ? "bg-raised text-fg" : "text-muted hover:bg-grid hover:text-fg")}>
                    <Icon aria-hidden="true" className="size-[18px] flex-none" strokeWidth={1.75} />
                    {label}
                    {count ? (
                      <span className="ml-auto rounded-full bg-event px-[7px] text-xs leading-[18px] font-semibold text-bg">
                        {fmtInt(count)}<span className="sr-only"> việc chờ</span>
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
          <div className="mt-auto flex-none border-t border-line pt-2.5 max-[820px]:order-first max-[820px]:mt-0 max-[820px]:border-t-0 max-[820px]:pt-0">
            <Link href={back} className={cx(row, "text-muted hover:bg-grid hover:text-fg max-[820px]:min-w-11 max-[820px]:justify-center")}>
              <ArrowLeft aria-hidden="true" className="size-[18px] flex-none" strokeWidth={1.75} />
              <span className="max-[820px]:sr-only">Về ứng dụng</span>
            </Link>
          </div>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex w-full max-w-[1440px] flex-wrap items-center gap-3 px-7 py-4 max-[820px]:px-4 max-[820px]:py-3.5">
            <h1 className="m-0 mr-auto text-xl font-semibold tracking-[-0.01em]">{title}</h1>
            {data.gateway === "sandbox" && (
              <span className="rounded-full border border-dashed border-event px-2.5 py-[3px] text-xs font-medium whitespace-nowrap text-event max-[820px]:order-8 max-[820px]:mr-[30%]">
                Cổng giả lập: chưa có doanh thu thật
              </span>
            )}
            <button
              type="button" aria-label={themeLabel} title={themeLabel} onClick={() => void flipTheme()}
              className="grid size-10 cursor-pointer place-items-center rounded-lg border border-line-strong text-muted transition-colors hover:border-muted hover:text-fg max-[820px]:size-11"
            >
              <Contrast aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
            </button>
            {data.auth_enabled && (
              <label className="relative block max-[820px]:order-9 max-[820px]:w-full">
                <span className="sr-only">Tìm tài khoản theo email</span>
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" strokeWidth={1.75} />
                <input
                  type="search" value={query} onChange={(e) => search(e.target.value)} placeholder="Tìm tài khoản theo email" autoComplete="off"
                  className={cx(INPUT, "w-[280px] pl-[38px] max-[820px]:w-full")}
                />
              </label>
            )}
          </header>
          <main id="admin-main" aria-busy={refreshing} className="flex w-full max-w-[1440px] min-w-0 flex-col gap-4 px-7 pt-1 pb-10 max-[820px]:px-4 max-[820px]:pt-0 max-[820px]:pb-8">
            {children}
          </main>
        </div>
      </div>
      {selected && <UserDrawer key={selected.login} user={selected} onClose={() => setUser(null)} />}
      {ask && <ConfirmDialog key={ask.title} ask={ask} onClose={() => setAsk(null)} />}
      <Toast toast={toast} />
    </AdminContext.Provider>
  );
}
