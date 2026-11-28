"use client";

// Giữ ba tab Đầu tư giả lập (Tổng quan, Sổ lệnh, Lịch sử) cùng sống trên một trang (keep-alive): đổi tab chỉ đổi URL
// bằng history.pushState (Next đồng bộ usePathname, nút Back vẫn dùng được) và ẩn tab không chọn bằng `hidden`, không
// unmount, nên biểu đồ lightweight-charts của Tổng quan giữ nguyên instance.
// - Tab của URL lúc tải trang do server dựng (`children` của layout: page.tsx bọc trong PaperChildTab).
// - Tab còn lại dựng ở trình duyệt khi mở lần đầu (LazyTab): hiện ngay bản cache (lib/paperTabCache.ts) nếu có, rồi tải mới.
// - Quay lại một tab đã mở thì tab tự tải lại số liệu (usePaperTabActivated), không dựng lại.
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { FadeIn } from "@/components/layout/PageTransition";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaper, getPaperHistory, getPaperOrders } from "@/lib/api";
import { isPaperPage, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF } from "@/lib/market";
import { cachedPaperTab, type PaperTab, type PaperTabData } from "@/lib/paperTabCache";
import { usePaperAccount } from "./PaperAccount";
import { PaperHistoryView } from "./PaperHistoryView";
import { PaperOrdersView } from "./PaperOrdersView";
import { PaperOverviewView } from "./PaperOverviewView";

const TABS: PaperTab[] = ["overview", "orders", "history"];
export const PAPER_TAB_HREF: Record<PaperTab, string> = { overview: PAPER_HREF, orders: PAPER_ORDERS_HREF, history: PAPER_HISTORY_HREF };
const TITLE: Record<PaperTab, string> = { overview: "Đầu tư giả lập", orders: "Sổ lệnh giả lập", history: "Lịch sử giả lập" };

export function paperTabOf(pathname: string): PaperTab {
  if (pathname === PAPER_ORDERS_HREF) return "orders";
  if (pathname === PAPER_HISTORY_HREF) return "history";
  return "overview";
}

const Ctx = createContext<{ active: PaperTab; setChildTab: (t: PaperTab) => void } | null>(null);

/** Tab có đang hiện không. Ngoài shell (không có context) coi như luôn hiện. */
export function usePaperTabActive(tab: PaperTab): boolean {
  const c = useContext(Ctx);
  return c ? c.active === tab : true;
}

/** Gọi `cb` mỗi lần quay lại tab này (ẩn → hiện), không gọi lúc mount. Dùng để tải lại số liệu cho tab giữ sống. */
export function usePaperTabActivated(tab: PaperTab, cb: () => void) {
  const active = usePaperTabActive(tab);
  const prev = useRef(active);
  const fn = useRef(cb);
  useEffect(() => { fn.current = cb; });
  useEffect(() => {
    if (active && !prev.current) fn.current();
    prev.current = active;
  }, [active]);
}

/** Bấm link sang tab khác của Đầu tư giả lập khi đang ở trang này: đổi URL tại chỗ, không điều hướng Next (không
 *  unmount). Giữ `?tai-khoan=` đang xem. Bấm kèm phím (mở tab mới...) thì để trình duyệt tự xử lý. */
export function onPaperTabClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const path = href.split("?")[0];
  if (!TABS.some((t) => PAPER_TAB_HREF[t] === path)) return;
  if (!isPaperPage(window.location.pathname)) return;   // từ trang khác thì điều hướng Next bình thường
  e.preventDefault();
  const url = `${path}${window.location.search}`;
  if (url !== `${window.location.pathname}${window.location.search}`) window.history.pushState(null, "", url);
}

/** page.tsx bọc nội dung server dựng: báo cho shell biết `children` hiện là tab nào. */
export function PaperChildTab({ tab, children }: { tab: PaperTab; children: ReactNode }) {
  const c = useContext(Ctx);
  const set = c?.setChildTab;
  useLayoutEffect(() => { set?.(tab); }, [set, tab]);
  return <>{children}</>;
}

function TabSkeleton() {
  return (
    <main aria-busy="true" className="flex min-h-[60vh] flex-col gap-4 sm:gap-5">
      <Card className="min-h-[60vh]"><Skeleton /><Skeleton /><Skeleton /></Card>
    </main>
  );
}

/** Tab dựng ở trình duyệt khi mở lần đầu: bản cache hiện ngay (0ms), số mới về thì thay. */
function LazyTab<T extends PaperTab>({ tab, account }: { tab: T; account: string | null }) {
  const [state, setState] = useState<{ data: PaperTabData[T] | null; fresh: boolean }>(() => ({ data: cachedPaperTab(tab, account), fresh: false }));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load: Promise<unknown> = tab === "overview" ? getPaper(undefined, account)
      : tab === "orders" ? getPaperOrders("all", undefined, account).then((r) => r.orders)
        : getPaperHistory(account);
    load.then((d) => { if (alive) setState({ data: d as PaperTabData[T], fresh: true }); })
      .catch((err: unknown) => { if (alive) setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); });
    return () => { alive = false; };
  }, [tab, account]);
  const { data, fresh } = state;
  if (!data) {
    return error ? <p role="alert" className="m-0 text-sm text-neg">{error}</p> : <TabSkeleton />;
  }
  if (tab === "overview") {
    // Tổng quan không dựng lại khi số mới về (giữ biểu đồ): nhận số mới qua `latest`
    return <PaperOverviewView initial={data as PaperTabData["overview"]} latest={fresh ? data as PaperTabData["overview"] : null} />;
  }
  // Sổ lệnh, Lịch sử không có biểu đồ: bản cache rồi bản mới dựng lại một lần (key)
  if (tab === "orders") return <PaperOrdersView key={fresh ? "fresh" : "cache"} initial={data as PaperTabData["orders"]} />;
  return <PaperHistoryView key={fresh ? "fresh" : "cache"} data={data as PaperTabData["history"]} />;
}

/** Bọc nội dung các tab trong layout của Đầu tư giả lập. */
export function PaperTabShell({ children }: { children: ReactNode }) {
  const active = paperTabOf(usePathname());
  const account = usePaperAccount();
  // Tab mà `children` (server dựng) đang chứa: lúc tải là tab của URL; điều hướng Next thật (link từ trang khác) thì
  // page.tsx mới báo lại qua PaperChildTab
  const [childTab, setChildTab] = useState<PaperTab>(active);
  const [visited, setVisited] = useState<ReadonlySet<PaperTab>>(() => new Set([active]));
  if (!visited.has(active)) setVisited(new Set(visited).add(active));
  useEffect(() => { document.title = `${TITLE[active]} · Wyckoff Agent`; }, [active]);
  const ctx = useMemo(() => ({ active, setChildTab }), [active]);
  return (
    <Ctx.Provider value={ctx}>
      {TABS.map((t) => {
        const content = t === childTab ? children
          : visited.has(t) ? <LazyTab key={t === "overview" ? t : `${t}|${account ?? ""}`} tab={t} account={account} /> : null;
        if (!content) return null;
        return (
          // Mờ dần + trượt nhẹ lên 180ms mỗi lần tab hiện ra (FadeIn); tab ẩn vẫn sống, chỉ `hidden`
          <FadeIn key={t} trigger={t === active ? "on" : "off"} className={cx("flex min-w-0 flex-col gap-4 sm:gap-5", t !== active && "hidden")}>
            {content}
          </FadeIn>
        );
      })}
    </Ctx.Provider>
  );
}
