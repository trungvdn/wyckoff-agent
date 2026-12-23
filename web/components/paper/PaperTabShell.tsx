"use client";

// Giữ sáu tab Đầu tư giả lập (Bảng giá, Đặt lệnh, Danh mục, Sổ lệnh, Tài sản, Lịch sử) cùng sống trên một trang (keep-alive): đổi tab chỉ đổi URL
// bằng history.pushState (Next đồng bộ usePathname, nút Back vẫn dùng được) và ẩn tab không chọn bằng `hidden`, không
// unmount, nên biểu đồ lightweight-charts của Đặt lệnh giữ nguyên instance.
// - Bấm một mã ở Bảng giá (useSendToOrder): chuyển sang Đặt lệnh, URL thêm `?ma=` (bấm ô giá thì thêm `&gia=`), Đặt lệnh
//   nhận mã, giá qua usePaperSymbolRequest.
// - Tab của URL lúc tải trang do server dựng (`children` của layout: page.tsx bọc trong PaperChildTab).
// - Tab còn lại dựng ở trình duyệt khi mở lần đầu (LazyTab): hiện ngay bản cache (lib/paperTabCache.ts) nếu có, rồi tải mới.
// - Quay lại một tab đã mở thì tab tự tải lại số liệu (usePaperTabActivated), không dựng lại.
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { FadeIn } from "@/components/layout/PageTransition";
import { cx } from "@/components/ui/Card";
import { getPaper, getPaperAssets, getPaperBoard, getPaperHistory, getPaperOrders, getPaperPortfolio } from "@/lib/api";
import { isPaperPage, PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, PAPER_PORTFOLIO_HREF, PAPER_PRICE_PARAM, PAPER_RULE_PARAM, PAPER_SYMBOL_PARAM } from "@/lib/market";
import { cachedPaperTab, PAPER_ASSETS_DEFAULT_PERIOD, PAPER_BOARD_DEFAULT_GROUP, type PaperTab, type PaperTabData } from "@/lib/paperTabCache";
import type { PaperSide } from "@/lib/types";
import { idleQueue } from "@/lib/whenIdle";
import { LoadError } from "./LoadError";
import { usePaperAccount } from "./PaperAccount";
import { AssetsSkeleton, HistorySkeleton, PaperAssetsView, PaperBoardView, PaperHistoryView, PaperOrdersView, PaperOverviewView, PaperPortfolioView, PortfolioSkeleton, TabSkeleton, paperTabJobs, preloadPaperTab } from "./lazyViews";

const TABS: PaperTab[] = ["board", "overview", "portfolio", "orders", "assets", "history"];
export const PAPER_TAB_HREF: Record<PaperTab, string> = { board: PAPER_BOARD_HREF, overview: PAPER_HREF, portfolio: PAPER_PORTFOLIO_HREF, orders: PAPER_ORDERS_HREF, history: PAPER_HISTORY_HREF, assets: PAPER_ASSETS_HREF };
const TITLE: Record<PaperTab, string> = { board: "Bảng giá giả lập", overview: "Đặt lệnh giả lập", portfolio: "Danh mục giả lập", orders: "Sổ lệnh giả lập", history: "Lịch sử giả lập", assets: "Tài sản giả lập" };

export function paperTabOf(pathname: string): PaperTab {
  if (pathname === PAPER_BOARD_HREF) return "board";
  if (pathname === PAPER_PORTFOLIO_HREF) return "portfolio";
  if (pathname === PAPER_ORDERS_HREF) return "orders";
  if (pathname === PAPER_HISTORY_HREF) return "history";
  if (pathname === PAPER_ASSETS_HREF) return "assets";
  return "overview";
}

/** Yêu cầu chọn mã cho tab Đặt lệnh (từ Bảng giá); `n` tăng mỗi lần để bấm lại cùng mã vẫn áp dụng. */
export type PaperSymbolRequest = { symbol: string; side: PaperSide | null; price: number | null; quantity: number | null; n: number };

type SendToOrder = (symbol: string, side?: PaperSide, price?: number, quantity?: number) => void;

const Ctx = createContext<{
  active: PaperTab; setChildTab: (t: PaperTab) => void;
  request: PaperSymbolRequest | null; sendToOrder: SendToOrder;
} | null>(null);

/** Mã do Bảng giá gửi sang tab Đặt lệnh (null khi chưa có). */
export function usePaperSymbolRequest(): PaperSymbolRequest | null {
  return useContext(Ctx)?.request ?? null;
}

/** Chuyển sang tab Đặt lệnh với mã (chiều lệnh, giá, khối lượng) chọn sẵn, giữ `?tai-khoan=`, thêm `?ma=` (`&gia=`) cho nút Back
 *  và tải lại (khối lượng không nằm trong URL). */
export function useSendToOrder(): SendToOrder {
  return useContext(Ctx)?.sendToOrder ?? (() => undefined);
}

/** Query của tab khác: giữ tài khoản đang xem, bỏ `?ma=`, `?gia=` (chỉ dành cho lúc mở Đặt lệnh từ Bảng giá). */
function tabSearch(): string {
  const q = new URLSearchParams(window.location.search);
  q.delete(PAPER_SYMBOL_PARAM);
  q.delete(PAPER_PRICE_PARAM);
  q.delete(PAPER_RULE_PARAM);
  const s = q.toString();
  return s ? `?${s}` : "";
}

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
  const url = `${path}${tabSearch()}`;
  if (url !== `${window.location.pathname}${window.location.search}`) window.history.pushState(null, "", url);
}

/** page.tsx bọc nội dung server dựng: báo cho shell biết `children` hiện là tab nào. */
export function PaperChildTab({ tab, children }: { tab: PaperTab; children: ReactNode }) {
  const c = useContext(Ctx);
  const set = c?.setChildTab;
  useLayoutEffect(() => { set?.(tab); }, [set, tab]);
  return <>{children}</>;
}

/** Tab dựng ở trình duyệt khi mở lần đầu: bản cache hiện ngay (0ms), số mới về thì thay. */
function LazyTab<T extends PaperTab>({ tab, account }: { tab: T; account: string | null }) {
  const [state, setState] = useState<{ data: PaperTabData[T] | null; fresh: boolean }>(() => ({ data: cachedPaperTab(tab, account), fresh: false }));
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);   // tăng khi bấm Thử lại: chạy lại việc tải
  useEffect(() => { preloadPaperTab(tab).catch(() => undefined); }, [tab]);   // gói JS của tab, song song với số liệu
  useEffect(() => {
    let alive = true;
    const load: Promise<unknown> = tab === "board" ? getPaperBoard(cachedPaperTab("board", account)?.group ?? PAPER_BOARD_DEFAULT_GROUP, account)
      : tab === "overview" ? getPaper(undefined, account)
      : tab === "portfolio" ? getPaperPortfolio(account)
      : tab === "orders" ? getPaperOrders("all", undefined, account).then((r) => r.orders)
        : tab === "history" ? getPaperHistory(account, cachedPaperTab("history", account)?.review.period, cachedPaperTab("history", account)?.review.symbol)
          : getPaperAssets(cachedPaperTab("assets", account)?.period ?? PAPER_ASSETS_DEFAULT_PERIOD, account);
    load.then((d) => { if (alive) setState({ data: d as PaperTabData[T], fresh: true }); })
      .catch((err: unknown) => { if (alive) setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); });
    return () => { alive = false; };
  }, [tab, account, attempt]);
  const { data, fresh } = state;
  if (!data) {
    return error
      ? <LoadError message={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />
      : tab === "assets" ? <AssetsSkeleton /> : tab === "portfolio" ? <PortfolioSkeleton /> : tab === "history" ? <HistorySkeleton /> : <TabSkeleton />;
  }
  if (tab === "overview") {
    // Tổng quan không dựng lại khi số mới về (giữ biểu đồ): nhận số mới qua `latest`
    return <PaperOverviewView initial={data as PaperTabData["overview"]} latest={fresh ? data as PaperTabData["overview"] : null} />;
  }
  if (tab === "portfolio") return <PaperPortfolioView initial={data as PaperTabData["portfolio"]} latest={fresh ? data as PaperTabData["portfolio"] : null} />;
  // Sổ lệnh không có biểu đồ: bản cache rồi bản mới dựng lại một lần (key)
  if (tab === "board") return <PaperBoardView initial={data as PaperTabData["board"]} latest={fresh ? data as PaperTabData["board"] : null} />;
  if (tab === "orders") return <PaperOrdersView key={fresh ? "fresh" : "cache"} initial={data as PaperTabData["orders"]} />;
  // Lịch sử, Tài sản có biểu đồ: không dựng lại khi số mới về, nhận qua `latest` như Tổng quan
  if (tab === "history") return <PaperHistoryView initial={data as PaperTabData["history"]} latest={fresh ? data as PaperTabData["history"] : null} />;
  return <PaperAssetsView initial={data as PaperTabData["assets"]} latest={fresh ? data as PaperTabData["assets"] : null} />;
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
  // Gói JS của các tab khác tải lần lượt lúc trang rảnh: lần tải đầu nhẹ mà bấm sang tab vẫn hiện ngay
  useEffect(() => idleQueue(paperTabJobs()), []);
  useEffect(() => { document.title = `${TITLE[active]} · Paper2Pro`; }, [active]);
  const [request, setRequest] = useState<PaperSymbolRequest | null>(null);
  const sendToOrder = useCallback<SendToOrder>((symbol, side, price, quantity) => {
    setRequest((r) => ({ symbol, side: side ?? null, price: price ?? null, quantity: quantity ?? null, n: (r?.n ?? 0) + 1 }));
    const q = new URLSearchParams(window.location.search);
    q.set(PAPER_SYMBOL_PARAM, symbol);
    if (price != null) q.set(PAPER_PRICE_PARAM, String(price));
    else q.delete(PAPER_PRICE_PARAM);
    window.history.pushState(null, "", `${PAPER_HREF}?${q.toString()}`);
    window.scrollTo({ top: 0 });
  }, []);
  const ctx = useMemo(() => ({ active, setChildTab, request, sendToOrder }), [active, request, sendToOrder]);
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
