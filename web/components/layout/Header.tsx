"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { cx } from "@/components/ui/Card";
import { TradeButtons } from "@/components/portfolio/TradeButtons";
import { WatchToggle } from "@/components/watchlist/WatchButton";
import { ACCOUNT_HREF, ADMIN_HREF, BILLING_HREF, COURSE_HREF, fundamentalHref, GEM_SHOP_HREF, isFundamentalPage, JOURNEY_HREF, MARKET_HREF, NOTIFICATIONS_HREF, isBarePage, isGamePage, PAPER_HREF, PORTFOLIO_HREF, SCREENER_HREF, SYMBOL_RE, TIMEFRAMES, TODAY_HREF, UNSUPPORTED_TF_HINT, normalizeSymbol, parseTimeframe, symbolHref } from "@/lib/market";
import type { Timeframe } from "@/lib/types";
import { useStatus } from "./StatusContext";

/** `fundamental`: đang ở mục con Phân tích cơ bản, đổi mã thì ở lại mục con này.
 *  `compact`: ô gọn (cao 36px) để nằm cùng hàng với tiêu đề trang, không chiếm một hàng riêng. */
function TickerForm({ current, tf, fundamental = false, compact = false }: { current: string; tf: Timeframe; fundamental?: boolean; compact?: boolean }) {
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
    startTransition(() => router.push(fundamental ? fundamentalHref(s) : symbolHref(s, tf)));
  }

  return (
    <form
      role="search"
      autoComplete="off"
      onSubmit={submit}
      className={cx(
        "flex items-center rounded-lg border border-line-strong bg-surface transition-colors focus-within:border-pos",
        compact ? "h-10 min-w-0 flex-1 gap-2 pr-0.5 pl-3 sm:w-[190px] sm:flex-none" : "h-11 w-full gap-2.5 pr-1 pl-3.5 sm:w-[220px]",
      )}
    >
      <label htmlFor="ticker" className="text-[13px] text-muted">Mã</label>
      <input
        id="ticker"
        value={value}
        onChange={(e) => setValue(e.target.value.toUpperCase())}
        maxLength={10}
        spellCheck={false}
        autoCapitalize="characters"
        placeholder="VD: HPG"
        aria-describedby="ticker-hint"
        className="h-9 min-w-0 flex-1 border-0 bg-transparent font-mono text-[15px] font-semibold uppercase outline-none placeholder:font-normal placeholder:text-faint"
      />
      <button type="submit" aria-label="Phân tích mã" className="grid size-9 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <line x1="20" y1="20" x2="16" y2="16" />
        </svg>
      </button>
      <span id="ticker-hint" className="sr-only">Nhập mã rồi nhấn Enter. Mã DEMO dùng dữ liệu tổng hợp.</span>
    </form>
  );
}

/** Nhãn ngắn trên thanh tiêu đề; tên đầy đủ ở `title` và cho trình đọc màn hình. */
const TF_SHORT: Record<string, string> = { "15m": "15p", "1H": "1H", "1D": "1D", "1W": "1W" };

/** Chọn khung thời gian dạng segmented control: một khối viền, mục đang chọn nổi lên. */
function TimeframeNav({ symbol, tf }: { symbol: string; tf: Timeframe }) {
  const seg = "flex h-10 min-w-0 sm:h-9 items-center justify-center rounded-md px-3 font-mono text-[13px] font-semibold transition-colors sm:min-w-11";
  return (
    <nav aria-label="Khung thời gian" className="grid grid-cols-4 gap-0.5 rounded-lg border border-line-strong bg-sunken p-0.5 sm:inline-flex">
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
          <button key={t.id} type="button" disabled aria-label={`Khung ${t.label.toLowerCase()}: ${UNSUPPORTED_TF_HINT}`} title={UNSUPPORTED_TF_HINT} className={cx(seg, "cursor-not-allowed text-faint/70")}>
            {TF_SHORT[t.id] ?? t.label}
          </button>
        ),
      )}
    </nav>
  );
}

/** `inline`: nằm trong nhóm bên phải của thanh tiêu đề trang cổ phiếu, không tự đẩy sang phải. */
export function StatusPill({ inline = false }: { inline?: boolean }) {
  const { status } = useStatus();
  const dot = { loading: "bg-event motion-safe:animate-blink", ok: "bg-pos", error: "bg-neg" }[status.kind];
  return (
    <div role="status" className={cx("flex min-h-8 items-center gap-2 self-start rounded-full border border-line-strong px-3 text-[13px] text-muted sm:self-auto", !inline && "sm:ml-auto")}>
      <span className={cx("size-2 flex-none rounded-full", dot)} />
      <span>{status.text}</span>
    </div>
  );
}

/** Mục con Phân tích cơ bản: ô mã gọn, Theo dõi và pill trạng thái xếp thành một nhóm bên phải hàng tiêu đề trang
 *  (PageTitle), thay cho hàng Header riêng. Đọc mã từ URL. */
export function FundamentalBar() {
  const params = useParams<{ symbol?: string }>();
  const search = useSearchParams();
  const symbol = params.symbol ? normalizeSymbol(params.symbol) : "";
  if (!symbol) return null;
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
      <TickerForm current={symbol} tf={parseTimeframe(search.get("tf") ?? undefined)} fundamental compact />
      <TradeButtons symbol={symbol} />
      <WatchToggle key={symbol} symbol={symbol} dense />
    </div>
  );
}

/** Thanh trên nội dung: ô mã, khung thời gian, nút Mua, Bán (#72) và Theo dõi (chỉ ở trang cổ phiếu), trạng thái. Đọc mã / khung từ URL. */
export function Header() {
  const params = useParams<{ symbol?: string }>();
  const search = useSearchParams();
  const pathname = usePathname();
  // Trang danh mục và trang lọc tự có hàng tiêu đề, gồm pill trạng thái; trang đăng nhập không có thanh này
  // Trang khóa học không dùng ô mã: tiêu đề và đường dẫn vị trí nằm trong trang
  // Trang Hôm nay: pill trạng thái nằm ở hàng chào của trang (TodayView)
  // Trang Thị trường: pill trạng thái nằm cùng hàng với thanh tab (MarketTabs)
  if (pathname === TODAY_HREF || pathname.startsWith(MARKET_HREF) || pathname.startsWith(PORTFOLIO_HREF) || pathname.startsWith(PAPER_HREF) || pathname === SCREENER_HREF || isBarePage(pathname) || pathname.startsWith(BILLING_HREF) || pathname.startsWith(COURSE_HREF) || pathname === ADMIN_HREF || pathname.startsWith(ACCOUNT_HREF) || isGamePage(pathname) || pathname.startsWith(JOURNEY_HREF) || pathname === GEM_SHOP_HREF || pathname === NOTIFICATIONS_HREF) return null;
  // Mục con Phân tích cơ bản: ô mã nằm trên hàng tiêu đề trang (FundamentalBar trong PageTitle), không có hàng Header
  if (isFundamentalPage(pathname)) return null;
  const symbol = params.symbol ? normalizeSymbol(params.symbol) : "";
  const tf = parseTimeframe(search.get("tf") ?? undefined);
  const fundamental = false;
  // Trang cổ phiếu: một thanh ngang, trái là ô mã, Mua / Bán, Theo dõi; phải là khung thời gian và trạng thái dữ liệu.
  // Giá, biến động nằm ở khối tổng quan của trang (StockOverview)
  const header = symbol ? (
    <header className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
      <div className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
        <TickerForm current={symbol} tf={tf} fundamental={fundamental} />
        <div className="flex flex-wrap items-center gap-2">
          {/* Mua, Bán qua DNSE (#72): chỉ admin đã bật đặt lệnh. Không gắn key={symbol}: như ô mã, bản production giữ lại
              nút cũ khi đổi mã trong transition nên header hiện hai cặp Mua, Bán */}
          <TradeButtons symbol={symbol} />
          <WatchToggle key={symbol} symbol={symbol} /> {/* ☆ Theo dõi (#43) */}
        </div>
      </div>
      <div className="flex flex-col items-stretch gap-3 sm:ml-auto sm:flex-row sm:items-center">
        {!fundamental && <TimeframeNav symbol={symbol} tf={tf} />}
        <StatusPill inline />
      </div>
    </header>
  ) : (
    <header className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
      {/* Ô mã chỉ ở trang cổ phiếu (/co-phieu/[symbol], kể cả trang lỗi của nó); trang khác chỉ có pill trạng thái */}
      {params.symbol !== undefined && <TickerForm current={symbol} tf={tf} fundamental={fundamental} />}
      <StatusPill />
    </header>
  );
  return header;
}
