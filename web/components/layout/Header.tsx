"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { cx } from "@/components/ui/Card";
import { TradeButtons } from "@/components/portfolio/TradeButtons";
import { WatchToggle } from "@/components/watchlist/WatchButton";
import { ACCOUNT_HREF, ADMIN_HREF, BILLING_HREF, COURSE_HREF, fundamentalHref, GEM_SHOP_HREF, isFundamentalPage, isReadingPage, readingHref, JOURNEY_HREF, MARKET_HREF, NOTIFICATIONS_HREF, OVERVIEW_HREF, HOLDING_HREF, DIVIDEND_HREF, isBarePage, isGamePage, PAPER_HREF, PORTFOLIO_HREF, SCREENER_HREF, SYMBOL_RE, TIMEFRAMES, TODAY_HREF, UNSUPPORTED_TF_HINT, normalizeSymbol, parseTimeframe, symbolHref } from "@/lib/market";
import type { Timeframe } from "@/lib/types";
import { beginWorkspaceNav } from "@/lib/workspaceNav";
import { useStatus } from "./StatusContext";

/** `fundamental`: đang ở mục con Phân tích cơ bản, đổi mã thì ở lại mục con này.
 *  `compact`: ô gọn (cao 36px) để nằm cùng hàng với tiêu đề trang, không chiếm một hàng riêng.
 *  `terminal`: ô hẹp trong thanh mã của Phương pháp Wyckoff (StockHeader), cao 32px ở màn rộng; `inputId` riêng để không
 *  trùng id với ô ở hàng tiêu đề trang (hàng đó ẩn bằng CSS trên trang này). */
export function TickerForm({ current, tf, fundamental = false, reading = false, compact = false, terminal = false, inputId = "ticker" }: {
  current: string; tf: Timeframe; fundamental?: boolean; reading?: boolean; compact?: boolean; terminal?: boolean; inputId?: string;
}) {
  const router = useRouter();
  const { setStatus } = useStatus();
  const [value, setValue] = useState(current);
  // Đổi mã (kể cả Back / Forward) thì đặt lại ô nhập theo mã mới. Không dùng key={symbol} để dựng lại form:
  // bản production giữ lại form cũ khi gửi form trong transition, header hiện hai ô mã.
  const [shown, setShown] = useState(current);
  if (shown !== current) {
    setShown(current);
    setValue(current);
  }
  const [, startTransition] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    const s = value.trim().toUpperCase();
    if (!SYMBOL_RE.test(s)) {
      setStatus({ kind: "error", text: "Mã gồm 3–10 ký tự chữ hoặc số" });
      return;
    }
    if (s === current) return;
    const href = fundamental ? fundamentalHref(s) : reading ? readingHref(s, tf) : symbolHref(s, tf);
    beginWorkspaceNav(href); // trang Wyckoff: tô mã mới ở Watchlist, làm mờ dữ liệu cũ trong lúc chờ
    startTransition(() => router.push(href));
  }

  return (
    <form
      role="search"
      autoComplete="off"
      onSubmit={submit}
      className={cx(
        "flex items-center rounded-lg border border-line-strong bg-surface transition-colors focus-within:border-pos",
        terminal ? "h-10 w-full min-w-0 gap-1.5 pr-0.5 pl-2 sm:pl-2.5 wide:h-8 wide:w-[132px] wide:flex-none"
          : compact ? "h-10 min-w-32 flex-1 gap-2 pr-0.5 pl-3 sm:w-[190px] sm:flex-none" : "h-11 w-full gap-2.5 pr-1 pl-3.5 sm:w-[220px]",
      )}
    >
      <label htmlFor={inputId} className={cx("text-muted", terminal ? "sr-only text-xs sm:not-sr-only" : "text-[13px]")}>Mã</label>
      <input
        id={inputId}
        value={value}
        onChange={(e) => setValue(e.target.value.toUpperCase())}
        maxLength={10}
        spellCheck={false}
        autoCapitalize="characters"
        placeholder="VD: HPG"
        aria-describedby={`${inputId}-hint`}
        className={cx("min-w-0 flex-1 border-0 bg-transparent font-mono font-semibold uppercase outline-none placeholder:font-normal placeholder:text-faint", terminal ? "h-8 text-sm" : "h-9 text-[15px]")}
      />
      <button type="submit" aria-label="Phân tích mã" className={cx("grid flex-none cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg", terminal ? "size-9 wide:size-7" : "size-9")}>
        <svg width={terminal ? 16 : 18} height={terminal ? 16 : 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <line x1="20" y1="20" x2="16" y2="16" />
        </svg>
      </button>
      <span id={`${inputId}-hint`} className="sr-only">Nhập mã rồi nhấn Enter. Mã DEMO dùng dữ liệu tổng hợp.</span>
    </form>
  );
}

/** Nhãn ngắn trên thanh tiêu đề; tên đầy đủ ở `title` và cho trình đọc màn hình. */
const TF_SHORT: Record<string, string> = { "15m": "15p", "1H": "1H", "1D": "1D", "1W": "1W" };

/** Chọn khung thời gian dạng segmented control: một khối viền, mục đang chọn nổi lên. Nằm giữa thanh mã của trang
 *  Phương pháp Wyckoff (StockHeader). */
/** `terminal`: bản gọn trong thanh mã (nút 36px ở màn chạm, 28px ở màn rộng). */
export function TimeframeNav({ symbol, tf, terminal = false }: { symbol: string; tf: Timeframe; terminal?: boolean }) {
  const seg = terminal
    ? "flex h-9 min-w-9 items-center justify-center rounded-md px-2 font-mono text-xs font-semibold transition-colors wide:h-7 wide:min-w-9"
    : "flex h-10 min-w-0 items-center justify-center rounded-md px-3 font-mono text-[13px] font-semibold transition-colors sm:h-8 sm:min-w-11";
  return (
    <nav aria-label="Khung thời gian" className={cx("gap-0.5 rounded-lg border border-line-strong bg-sunken p-0.5", terminal ? "inline-flex flex-none" : "inline-grid grid-cols-4 sm:inline-flex")}>
      {TIMEFRAMES.map((t) =>
        t.supported ? (
          <Link
            key={t.id}
            href={symbolHref(symbol, t.id as Timeframe)}
            aria-current={t.id === tf ? "page" : undefined}
            aria-label={`Khung ${t.label.toLowerCase()}`}
            title={`Khung ${t.label.toLowerCase()}`}
            className={cx(seg, t.id === tf ? "bg-pos text-on-pos shadow-sm" : "text-fg-2 hover:bg-raised hover:text-fg")}
          >
            {TF_SHORT[t.id] ?? t.label}
          </Link>
        ) : (
          // Thanh mã màn dưới 400px (terminal): bỏ khung chưa hỗ trợ (chỉ là nút mờ) để ô nhập mã còn đủ rộng
          <button key={t.id} type="button" disabled aria-label={`Khung ${t.label.toLowerCase()}: ${UNSUPPORTED_TF_HINT}`} title={UNSUPPORTED_TF_HINT} className={cx(seg, "cursor-not-allowed text-faint/70", terminal && "max-[400px]:hidden")}>
            {TF_SHORT[t.id] ?? t.label}
          </button>
        ),
      )}
    </nav>
  );
}

/** `inline`: nằm trong nhóm bên phải của thanh tiêu đề trang cổ phiếu, không tự đẩy sang phải.
 *  `quietOk`: ẩn khi trạng thái là ok (trang Phương pháp Wyckoff đã ghi thời điểm dữ liệu ở StockHeader), chỉ hiện lúc
 *  đang tải hoặc có lỗi. */
export function StatusPill({ inline = false, quietOk = false }: { inline?: boolean; quietOk?: boolean }) {
  const { status } = useStatus();
  if (quietOk && status.kind === "ok") return null;
  const dot = { loading: "bg-event motion-safe:animate-blink", ok: "bg-pos", error: "bg-neg" }[status.kind];
  return (
    <div role="status" className={cx("flex min-h-8 items-center gap-2 self-start rounded-full border border-line-strong px-3 text-[13px] text-muted sm:self-auto", !inline && "sm:ml-auto")}>
      <span className={cx("size-2 flex-none rounded-full", dot)} />
      <span>{status.text}</span>
    </div>
  );
}

/** Hai mục con của trang cổ phiếu (Phân tích cơ bản, Phương pháp Wyckoff): ô mã gọn, Mua / Bán, Theo dõi xếp thành
 *  một nhóm bên phải hàng tiêu đề trang (PageTitle), thay cho hàng Header riêng. Khung thời gian của Phương pháp Wyckoff
 *  nằm trong thanh mã của trang (StockHeader). Đọc mã từ URL. */
export function StockBar() {
  const params = useParams<{ symbol?: string }>();
  const search = useSearchParams();
  const pathname = usePathname();
  if (params.symbol === undefined) return null;
  const symbol = normalizeSymbol(params.symbol);
  const fundamental = isFundamentalPage(pathname);
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
      {!fundamental && <StatusPill inline quietOk />}
      <TickerForm current={symbol} tf={parseTimeframe(search.get("tf") ?? undefined)} fundamental={fundamental} reading={isReadingPage(pathname)} compact />
      {/* Mua, Bán qua DNSE (#72): chỉ admin đã bật đặt lệnh. Không gắn key={symbol}: như ô mã, bản production giữ lại
          nút cũ khi đổi mã trong transition nên header hiện hai cặp Mua, Bán */}
      <TradeButtons symbol={symbol} />
      {symbol && <WatchToggle key={symbol} symbol={symbol} dense />}
    </div>
  );
}

/** Thanh trên nội dung ở các trang còn lại: chỉ pill trạng thái. Trang cổ phiếu dùng StockBar trên hàng tiêu đề. */
export function Header() {
  const params = useParams<{ symbol?: string }>();
  const pathname = usePathname();
  // Trang danh mục và trang lọc tự có hàng tiêu đề, gồm pill trạng thái; trang đăng nhập không có thanh này
  // Trang khóa học không dùng ô mã: tiêu đề và đường dẫn vị trí nằm trong trang
  // Trang Hôm nay: pill trạng thái nằm ở hàng chào của trang (TodayView)
  // Trang Thị trường: pill trạng thái trang Vĩ mô tự vẽ ở đầu trang (macro/story/MacroHeader)
  if (pathname === TODAY_HREF || pathname.startsWith(MARKET_HREF) || pathname.startsWith(PORTFOLIO_HREF) || pathname.startsWith(PAPER_HREF) || pathname === SCREENER_HREF || pathname === OVERVIEW_HREF || pathname === HOLDING_HREF || pathname === DIVIDEND_HREF || isBarePage(pathname) || pathname.startsWith(BILLING_HREF) || pathname.startsWith(COURSE_HREF) || pathname === ADMIN_HREF || pathname.startsWith(ACCOUNT_HREF) || isGamePage(pathname) || pathname.startsWith(JOURNEY_HREF) || pathname === GEM_SHOP_HREF || pathname === NOTIFICATIONS_HREF) return null;
  // Trang cổ phiếu có mã (cả Phân tích cơ bản, Phương pháp Wyckoff và trang lỗi của chúng): ô mã nằm trên hàng tiêu đề
  // trang (StockBar trong PageTitle), khung thời gian trong StockHeader; không có hàng Header
  if (params.symbol !== undefined) return null;
  return (
    <header className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
      <StatusPill />
    </header>
  );
}
