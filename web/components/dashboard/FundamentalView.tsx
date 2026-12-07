"use client";

// Mục con Phân tích cơ bản của Phân tích cổ phiếu (/co-phieu/HPG/co-ban, docs/financials.md): tab Tổng quan (đầu trang, Bức
// tranh nhanh 12 tháng, Định giá, Giao dịch: FundamentalOverview) và bốn tab báo cáo tài chính vẽ thành hình (FinancialPanels). Tab đang mở ghi ở
// `?muc=` để mở thẳng một tab. Nối với khóa Cơ bản (#100 giai đoạn 2): nhãn bài học trên mỗi thẻ mở bài ở ngăn bên
// (`?bai=`, LessonDrawer); nút "Xem trên mã thật" trong bài mở trang với `?hinh=` (cuộn tới thẻ, viền sáng vài giây) và
// `?tu-bai=` (thanh quay lại bài). Mọi con số do API tính, giao diện chỉ định dạng.
import { FileBarChart2, Info } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BalancePanel, CashflowPanel, HealthPanel, IncomePanel } from "@/components/fundamental/FinancialPanels";
import { FundamentalOverview, StockHeader, useSummary } from "@/components/fundamental/FundamentalOverview";
import { LessonDrawer, lessonNumber } from "@/components/fundamental/LessonDrawer";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { getFinancials } from "@/lib/api";
import { FUNDAMENTAL_COURSE, rememberFundamentalSymbol } from "@/lib/course";
import { fmtDateTime, fmtPct2, fmtPrice } from "@/lib/format";
import { DEMO_SYMBOL, fundamentalHref, lessonHref } from "@/lib/market";
import type { FinancialMode, Financials, StockSummary } from "@/lib/types";

const TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "ket-qua-kinh-doanh", label: "Kết quả kinh doanh" },
  { key: "can-doi-ke-toan", label: "Cân đối kế toán" },
  { key: "luu-chuyen-tien-te", label: "Lưu chuyển tiền tệ" },
  { key: "suc-khoe", label: "Sức khỏe tài chính" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** Một câu nói tab trả lời câu hỏi gì (người mới đọc báo cáo tài chính biết nên nhìn gì). */
const TAB_HINT: Record<TabKey, string> = {
  "tong-quan": "Bức tranh nhanh về tăng trưởng, biên lợi nhuận, hiệu quả vốn và sức khỏe tài chính của doanh nghiệp.",
  "ket-qua-kinh-doanh": "Doanh nghiệp bán được bao nhiêu, giữ lại được bao nhiêu lợi nhuận sau các khoản chi phí.",
  "can-doi-ke-toan": "Doanh nghiệp đang có gì, nợ ai và lấy tiền từ đâu để tài trợ tài sản.",
  "luu-chuyen-tien-te": "Tiền thật vào, ra từ kinh doanh, đầu tư và tài chính, so với lợi nhuận trên sổ sách.",
  "suc-khoe": "Các dấu hiệu cần đọc kỹ, hiệu quả sử dụng vốn và khả năng thanh toán nợ ngắn hạn.",
};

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

/** Chọn kỳ báo cáo: nằm cuối hàng tab từ 640px, xuống hàng riêng ở màn hẹp để không cắt tab. */
function PeriodToggle({ mode, onChange, className }: { mode: FinancialMode; onChange: (m: FinancialMode) => void; className?: string }) {
  return (
    <div role="group" aria-label="Kỳ báo cáo" className={cx("h-9 flex-none rounded-lg border border-line-strong bg-sunken p-0.5", className ?? "flex")}>
      {(["quarter", "year"] as const).map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} onClick={() => onChange(m)}
          className={cx("cursor-pointer rounded-md px-3 text-sm font-medium transition-colors",
            mode === m ? "bg-pos text-on-pos shadow-sm" : "text-fg-2 hover:text-fg")}>
          {m === "quarter" ? "Theo quý" : "Theo năm"}
        </button>
      ))}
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
  const { data, error, stale } = useFinancials(symbol, mode, true);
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

  const choose = (key: TabKey) => {
    const q = new URLSearchParams(params.toString());
    if (key === "tong-quan") q.delete("muc"); else q.set("muc", key);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  return (
    <>
      <SetStatus kind="ok" text={`Phân tích cơ bản ${symbol}`} />
      {fromLessonId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-pos/30 bg-pos-soft px-3 py-2 text-sm">
          <span className="text-fg">Đang thực hành {lessonNumber(fromLessonId)} trên số liệu thật của {symbol}</span>
          <Link href={lessonHref(FUNDAMENTAL_COURSE, fromLessonId)} className="inline-flex min-h-9 items-center font-medium text-pos hover:underline">
            ← Quay lại bài
          </Link>
        </div>
      )}
      <StockHeader symbol={symbol} summary={summary} error={summaryError} />
      <div ref={headerEnd} aria-hidden="true" className="-mt-4 h-0" />
      {/* Thanh tab ghim đầu khung khi cuộn xuống xem biểu đồ: mã và giá thu gọn, 5 tab, kỳ báo cáo */}
      {/* top: từ xl thanh điều hướng của site ghim ở đầu trang (cao 104px, như WyckoffReport), thanh tab ghim ngay dưới */}
      <div ref={bar} className={cx("sticky top-0 z-20 xl:top-26 -my-1 flex min-w-0 items-stretch bg-bg/90 py-1 backdrop-blur-md transition-shadow",
        pinned && "shadow-[0_8px_16px_-12px_rgb(0_0_0/0.6)]")}>
        <PinnedQuote summary={summary} shown={pinned} />
        <UnderlineTabs
          label="Mục phân tích cơ bản"
          className="min-w-0 flex-1"
          tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-7"
          tabs={TABS.map((t) => ({ key: t.key, label: t.label, active: tab === t.key, id: `fin-tab-${t.key}`, controls: "fin-panel", onClick: () => choose(t.key) }))}
          trailing={tab !== "tong-quan" ? <PeriodToggle mode={mode} onChange={setMode} className="my-1 hidden sm:flex" /> : undefined}
        />
      </div>
      {tab !== "tong-quan" && <PeriodToggle mode={mode} onChange={setMode} className="flex h-12 w-fit sm:hidden" />}
      {/* Câu giới thiệu tab: một dòng, giữ chỗ cố định để đổi tab không giật layout */}
      <p className="m-0 -mt-1 min-h-5 text-sm text-fg-2">{TAB_HINT[tab]}</p>
      <div id="fin-panel" role="tabpanel" aria-labelledby={`fin-tab-${tab}`} className="flex flex-col gap-4">
        {tab === "tong-quan" ? (
          <FundamentalOverview symbol={symbol} summary={summary} financials={stale ? null : data} error={error} onOpen={choose} />
        ) : (
          <FinancialBody symbol={symbol} tab={tab} data={data} error={error} stale={stale} />
        )}
      </div>
      <LessonDrawer />
    </>
  );
}

function FinancialBody({ symbol, tab, data, error, stale }: {
  symbol: string; tab: Exclude<TabKey, "tong-quan">; data: Financials | null; error: string | null; stale: boolean;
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
  const d = data as Required<Financials>;
  return (
    <div aria-busy={stale} className={cx("flex flex-col gap-4 pb-20 transition-opacity duration-150", stale && "opacity-60")}>
      {tab === "ket-qua-kinh-doanh" && <IncomePanel d={d} />}
      {tab === "can-doi-ke-toan" && <BalancePanel key={`${symbol}-${d.mode}`} d={d} />}
      {tab === "luu-chuyen-tien-te" && <CashflowPanel d={d} />}
      {tab === "suc-khoe" && <HealthPanel d={d} />}
      <p className="m-0 flex items-start gap-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 flex-none" />
        <span>Nguồn: báo cáo tài chính chuẩn hóa theo VAS (FHSC), cập nhật lúc {fmtDateTime(d.fetched_at)}. Số quý là số riêng của quý đó;
        &quot;12 tháng&quot; là tổng 4 quý gần nhất. Đối chiếu báo cáo gốc doanh nghiệp công bố trước khi dùng. Không phải khuyến nghị mua bán.</span>
      </p>
    </div>
  );
}

/** Khung giữ chỗ đúng bố cục một tab báo cáo: hàng 4 thẻ chỉ số và hai hàng thẻ biểu đồ kiểu bento (8/4, 7/5 từ xl).
 *  `still`: không chạy hiệu ứng (nền mờ của trạng thái chưa có dữ liệu). */
function FinancialGhost({ still = false }: { still?: boolean }) {
  const block = (cls: string) => (still ? <span aria-hidden="true" className={cx("block rounded-xl bg-raised", cls)} /> : <Skeleton className={cx("rounded-xl", cls)} />);
  return (
    <>
      {block("h-[60px]")}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i}>{block("h-[104px]")}</div>)}</div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-8">{block("h-80")}</div>
        <div className="xl:col-span-4">{block("h-80")}</div>
        <div className="hidden lg:block xl:col-span-7">{block("h-72")}</div>
        <div className="hidden lg:block xl:col-span-5">{block("h-72")}</div>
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
