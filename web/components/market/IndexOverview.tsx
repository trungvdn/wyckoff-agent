"use client";

// Phần Chỉ số mở đầu trang VN-Index: từ 961px vừa đúng một khung màn hình dưới menu, cuộn xuống là tới phần Cổ phiếu. Từ trên
// xuống: tên và điểm, liên kết các phần, biểu đồ ba kiểu tràn ngang (IndexChart), dải ba hình (IndexDeck).
// Nút Toàn màn hình mở biểu đồ kỹ thuật (MarketChart: EMA, SMA, RSI, MACD, Đo) phủ cả trang; đang So sánh HOSE thì phóng
// chính biểu đồ so sánh. Số của phiên từ `snap`, số so sánh từ `/api/market/structure`.
import { ChartCandlestick, ChartLine, ChartSpline, Maximize, Minimize2, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChange, fmtChangePct, fmtDate, fmtDateTime, fmtPrice } from "@/lib/format";
import { trapTab } from "@/lib/focusTrap";
import { FEED_DOT, FEED_LABEL, type FeedState } from "@/lib/marketSession";
import type { MarketBreadth, MarketIndexCard, MarketOverview, MarketSessionLiquidity, MarketStructure, MarketWindow } from "@/lib/types";
import { IndexChart, type IndexMode, type IndexRange } from "./IndexChart";
import { IndexDeck } from "./IndexDeck";
import { MarketChart, type LiveBar } from "./MarketChart";
import { PanelEmpty, PanelError, tone } from "./parts";
import type { Snapshot } from "./snapshot";
import type { Load } from "./useMarketData";

const STORE_KEY = "p2p.market.index.v1";
const MODES: { id: IndexMode; label: string; icon: typeof ChartLine }[] = [
  { id: "line", label: "Đường", icon: ChartLine }, { id: "candle", label: "Nến", icon: ChartCandlestick }, { id: "compare", label: "So sánh HOSE", icon: ChartSpline },
];
const RANGES: { id: IndexRange; label: string }[] = [
  { id: "5D", label: "5 ngày" }, { id: "1M", label: "1 tháng" }, { id: "3M", label: "3 tháng" }, { id: "6M", label: "6 tháng" },
  { id: "YTD", label: "Từ đầu năm" }, { id: "1Y", label: "1 năm" }, { id: "3Y", label: "3 năm" },
];

const btn = (on: boolean) => cx("inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-index max-sm:h-11 index-short:h-8",
  on ? "bg-index-soft text-index" : "text-fg hover:bg-raised");
const TEXT_BTN = "px-3 max-sm:px-2";
const ICON_BTN = "w-9 max-sm:w-11";

/** Quốc kỳ thu nhỏ trong hình tròn. */
function Flag() {
  return (
    <svg viewBox="0 0 38 38" aria-hidden="true" className="size-8 shrink-0 sm:size-[38px]">
      <circle cx="19" cy="19" r="19" className="fill-index-flag" />
      <path d="M19 9.5l2.24 6.42 6.79.15-5.41 4.11 1.96 6.51L19 22.81l-5.58 3.88 1.96-6.51-5.41-4.11 6.79-.15z" className="fill-index-flag-star" />
    </svg>
  );
}

export function IndexOverview({ d, name, snap, state, updated, live, card, cardLoading, structure, breadth, liq, notice, tabs, onRetry }: {
  d: MarketOverview; name: string; snap: Snapshot; state: FeedState;
  /** Giờ của số đang hiện; null khi không cùng ngày với phiên */
  updated: string | null;
  live: LiveBar | null; card: MarketIndexCard | null; cardLoading: boolean;
  structure: Load<MarketStructure>; breadth: Load<MarketBreadth>;
  /** Khối lượng so cùng giờ, chỉ khi cùng phiên với số đang hiện */
  liq: MarketSessionLiquidity["compare"];
  notice: ReactNode; tabs: { id: string; label: string }[]; onRetry: () => void;
}) {
  const [mode, setMode] = useState<IndexMode>("line");
  const [range, setRange] = useState<IndexRange>("6M");
  const [win, setWin] = useState<MarketWindow["id"] | null>(null);
  const [reset, setReset] = useState(0);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const shrink = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  // Khung cao bằng phần màn hình còn lại dưới menu (104px); trang có dòng thông báo ở trên thì đo lại
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      if (el.offsetParent) el.style.setProperty("--index-top", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    try {
      const s = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "null") as { mode?: IndexMode; range?: IndexRange } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc lựa chọn đã lưu một lần sau khi gắn
      if (MODES.some((m) => m.id === s?.mode)) setMode(s!.mode!);
      if (RANGES.some((r) => r.id === s?.range)) setRange(s!.range!);
    } catch { /* bỏ qua */ }
  }, []);
  const save = (m: IndexMode, r: IndexRange) => {
    setMode(m); setRange(r);
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify({ mode: m, range: r })); } catch { /* bỏ qua */ }
  };
  const compare = mode === "compare";
  const zoomed = open && compare;
  const expand = () => { opener.current = document.activeElement as HTMLElement | null; setOpen(true); };
  const close = () => { setOpen(false); opener.current?.focus(); };
  useEffect(() => {
    if (!zoomed) return;
    shrink.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); opener.current?.focus(); } else trapTab(e, box.current); };
    const root = document.documentElement;
    const old = root.style.overflow;
    root.style.overflow = "hidden";
    document.addEventListener("keydown", esc);
    return () => { root.style.overflow = old; document.removeEventListener("keydown", esc); };
  }, [zoomed]);

  const windows = structure.data?.windows ?? [];
  // Mốc chỉ chọn được ở So sánh HOSE; kiểu xem khác thì mã kéo chỉ số theo mốc đầu (từ đầu năm)
  const w = (compare && windows.find((x) => x.id === win)) || windows[0] || null;
  const largest = structure.data?.largest?.s ?? null;
  const bars = useMemo(() => (live ? [...d.bars, { ...live, v: live.v ?? 0 }] : d.bars), [d.bars, live]);
  const icon = "size-[18px]";
  const retry = <PanelError message={structure.error} onRetry={onRetry} />;

  return (
    <section ref={frame} id="chi-so" aria-label={name}
      className="-mx-4 -mt-5 grid grid-cols-1 border-b border-line sm:-mx-6 sm:-mt-6 min-[961px]:h-[max(620px,calc(100dvh-var(--index-top,104px)))] index-short:h-[max(540px,calc(100dvh-var(--index-top,104px)))] min-[961px]:grid-rows-[minmax(0,1fr)_clamp(132px,20vh,200px)]">
      <div className="flex min-h-0 min-w-0 flex-col px-4 sm:px-6">
        <div className="flex min-w-0 shrink-0 flex-col pt-[18px] min-[961px]:pt-3 index-short:pt-2">
          <div className="min-[961px]:flex min-[961px]:flex-wrap min-[961px]:items-center min-[961px]:gap-x-7">
            <div className="flex min-w-0 items-center gap-3">
              <Flag />
              <h1 className="m-0 text-[25px] leading-tight font-bold tracking-tight text-fg sm:text-3xl">{name}</h1>
              <span className="rounded bg-raised px-2 py-1 text-xs font-semibold text-muted">HOSE</span>
            </div>
            <p className="mt-1.5 mb-0.5 flex flex-wrap items-baseline gap-x-2.5 tabular-nums min-[961px]:my-0">
              <strong className="text-[33px] leading-[1.3] font-bold tracking-tight text-fg sm:text-[43px]">{fmtPrice(snap.value)}</strong>
              <span className="text-[13px] text-muted">điểm</span>
              <span className={cx("text-base font-semibold sm:text-xl", tone(snap.change))}>{fmtChange(snap.change)}</span>
              <span className={cx("text-base font-semibold sm:text-xl", tone(snap.change))}>{fmtChangePct(snap.change_pct)}</span>
            </p>
            <p role="status" className="m-0 flex items-center gap-2.5 text-[13px] text-muted tabular-nums min-[961px]:ml-auto">
              <span aria-hidden="true" className={cx("size-1.5 rounded-full", FEED_DOT[state])} />
              <span>{FEED_LABEL[state]}</span><span aria-hidden="true">·</span>
              <span>{updated ? `${fmtDateTime(updated)} GMT+7` : fmtDate(snap.day)}</span>
            </p>
          </div>
          {notice}
          <nav aria-label="Các phần của trang" className="mt-2 flex gap-7 min-[961px]:mt-0 overflow-x-auto border-b border-line text-sm font-semibold whitespace-nowrap [scrollbar-width:none] max-sm:gap-5 max-sm:text-[13px]">
            {tabs.map((a, i) => (
              <a key={a.id} href={`#${a.id}`} aria-current={i === 0 ? "location" : undefined}
                onClick={(e) => {
                  // Cuộn tại chỗ, không đổi URL: ba tab Thị trường giữ trạng thái theo đường dẫn (MarketTabShell)
                  e.preventDefault();
                  document.getElementById(a.id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                }}
                className={cx("inline-flex min-h-12 shrink-0 items-center border-b-[3px] index-short:min-h-9 no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-index", i === 0 ? "border-index text-fg" : "border-transparent text-muted hover:text-fg")}>
                {a.label}
              </a>
            ))}
          </nav>
        </div>

        <div ref={box} role={zoomed ? "dialog" : undefined} aria-modal={zoomed || undefined} aria-label={zoomed ? "So sánh VN-Index với cổ phiếu HOSE" : undefined}
          className={cx("flex min-h-0 min-w-0 flex-1 flex-col", zoomed ? "fixed inset-0 z-[60] h-dvh bg-bg p-4 sm:p-6" : "pt-3.5 index-short:pt-2")}>
          <div className="mb-2.5 flex items-center justify-between gap-1 index-short:mb-1">
            <div role="group" aria-label="Kiểu biểu đồ" className="flex gap-1 text-sm max-sm:gap-0 max-sm:text-xs">
              {MODES.map((m) => (
                <button key={m.id} type="button" aria-pressed={mode === m.id} disabled={zoomed && m.id !== "compare"} onClick={() => save(m.id, range)} className={cx(btn(mode === m.id), TEXT_BTN, "disabled:hidden")}>
                  <m.icon aria-hidden="true" className={icon} />{m.label}
                </button>
              ))}
            </div>
            <div className="flex gap-1 max-sm:gap-0">
              <button type="button" onClick={() => setReset(reset + 1)} title="Đặt lại biểu đồ" aria-label="Đặt lại biểu đồ" className={cx(btn(false), ICON_BTN)}><RotateCcw aria-hidden="true" className={icon} /></button>
              <button ref={shrink} type="button" onClick={zoomed ? close : expand} title={zoomed ? "Thu nhỏ (Esc)" : "Toàn màn hình"} aria-label={zoomed ? "Thu nhỏ" : "Toàn màn hình"} className={cx(btn(false), ICON_BTN)}>
                {zoomed ? <Minimize2 aria-hidden="true" className={icon} /> : <Maximize aria-hidden="true" className={icon} />}
              </button>
            </div>
          </div>
          {!compare || w ? (
            <>
              <IndexChart mode={mode} range={range} bars={bars} window={w} largest={largest} resetKey={reset} fill={zoomed} />
              <div role="group" aria-label={compare ? "Mốc so sánh" : "Khung thời gian"} className="mt-2 mb-3 flex shrink-0 gap-1 index-short:my-1 overflow-x-auto text-[13px] [scrollbar-width:none] max-sm:gap-0 max-sm:text-xs">
                {compare
                  ? windows.map((x) => <button key={x.id} type="button" aria-pressed={x.id === w!.id} title={`Từ đóng cửa ${fmtDate(x.from)}`} onClick={() => setWin(x.id)} className={cx(btn(x.id === w!.id), TEXT_BTN)}>{x.label}</button>)
                  : RANGES.map((r) => <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => { save(mode, r.id); setReset(reset + 1); }} className={cx(btn(range === r.id), TEXT_BTN)}>{r.label}</button>)}
              </div>
            </>
          ) : (
            <div className="mb-3 h-[424px] min-[961px]:h-auto min-[961px]:min-h-0 min-[961px]:flex-1">
              {structure.loading ? <Skeleton className="size-full" /> : structure.error ? retry : <PanelEmpty>Chưa đủ dữ liệu cổ phiếu để so với chỉ số. Kiểu Đường và Nến vẫn xem được.</PanelEmpty>}
            </div>
          )}
        </div>
      </div>
      <IndexDeck d={d} snap={snap} structure={structure} breadth={breadth} liq={liq} w={w} onRetry={onRetry} />
      {open && !compare && <MarketChart data={d} intraday={card} live={live} loading={cardLoading} onRetry={onRetry} initialRange={range} initialLine={mode === "line"} onClose={close} />}
    </section>
  );
}
