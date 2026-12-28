"use client";

// Phần Chỉ số mở đầu trang VN-Index, theo mockup 28/12/2026. Cột trái: tên, điểm, trạng thái phiên, hàng liên kết các phần,
// biểu đồ ba kiểu (IndexChart), bốn số của phiên, câu so sánh với cổ phiếu trung vị. Cột phải: độ rộng HOSE, mã đóng góp
// nhiều nhất theo mốc đang so sánh. "Mở rộng biểu đồ" mở biểu đồ kỹ thuật (MarketChart: EMA, SMA, RSI, MACD, Đo) phủ cả trang;
// đang So sánh HOSE thì phóng chính biểu đồ so sánh. Số của phiên từ `snap`, số so sánh từ `/api/market/structure`.
import { ChartCandlestick, ChartLine, ChartSpline, Maximize, Minimize2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { shortName } from "@/components/paper/board/boardModel";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChange, fmtChangeCell, fmtChangePct, fmtDate, fmtDateShort, fmtDateTime, fmtDec1, fmtInt, fmtMoveWords, fmtPrice, fmtRatio, fmtShares, fmtVndWords } from "@/lib/format";
import { trapTab } from "@/lib/focusTrap";
import { FEED_DOT, FEED_LABEL, type FeedState } from "@/lib/marketSession";
import type { MarketBreadth, MarketImpact, MarketIndexCard, MarketOverview, MarketSessionLiquidity, MarketStructure, MarketWindow } from "@/lib/types";
import { IndexChart, type IndexMode, type IndexRange } from "./IndexChart";
import { MarketChart, type LiveBar } from "./MarketChart";
import { breadthGroups, PanelEmpty, PanelError, Spark, tone } from "./parts";
import { SymbolButton } from "./QuickView";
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

const btn = (on: boolean) => cx("inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-index max-sm:h-11",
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

function Stat({ label, children, note }: { label: string; children: ReactNode; note: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="m-0 text-[17px] font-semibold tracking-tight text-fg tabular-nums sm:text-xl">{children}</dd>
      <dd className="m-0 min-h-5 text-xs text-muted tabular-nums sm:text-[13px]">{note}</dd>
    </div>
  );
}

/** "10.148,1 tỷ đồng" -> số lớn, đơn vị nhỏ (hai hàm định dạng nối bằng dấu cách không ngắt). */
function WithUnit({ text }: { text: string }) {
  const [n, ...unit] = text.split("\u00a0");
  return <>{n}{unit.length > 0 && <span className="text-[13px] font-semibold tracking-normal text-muted"> {unit.join(" ")}</span>}</>;
}

const COLS = "grid grid-cols-[minmax(0,1fr)_27%_24%] items-center gap-2.5 border-b border-line";

function ImpactRow({ r, name }: { r: MarketImpact; name: string | null | undefined }) {
  return (
    <li className={cx(COLS, "h-[61px]")}>
      <span className="relative flex min-w-0 flex-col items-start">
        <SymbolButton symbol={r.s} className="text-[15px] no-underline! after:absolute after:-inset-y-2.5 after:inset-x-0" />
        <span className="w-full truncate text-xs text-muted" title={name ?? undefined}>{shortName(name ?? null).replace(/^Tập đoàn /, "") || "\u00a0"}</span>
      </span>
      <span title={`${r.s} ${fmtChangePct(r.pct)}`}><Spark values={r.path ?? []} className="h-8 w-full" /></span>
      <span className={cx("text-right text-[15px] font-semibold tabular-nums", tone(r.points))}>{fmtChangeCell(r.points)}</span>
    </li>
  );
}

function Side({ snap, structure, breadth, w, onRetry }: {
  snap: Snapshot; structure: Load<MarketStructure>; breadth: Load<MarketBreadth>; w: MarketWindow | null; onRetry: () => void;
}) {
  const g = snap.breadth ? breadthGroups(snap.breadth) : null;
  const rank = structure.data?.breadth_rank ?? null;
  const health = breadth.data?.health ?? null;
  // Số cuối ngày của phiên khác phiên đang hiện: ghi rõ ngày
  const other = (day: string | null | undefined) => day && day !== snap.day ? <span className="text-muted"> ({fmtDateShort(day)})</span> : null;
  const names = new Map((breadth.data?.stocks ?? []).map((x) => [x.s, x.n]));
  const loading = (structure.loading && !structure.data) || (breadth.loading && !breadth.data);
  const num = "font-semibold tabular-nums";
  return (
    <aside aria-label="Độ rộng và đóng góp" className="flex min-w-0 flex-col border-line px-4 py-6 max-[960px]:border-t sm:px-6 min-[961px]:border-l">
      <section aria-labelledby="do-rong">
        <div className="flex items-center justify-between gap-3">
          <h2 id="do-rong" className="m-0 text-xl font-semibold tracking-tight text-fg">Độ rộng HOSE</h2>
          <span className="rounded bg-raised px-2 py-1 text-xs font-semibold text-muted tabular-nums">{fmtDateShort(snap.day)}</span>
        </div>
        {g ? (
          <>
            <div className="mt-5 mb-2.5 flex h-[9px] gap-[3px] overflow-hidden rounded-full" role="img" aria-label={`${g.up} mã tăng, ${g.unchanged} mã đứng giá, ${g.down} mã giảm`}>
              {g.up > 0 && <span className="bg-pos" style={{ flex: g.up }} />}
              {g.unchanged > 0 && <span className="bg-ref" style={{ flex: g.unchanged }} />}
              {g.down > 0 && <span className="bg-neg" style={{ flex: g.down }} />}
            </div>
            <dl className="m-0 grid grid-cols-3 text-[13px] text-muted">
              {([["Tăng giá", g.up, "text-pos", "text-left", g.ceiling, "trần"], ["Đứng giá", g.unchanged, "text-ref", "text-center", 0, ""], ["Giảm giá", g.down, "text-neg", "text-right", g.floor, "sàn"]] as const).map(([k, v, cls, align, sub, word]) => (
                <div key={k} className={cx("flex flex-col-reverse", align)} title={word ? `Gồm ${fmtInt(sub)} mã ${word}` : undefined}>
                  <dt>{k}</dt><dd className={cx("m-0 text-[23px] leading-snug", num, cls)}>{fmtInt(v)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : breadth.loading ? <Skeleton className="mt-5 h-[70px]" />
          : breadth.error ? <div className="mt-4"><PanelError compact message={breadth.error} onRetry={onRetry} /></div>
          : <p className="mt-4 mb-0 min-h-[72px] text-sm text-muted">Chưa có số độ rộng của phiên này.</p>}
        <dl className="m-0 mt-4 flex flex-col gap-3.5 text-sm text-fg">
          <div className="flex justify-between gap-3"><dt>Mã trên SMA50{other(structure.data?.session_day)}</dt><dd className={cx("m-0", num)}>{rank ? `${fmtDec1(rank.above50)}%` : structure.loading ? <Skeleton className="h-5 w-12" /> : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt>Đỉnh / đáy {fmtInt(health?.high_low_sessions ?? 250)} phiên{other(breadth.data?.session_day)}</dt>
            <dd className={cx("m-0", num)}>{health ? <><span className="text-pos">{fmtInt(health.new_highs.length)}</span><span className="px-2">/</span><span className="text-neg">{fmtInt(health.new_lows.length)}</span></> : breadth.loading ? <Skeleton className="h-5 w-16" /> : "—"}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="dong-gop" className="mt-6 border-t border-line pt-6">
        <h2 id="dong-gop" className="m-0 text-xl font-semibold tracking-tight text-fg">Đóng góp vào VN-Index</h2>
        {w ? (
          <>
            <p className="m-0 text-[13px] text-muted tabular-nums">{w.label} · Ước tính{other(structure.data?.session_day)}</p>
            <div aria-hidden="true" className={cx(COLS, "pt-4 pb-2.5 text-xs text-muted")}><span>Cổ phiếu</span><span className="text-center">Giá trong kỳ</span><span className="text-right">Điểm</span></div>
            <ul className="m-0 list-none p-0">{[...w.up, ...w.down].map((r) => <ImpactRow key={r.s} r={r} name={names.get(r.s)} />)}</ul>
            <p className="mt-3 mb-0 text-[13px] leading-relaxed text-pretty text-muted tabular-nums">
              Ước tính từ {fmtInt(w.n)} mã là {fmtChangeCell(w.estimated)} điểm. VN-Index thực tế thay đổi {fmtChangeCell(w.actual)} điểm.
            </p>
          </>
        ) : loading ? <Skeleton className="mt-4 h-[590px]" />
          : <div className="mt-4">{structure.error ? <PanelError compact message={structure.error} onRetry={onRetry} /> : <PanelEmpty compact>Chưa đủ dữ liệu cổ phiếu để ước tính đóng góp.</PanelEmpty>}</div>}
      </section>
    </aside>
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
  // Mốc chỉ chọn được ở So sánh HOSE; kiểu xem khác thì cột phải và câu kết luận theo mốc đầu (từ đầu năm)
  const w = (compare && windows.find((x) => x.id === win)) || windows[0] || null;
  const largest = structure.data?.largest?.s ?? null;
  const last = w ? w.t.length - 1 : 0;
  const bars = useMemo(() => (live ? [...d.bars, { ...live, v: live.v ?? 0 }] : d.bars), [d.bars, live]);
  // Giá trị giao dịch của phiên đã đóng đến cùng số độ rộng
  const valueLoading = snap.value_vnd == null && breadth.loading && !breadth.data;
  const icon = "size-[18px]";
  const retry = <PanelError message={structure.error} onRetry={onRetry} />;

  return (
    <section id="chi-so" aria-label={name} className="-mx-4 -mt-5 grid grid-cols-1 border-b border-line sm:-mx-6 sm:-mt-6 min-[961px]:grid-cols-[minmax(0,1fr)_clamp(350px,26vw,448px)]">
      <div className="flex min-w-0 flex-col px-4 py-[18px] sm:px-6 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Flag />
            <h1 className="m-0 text-[25px] leading-tight font-bold tracking-tight text-fg sm:text-3xl">{name}</h1>
            <span className="rounded bg-raised px-2 py-1 text-xs font-semibold text-muted">HOSE</span>
          </div>
          <button type="button" onClick={expand} className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[9px] bg-fg px-4 text-sm font-semibold whitespace-nowrap text-bg transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-index max-sm:hidden">
            <Maximize aria-hidden="true" className={icon} />Mở rộng biểu đồ
          </button>
        </div>
        <p className="mt-1.5 mb-0.5 flex flex-wrap items-baseline gap-x-2.5 tabular-nums">
          <strong className="text-[33px] leading-[1.3] font-bold tracking-tight text-fg sm:text-[43px]">{fmtPrice(snap.value)}</strong>
          <span className="text-[13px] text-muted">điểm</span>
          <span className={cx("text-base font-semibold sm:text-xl", tone(snap.change))}>{fmtChange(snap.change)}</span>
          <span className={cx("text-base font-semibold sm:text-xl", tone(snap.change))}>{fmtChangePct(snap.change_pct)}</span>
        </p>
        <p role="status" className="m-0 flex items-center gap-2.5 text-[13px] text-muted tabular-nums">
          <span aria-hidden="true" className={cx("size-1.5 rounded-full", FEED_DOT[state])} />
          <span>{FEED_LABEL[state]}</span><span aria-hidden="true">·</span>
          <span>{updated ? `${fmtDateTime(updated)} GMT+7` : fmtDate(snap.day)}</span>
        </p>
        {notice}
        <nav aria-label="Các phần của trang" className="mt-3 mb-[18px] flex gap-7 overflow-x-auto border-b border-line text-sm font-semibold whitespace-nowrap [scrollbar-width:none] max-sm:gap-5 max-sm:text-[13px]">
          {tabs.map((a, i) => (
            <a key={a.id} href={`#${a.id}`} aria-current={i === 0 ? "location" : undefined}
              onClick={(e) => {
                // Cuộn tại chỗ, không đổi URL: ba tab Thị trường giữ trạng thái theo đường dẫn (MarketTabShell)
                e.preventDefault();
                document.getElementById(a.id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
              }}
              className={cx("inline-flex min-h-12 shrink-0 items-center border-b-[3px] no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-index", i === 0 ? "border-index text-fg" : "border-transparent text-muted hover:text-fg")}>
              {a.label}
            </a>
          ))}
        </nav>

        <div ref={box} role={zoomed ? "dialog" : undefined} aria-modal={zoomed || undefined} aria-label={zoomed ? "So sánh VN-Index với cổ phiếu HOSE" : undefined}
          className={cx("flex min-w-0 flex-col", zoomed && "fixed inset-0 z-[60] h-dvh bg-bg p-4 sm:p-6")}>
          <div className="mb-3 flex items-center justify-between gap-1">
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
              <div role="group" aria-label={compare ? "Mốc so sánh" : "Khung thời gian"} className="mt-2.5 mb-4 flex gap-1 overflow-x-auto text-[13px] [scrollbar-width:none] max-sm:gap-0 max-sm:text-xs">
                {compare
                  ? windows.map((x) => <button key={x.id} type="button" aria-pressed={x.id === w!.id} title={`Từ đóng cửa ${fmtDate(x.from)}`} onClick={() => setWin(x.id)} className={cx(btn(x.id === w!.id), TEXT_BTN)}>{x.label}</button>)
                  : RANGES.map((r) => <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => { save(mode, r.id); setReset(reset + 1); }} className={cx(btn(range === r.id), TEXT_BTN)}>{r.label}</button>)}
              </div>
            </>
          ) : (
            <div className="mb-4 h-[424px] sm:h-[calc(clamp(335px,43vh,540px)+72px)]">
              {structure.loading ? <Skeleton className="size-full" /> : structure.error ? retry : <PanelEmpty>Chưa đủ dữ liệu cổ phiếu để so với chỉ số. Kiểu Đường và Nến vẫn xem được.</PanelEmpty>}
            </div>
          )}
        </div>

        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-[18px] border-t border-line pt-[19px] min-[1151px]:grid-cols-4">
          <Stat label="Biên độ phiên" note={`Mở cửa ${fmtPrice(snap.o)}`}>{snap.l != null && snap.h != null ? <span className="whitespace-nowrap">{fmtPrice(snap.l)} – {fmtPrice(snap.h)}</span> : "—"}</Stat>
          <Stat label="Giá trị giao dịch" note={valueLoading ? "\u00a0" : snap.value_vnd == null ? "Chưa có số" : `${snap.value_kind === "estimated" ? "Ước tính, phiên" : "Trong phiên"} ${fmtDateShort(snap.day)}`}>{valueLoading ? <Skeleton className="h-7 w-32 max-w-full" /> : <WithUnit text={fmtVndWords(snap.value_vnd)} />}</Stat>
          <Stat label="Khối lượng" note={snap.vol_ratio != null ? `${fmtRatio(snap.vol_ratio)} lần trung bình ${d.volume_ma_period} phiên`
            : liq?.ratio_pct != null ? `${fmtDec1(liq.ratio_pct)}% trung bình ${liq.avg_sessions} phiên cùng giờ` : `Phiên ${fmtDateShort(snap.day)}`}><WithUnit text={fmtShares(snap.volume)} /></Stat>
          <Stat label="Thay đổi từ đầu năm" note={d.ytd?.from_date ? `So với ${fmtDate(d.ytd.from_date)}${d.as_of < snap.day ? `, tới phiên ${fmtDateShort(d.as_of)}` : ""}` : "Chưa đủ lịch sử"}>
            <span className={d.ytd?.pct != null ? tone(d.ytd.pct) : undefined}>{fmtChangePct(d.ytd?.pct)}</span>
          </Stat>
        </dl>

        {w ? (
          <div className="mt-5 rounded-[9px] bg-sunken p-4 text-pretty tabular-nums">
            <p className="m-0 text-sm font-semibold text-fg">{w.id === "year" ? `Qua ${w.label}` : w.label}, VN-Index {fmtMoveWords(w.index[last])}, cổ phiếu trung vị {fmtMoveWords(w.median[last])}.</p>
            <p className="m-0 text-[13px] text-muted">
              {w.without_largest && <>Nếu loại {largest}, chỉ số {fmtMoveWords(w.without_largest[last])}. </>}Có {fmtDec1(w.down_pct)}% mã HOSE giảm trong kỳ.
            </p>
          </div>
        ) : structure.loading ? <Skeleton className="mt-5 h-[112px] sm:h-[73px]" /> : null}
      </div>
      <Side snap={snap} structure={structure} breadth={breadth} w={w} onRetry={onRetry} />
      {open && !compare && <MarketChart data={d} intraday={card} live={live} loading={cardLoading} onRetry={onRetry} initialRange={range} initialLine={mode === "line"} onClose={close} />}
    </section>
  );
}
