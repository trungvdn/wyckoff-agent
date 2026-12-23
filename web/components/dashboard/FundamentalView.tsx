"use client";

// Mục con Phân tích cơ bản của Phân tích cổ phiếu (/co-phieu/HPG/co-ban, docs/financials.md): tab Tổng quan (FundamentalOverview),
// bốn tab báo cáo tài chính theo kỳ đang xem (components/fundamental/reports/), Định giá ngược (ImpliedGrowthPanel) và Luận điểm của bạn
// (ThesisPanel). Tab đang mở ghi ở `?muc=` để mở thẳng một tab. Nối với khóa Cơ bản (#100 giai đoạn 2): nhãn bài học mở bài ở
// ngăn bên (`?bai=`, LessonDrawer); nút "Xem trên mã thật" trong bài mở trang với `?hinh=` (cuộn tới thẻ, viền sáng vài giây)
// và `?tu-bai=` (thanh quay lại bài). Mọi con số do API tính, giao diện chỉ định dạng.
import { ChevronLeft, ChevronRight, FileBarChart2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DataSources, FundamentalOverview, StockHeader, periodText, useSummary } from "@/components/fundamental/FundamentalOverview";
import { ImpliedGrowthPanel, useImpliedGrowth } from "@/components/fundamental/ImpliedGrowthPanel";
import { BalanceTab } from "@/components/fundamental/reports/BalanceTab";
import { CashflowTab } from "@/components/fundamental/reports/CashflowTab";
import { HealthTab } from "@/components/fundamental/reports/HealthTab";
import { IncomeTab } from "@/components/fundamental/reports/IncomeTab";
import type { ReportData } from "@/components/fundamental/reports/shared";
import { ThesisPanel, useThesis } from "@/components/fundamental/ThesisPanel";
import { SupportEntry } from "@/components/common/SupportEntry";
import { TickerForm } from "@/components/layout/Header";
import { TradeButtons } from "@/components/portfolio/TradeButtons";
import { LessonDrawer, lessonNumber } from "@/components/fundamental/LessonDrawer";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { WatchToggle } from "@/components/watchlist/WatchButton";
import { getFinancials } from "@/lib/api";
import { FUNDAMENTAL_COURSE, rememberFundamentalSymbol } from "@/lib/course";
import { fmtPct2, fmtPrice } from "@/lib/format";
import { DEMO_SYMBOL, STOCKS_HREF, fundamentalHref, lessonHref } from "@/lib/market";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import type { FinancialMode, FinancialPeriod, Financials, StockSummary } from "@/lib/types";

const TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "ket-qua-kinh-doanh", label: "Kết quả kinh doanh" },
  { key: "can-doi-ke-toan", label: "Cân đối kế toán" },
  { key: "luu-chuyen-tien-te", label: "Lưu chuyển tiền tệ" },
  { key: "suc-khoe", label: "Sức khỏe tài chính" },
  { key: "dinh-gia-nguoc", label: "Định giá ngược" },
  { key: "luan-diem", label: "Luận điểm của bạn" },
] as const;
type TabKey = (typeof TABS)[number]["key"];
/** Bốn tab báo cáo tài chính: có bộ chọn kỳ. Ba tab còn lại luôn dùng báo cáo quý. */
const REPORTS = { "ket-qua-kinh-doanh": IncomeTab, "can-doi-ke-toan": BalanceTab, "luu-chuyen-tien-te": CashflowTab, "suc-khoe": HealthTab } as const;
type ReportTab = keyof typeof REPORTS;
const isReport = (t: TabKey): t is ReportTab => t in REPORTS;

/** Kết quả đã tải theo mã và chế độ: đổi qua lại không hỏi lại API trong phiên trang. */
const cache = new Map<string, Financials>();

function useFinancials(symbol: string, mode: FinancialMode, enabled: boolean) {
  const key = `${symbol}:${mode}`;
  const [state, setState] = useState<{ key: string; data: Financials | null; error: string | null }>(
    () => ({ key, data: cache.get(key) ?? null, error: null }));
  const [prevKey, setPrevKey] = useState(key);
  if (prevKey !== key) {
    setPrevKey(key);
    const hit = cache.get(key);
    if (hit) setState({ key, data: hit, error: null });   // không có thì giữ số cũ (làm mờ) tới khi số mới về
  }
  useEffect(() => {
    if (!enabled || cache.has(key)) return;
    const ctl = new AbortController();
    getFinancials(symbol, mode, ctl.signal)
      .then((d) => { cache.set(key, d); setState({ key, data: d, error: null }); })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setState({ key, data: null, error: e instanceof Error ? e.message : "Không tải được báo cáo tài chính." });
      });
    return () => ctl.abort();
  }, [key, symbol, mode, enabled]);
  return { ...state, stale: state.data != null && state.key !== key };
}

/** Lớp viền sáng của thẻ được mở từ bài học (viết đủ tên lớp để Tailwind sinh CSS). */
const FOCUS_RING = ["ring-2", "ring-pos", "ring-offset-4", "ring-offset-bg"];
const FOCUS_MS = 3000;

/** Cuộn tới thẻ `?hinh=` khi thẻ đã vẽ (chờ tối đa vài giây vì số liệu tải sau), viền sáng rồi bỏ `hinh` khỏi URL để đổi
 *  tab không cuộn lại. Thẻ là khung `section` chứa tiêu đề có id đó, hoặc chính phần tử có id (thẻ Tổng quan, ô P/E). */
function useFocusChart(chart: string | null, ready: boolean, clear: () => void) {
  useEffect(() => {
    if (!chart || !ready) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    let off: ReturnType<typeof setTimeout> | undefined;
    const find = () => {
      const el = document.getElementById(chart);
      if (!el) {
        if (++tries < 30) timer = setTimeout(find, 100); else clear();
        return;
      }
      const box = (el.tagName === "H2" ? el.closest("section") : el) ?? el;
      box.scrollIntoView({ behavior: "smooth", block: "center" });
      box.classList.add(...FOCUS_RING);
      off = setTimeout(() => box.classList.remove(...FOCUS_RING), FOCUS_MS);
      clear();
    };
    timer = setTimeout(find, 50);
    return () => { clearTimeout(timer); if (off) clearTimeout(off); };
  }, [chart, ready, clear]);
}

/** true khi thẻ danh tính mã (StockHeader) đã cuộn khuất dưới mép ghim (`bar`, dưới thanh điều hướng của site từ xl): thanh
 *  tab ghim hiện thêm mã và giá thu gọn. `ref` gắn vào mốc ngay sau StockHeader. */
function usePinned(bar: React.RefObject<HTMLDivElement | null>) {
  const ref = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const edge = bar.current ? parseFloat(getComputedStyle(bar.current).top) || 0 : 0;
    const io = new IntersectionObserver(([e]) => setPinned(!e.isIntersecting && e.boundingClientRect.top < edge + 1),
      { rootMargin: `-${edge}px 0px 0px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, [bar]);
  return { ref, pinned };
}

const priceTone = (x: number | null | undefined) => (x == null || x === 0 ? "text-ref" : x > 0 ? "text-pos" : "text-neg");

/** Mã, giá và % biến động thu gọn ở đầu thanh tab ghim; trượt ra khi thẻ danh tính khuất, ẩn ở màn hẹp (hàng tab đã chật). */
function PinnedQuote({ summary: s, shown }: { summary: StockSummary | null; shown: boolean }) {
  return (
    <div aria-hidden={!shown} className={cx(
      "hidden flex-none items-center overflow-hidden border-b border-line transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none sm:flex",
      shown && s ? "max-w-64 opacity-100" : "max-w-0 opacity-0")}>
      {s && (
        <span className="flex items-baseline gap-2 pr-5 font-mono text-sm whitespace-nowrap tabular-nums">
          <span className="font-semibold text-fg">{s.symbol}</span>
          <span className={cx("font-semibold", priceTone(s.change))}>{fmtPrice(s.price)}</span>
          <span className={cx("text-xs", priceTone(s.change))}>{fmtPct2(s.change_pct)}</span>
        </span>
      )}
    </div>
  );
}

/** Chuyển giữa hai mục con của Phân tích cổ phiếu ngay trên thanh mã (cùng mã): Cơ bản (trang này) | Wyckoff. */
function SectionSwitch({ symbol }: { symbol: string }) {
  const item = "inline-flex h-full items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors";
  return (
    <nav aria-label="Mục phân tích" className="flex h-10 wide:h-8 flex-none items-center max-[399px]:w-full max-[399px]:[&>*]:flex-1 max-[399px]:[&>*]:justify-center rounded-lg border border-line-strong bg-sunken p-0.5">
      <span aria-current="page" className={cx(item, "bg-raised text-fg shadow-sm")}>Cơ bản</span>
      <Link href={`${STOCKS_HREF}/${symbol}`} className={cx(item, "text-fg-2 hover:text-fg")}>Wyckoff</Link>
    </nav>
  );
}

/** Chọn kỳ báo cáo (nhóm radio): nằm cuối hàng tab từ 640px; màn hẹp là hàng thứ hai của thanh ghim, kéo hết chiều rộng
 *  (`stretch`) để luôn bấm được khi đang cuộn. Mũi tên trái, phải đổi kỳ như nhóm radio chuẩn. */
function PeriodToggle({ mode, onChange, className, stretch = false }: {
  mode: FinancialMode; onChange: (m: FinancialMode) => void; className?: string; stretch?: boolean;
}) {
  const modes = ["quarter", "year"] as const;
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = mode === "quarter" ? "year" : "quarter";
    onChange(next);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Kỳ báo cáo" onKeyDown={onKey}
      className={cx("h-9 flex-none rounded-lg border border-line-strong bg-sunken p-0.5", className ?? "flex")}>
      {modes.map((m) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} data-mode={m} tabIndex={mode === m ? 0 : -1} aria-label={m === "quarter" ? "Theo quý" : "Theo năm"}
          onClick={() => onChange(m)}
          className={cx("cursor-pointer rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-pos",
            stretch && "flex-1",
            mode === m ? "bg-pos text-on-pos shadow-sm" : "text-fg-2 hover:text-fg")}>
          {/* Màn hẹp có thêm bộ chọn kỳ cùng hàng nên rút còn một chữ */}
          {stretch && <span className="sm:hidden">{m === "quarter" ? "Quý" : "Năm"}</span>}
          <span className={cx(stretch && "hidden sm:inline")}>{m === "quarter" ? "Theo quý" : "Theo năm"}</span>
        </button>
      ))}
    </div>
  );
}

/** Lùi, tiến một kỳ: cả bốn tab báo cáo cùng chuyển sang kỳ đó. */
function PeriodStepper({ periods, at, pick, disabled }: { periods: FinancialPeriod[]; at: number; pick: (i: number) => void; disabled: boolean }) {
  const step = (to: number, label: string, Icon: typeof ChevronLeft) => (
    <button type="button" aria-label={label} disabled={disabled || to < 0 || to >= periods.length} onClick={() => pick(to)}
      className="grid w-10 cursor-pointer xl:w-9 place-items-center rounded-md text-fg-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-40">
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
  return (
    <div role="group" aria-label="Kỳ đang xem" className="flex h-11 flex-none rounded-lg border border-line-strong bg-sunken p-0.5 xl:h-9">
      {step(at - 1, "Kỳ trước", ChevronLeft)}
      <output className="grid min-w-19 place-items-center text-sm font-semibold text-fg tabular-nums">{periods[at]?.label ?? "—"}</output>
      {step(at + 1, "Kỳ sau", ChevronRight)}
    </div>
  );
}

export function FundamentalView({ symbol }: { symbol: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("muc");
  const tab: TabKey = TABS.some((t) => t.key === raw) ? (raw as TabKey) : "tong-quan";
  const [mode, setMode] = useState<FinancialMode>("quarter");
  const reportTab = isReport(tab);
  const { data, error, stale } = useFinancials(symbol, reportTab ? mode : "quarter", true);
  // Kỳ đang xem ở bốn tab báo cáo; chưa chọn hoặc kỳ đó không có trong số liệu mới thì lấy kỳ gần nhất
  const [period, setPeriod] = useState<string | null>(null);
  const periods = data?.supported ? data.periods ?? [] : [];
  const found = periods.findIndex((p) => p.period === period);
  const at = found < 0 ? periods.length - 1 : found;
  const pick = (i: number) => setPeriod(periods[i]?.period ?? null);
  const implied = useImpliedGrowth(symbol);
  const thesis = useThesis(symbol);
  const { data: summary, error: summaryError } = useSummary(symbol);
  const chart = params.get("hinh");
  const fromLesson = params.get("tu-bai");
  const fromLessonId = fromLesson && /^\d+-\d+$/.test(fromLesson) ? fromLesson : null;
  const bar = useRef<HTMLDivElement>(null);
  const { ref: headerEnd, pinned } = usePinned(bar);

  useEffect(() => rememberFundamentalSymbol(symbol), [symbol]);
  const clearChart = useCallback(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.has("hinh")) return;
    q.delete("hinh");
    router.replace(q.size ? `${window.location.pathname}?${q}` : window.location.pathname, { scroll: false });
  }, [router]);
  useFocusChart(chart, data != null || error != null, clearChart);

  // Đổi tab khi đang cuộn sâu: đưa đầu nội dung tab mới về ngay dưới thanh tab ghim, thay vì giữ vị trí
  // cuộn cũ (rơi vào giữa hoặc cuối báo cáo mới). Còn ở đầu trang thì không cuộn.
  const start = useRef<HTMLDivElement>(null);
  const jump = useRef(false);
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const anchor = start.current, b = bar.current;
    if (!anchor || !b) return;
    const edge = b.getBoundingClientRect().bottom;
    const top = anchor.getBoundingClientRect().top;
    if (top < edge) window.scrollTo({ top: window.scrollY + top - edge - 8, behavior: "instant" });
  }, [tab]);

  const choose = (key: TabKey) => {
    if (key !== tab) jump.current = true;
    const q = new URLSearchParams(params.toString());
    if (key === "tong-quan") q.delete("muc"); else q.set("muc", key);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  const report = data?.available && data.periods?.length && !stale ? periodText(data.periods[data.periods.length - 1].period) : null;

  return (
    // `.wy-terminal`: cùng bộ màu, font Inter của trang Phương pháp Wyckoff và ẩn hàng tiêu đề lớn (globals.css); ô mã nằm
    // trong thanh mã. `pb-16`: nút Góp ý nổi góc phải không che nội dung cuối trang.
    <div className={`wy-terminal ${WORKSPACE_FONT_CLASS} flex flex-col gap-3 pb-16`}>
      <SetStatus kind="ok" text={`Phân tích cơ bản ${symbol}`} />
      {fromLessonId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-pos/30 bg-pos-soft px-3 py-2 text-sm">
          <span className="text-fg">Đang thực hành {lessonNumber(fromLessonId)} trên số liệu thật của {symbol}</span>
          <Link href={lessonHref(FUNDAMENTAL_COURSE, fromLessonId)} className="inline-flex min-h-9 items-center font-medium text-pos hover:underline">
            ← Quay lại bài
          </Link>
        </div>
      )}
      <StockHeader symbol={symbol} summary={summary} error={summaryError} report={report} watch={<WatchToggle symbol={symbol} compact className="-my-1 size-10" />} aside={(
        <>
          <SectionSwitch symbol={symbol} />
          <div className="min-w-0 flex-1 basis-32 sm:w-auto sm:flex-none"><TickerForm current={symbol} tf="1D" fundamental terminal inputId="ticker-fa" /></div>
          {/* Cả hàng cùng cao: 40px, từ màn rộng 32px như ô mã. Chỉ nút trực tiếp, không đụng nút trong hộp đặt lệnh */}
          <div className="contents sm:[&>div>button]:h-10 wide:[&>div>button]:h-8! wide:[&>div>button]:min-w-14 wide:[&>div>button]:px-3 wide:[&>div>button]:text-[13px]"><TradeButtons symbol={symbol} /></div>
          {/* Góp ý gắn vào thanh mã như trang Phương pháp Wyckoff: nút nổi (linh vật) ẩn, không che thẻ KPI, biểu đồ, nhãn bài học */}
          <SupportEntry className="h-10! w-10 flex-none justify-center rounded-lg px-0! wide:h-8! wide:w-8 [&>span]:hidden" />
        </>
      )} />
      <div ref={headerEnd} aria-hidden="true" className="-mt-3 h-0" />
      {/* Thanh tab ghim đầu khung khi cuộn xuống xem biểu đồ: mã và giá thu gọn, 5 tab, kỳ báo cáo */}
      {/* top: từ xl thanh điều hướng của site ghim ở đầu trang (cao 104px, như WyckoffReport), thanh tab ghim ngay dưới */}
      {/* overflow-x-clip: thanh trượt dưới tab đang chọn khuất ngoài hàng tab cuộn ngang không làm cả trang tràn ngang.
          Màn hẹp: hàng thứ hai là bộ chọn kỳ (trong thanh ghim nên cuộn sâu vẫn đổi được kỳ). */}
      <div ref={bar} className={cx("sticky top-0 z-20 xl:top-26 -my-1 flex min-w-0 flex-col overflow-x-clip bg-bg/90 py-1 backdrop-blur-md transition-shadow",
        pinned && "shadow-[0_8px_16px_-12px_rgb(0_0_0/0.6)]")}>
        <div className="flex min-w-0 items-stretch">
          <PinnedQuote summary={summary} shown={pinned} />
          <UnderlineTabs
            label="Mục phân tích cơ bản"
            className="min-w-0 flex-1"
            tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-7"
            fadeEdges
            scrollHint
            tabs={TABS.map((t) => ({ key: t.key, label: t.key === "luan-diem" && thesis.count ? <>{t.label}<span className="ml-1.5 rounded-full bg-raised px-1.5 text-xs text-fg-2 tabular-nums">{thesis.count.ok}/{thesis.count.all}</span></> : t.label, active: tab === t.key, id: `fin-tab-${t.key}`, controls: "fin-panel", onClick: () => choose(t.key) }))}
            trailing={reportTab ? (
              <div className="my-1 hidden flex-none gap-2 xl:flex">
                <PeriodStepper periods={periods} at={at} pick={pick} disabled={stale} />
                <PeriodToggle mode={mode} onChange={setMode} className="flex" />
              </div>
            ) : undefined}
          />
        </div>
        {reportTab && (
          <div className="mt-1.5 flex gap-2 xl:hidden">
            <PeriodStepper periods={periods} at={at} pick={pick} disabled={stale} />
            <PeriodToggle stretch mode={mode} onChange={setMode} className="flex h-11 grow sm:grow-0" />
          </div>
        )}
      </div>
      {/* Mốc cuộn khi đổi tab */}
      <div ref={start} aria-hidden="true" className="h-0" />
      <div id="fin-panel" role="tabpanel" aria-labelledby={`fin-tab-${tab}`} className="flex flex-col gap-4">
        {tab === "tong-quan" ? (
          <FundamentalOverview symbol={symbol} summary={summary} financials={stale ? null : data} error={error} implied={implied} onOpen={choose} />
        ) : tab === "dinh-gia-nguoc" ? <ImpliedGrowthPanel state={implied} /> : tab === "luan-diem" ? <ThesisPanel key={symbol} t={thesis} /> : (
          <FinancialBody symbol={symbol} tab={tab} data={data} error={error} stale={stale} summary={summary} at={at} pick={pick} />
        )}
      </div>
      <LessonDrawer />
    </div>
  );
}

function FinancialBody({ symbol, tab, data, error, stale, summary, at, pick }: {
  symbol: string; tab: ReportTab; data: Financials | null; error: string | null; stale: boolean;
  summary: StockSummary | null; at: number; pick: (i: number) => void;
}) {
  if (error) {
    return (
      <Card role="alert" className="items-start border-neg/40">
        <p className="m-0 text-sm font-semibold text-neg">Không tải được báo cáo tài chính</p>
        <p className="m-0 text-sm text-fg-2">{error}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { cache.clear(); window.location.reload(); }}
            className="h-9 cursor-pointer rounded-lg border border-line-strong px-3 text-sm font-medium text-fg hover:border-muted">
            Tải lại trang
          </button>
          {symbol !== DEMO_SYMBOL && (
            <Link href={`${fundamentalHref(DEMO_SYMBOL)}?muc=${tab}`}
              className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-pos hover:bg-pos-soft">
              Xem dữ liệu mẫu mã {DEMO_SYMBOL}
            </Link>
          )}
        </div>
      </Card>
    );
  }
  if (data == null) {
    return (
      <div aria-busy="true" aria-label="Đang tải báo cáo tài chính" className="flex flex-col gap-4">
        <FinancialGhost />
      </div>
    );
  }
  if (!data.available) {
    return (
      <FinancialEmpty symbol={symbol} tab={tab} title={`Chưa có báo cáo tài chính của ${symbol}`}
        text={`Số liệu được cập nhật định kỳ sau mùa báo cáo. Trong lúc chờ, bạn vẫn xem được tab Tổng quan${symbol === DEMO_SYMBOL ? "." : ", hoặc mở dữ liệu mẫu để xem trang này đọc báo cáo thế nào."}`} />
    );
  }
  if (!data.supported) {
    const kind = data.template === "TCTD" ? "ngân hàng" : data.template === "CTCK" ? "công ty chứng khoán" : "doanh nghiệp bảo hiểm";
    return (
      <FinancialEmpty symbol={symbol} tab={tab} title="Mẫu báo cáo riêng, chưa dựng hình"
        text={`${symbol} lập báo cáo theo mẫu riêng của ${kind}. Trang này hiện dựng hình cho doanh nghiệp thường; mẫu này sẽ được hỗ trợ sau.`} />
    );
  }
  if (!data.detail || at < 0) {
    return <FinancialEmpty symbol={symbol} tab={tab} title={`Báo cáo của ${symbol} chưa có kỳ nào ở chế độ này`} text="Chuyển giữa Theo quý và Theo năm ở thanh trên, hoặc xem tab Tổng quan." />;
  }
  const d = data as Required<Financials>;
  const Tab = REPORTS[tab];
  return (
    <div aria-busy={stale} className={cx("flex flex-col transition-opacity duration-150", stale && "opacity-60")}>
      <Tab d={d as ReportData} at={at} pick={pick} />
      <div className="mt-6"><DataSources symbol={symbol} summary={summary} financials={d}
        note={<>Số quý là số riêng của quý đó; &quot;12 tháng&quot; là tổng 4 quý gần nhất. Bấm một cột ở biểu đồ hoặc đầu cột ở bảng để xem kỳ đó.</>} /></div>
    </div>
  );
}

/** Khung giữ chỗ đúng bố cục một tab báo cáo: tiêu đề, bốn số bên trái và hình chính bên phải.
 *  `still`: không chạy hiệu ứng (nền mờ của trạng thái chưa có dữ liệu). */
function FinancialGhost({ still = false }: { still?: boolean }) {
  const block = (cls: string) => (still ? <span aria-hidden="true" className={cx("block rounded-xl bg-raised", cls)} /> : <Skeleton className={cx("rounded-xl", cls)} />);
  return (
    <>
      <div className="grid grid-cols-1 gap-8 pt-5 sm:pt-7 wide:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] wide:gap-13">
        <div>
          {block("h-24")}
          <div className="mt-3.5">{block("h-12")}</div>
          <div className="mt-8 grid gap-3 wide:mt-14">{[0, 1, 2, 3].map((i) => <div key={i}>{block("h-11")}</div>)}</div>
        </div>
        {block("h-[690px] sm:h-[670px]")}
      </div>
    </>
  );
}

/** Trạng thái chưa có số (mã chưa có báo cáo, mẫu báo cáo riêng): bố cục tab mờ phía sau, hộp giữa nói rõ lý do và việc
 *  làm tiếp (mở dữ liệu mẫu mã DEMO đúng tab đang xem, hoặc về tab Tổng quan). */
function FinancialEmpty({ symbol, tab, title, text }: { symbol: string; tab: string; title: string; text: string }) {
  const demo = `${fundamentalHref(DEMO_SYMBOL)}?muc=${tab}`;
  return (
    <section aria-labelledby="fin-empty-title" className="relative isolate overflow-hidden rounded-xl">
      <div aria-hidden="true" className="pointer-events-none flex flex-col gap-4 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent_90%)]">
        <FinancialGhost still />
      </div>
      <div className="absolute inset-0 grid place-items-start justify-center px-4 pt-16 sm:pt-24">
        <div className="flex w-full max-w-md flex-col items-start gap-3 rounded-xl border border-line-strong bg-surface p-5 shadow-xl sm:p-6">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-lg bg-raised text-fg-2">
            <FileBarChart2 className="size-5" />
          </span>
          <h2 id="fin-empty-title" className="m-0 text-base font-semibold text-fg">{title}</h2>
          <p className="m-0 text-sm leading-relaxed text-fg-2">{text}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {symbol !== DEMO_SYMBOL && (
              <Link href={demo} className="inline-flex h-10 items-center rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
                Xem dữ liệu mẫu mã {DEMO_SYMBOL}
              </Link>
            )}
            <Link href={fundamentalHref(symbol)} className="inline-flex h-10 items-center rounded-lg border border-line-strong px-4 text-sm font-medium text-fg transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
              Về tab Tổng quan
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
