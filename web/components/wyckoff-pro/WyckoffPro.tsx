"use client";

// Trang Phương pháp Wyckoff (/co-phieu/<mã>) theo mockup Wyckoff Pro V4 người dùng chọn ngày 29/12/2026
// (docs/handoff-dashboard.md#trang-phương-pháp-wyckoff): thanh mã kèm nút công cụ, ba cột Watchlist | biểu đồ và kịch bản | phân tích.
// Layout vẽ trang này (components/dashboard/WorkspaceLayout.tsx) nên đổi mã chỉ thay số liệu; mọi phần là ô của một lưới (Pro.module.css).
// Màn rộng: ba cột cao vừa phần còn lại của cửa sổ, ẩn được từng cột hai bên. Dưới 860px: mỗi lúc một phần (Biểu đồ, Kịch bản, Phân tích,
// Watchlist) chọn ở thanh dưới; phần khác chỉ ẩn bằng CSS nên biểu đồ không dựng lại, giữ khung nhìn và nét vẽ.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { Banner } from "@/components/dashboard/Banner";
import { ExplanationProvider } from "@/components/dashboard/ExplanationContext";
import { useReanalyze } from "@/components/dashboard/useReanalyze";
import { SetStatus } from "@/components/layout/StatusContext";
import { loadSymbols } from "@/components/search/SymbolSearch";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/Card";
import { noteIndex, type ChartNote } from "@/lib/chartNotes";
import { fmtDate, readyText } from "@/lib/format";
import { LEGAL_PAGES, PATTERN_PARAM, PLAN_PARAM } from "@/lib/market";
import { useColumns, useRoom } from "@/lib/proLayout";
import type { Analysis, LtsrPattern, ProScenario, SymbolItem, Timeframe } from "@/lib/types";
import { useRealtime, type Realtime } from "@/lib/useRealtime";
import {
  dataStatus, drawKey, parseDrawings, parseRules, placeLive, readStore, ruleHit, rulesKey, shownQuote, storageOwner, writeStore, type Drawing, type PriceRule,
} from "@/lib/wyckoffPro";
import { AiDialog } from "./AiDialog";
import { AlertDialog } from "./AlertDialog";
import { AnalysisPanel, PATTERN_TAB } from "./AnalysisPanel";
import { BacktestDialog } from "./BacktestDialog";
import { EvaluationDialog } from "./EvaluationDialog";
import { FramesDialog } from "./FramesDialog";
import css from "./Pro.module.css";
import { ProChart, type Columns, type FocusTarget, type Reveal } from "./ProChart";
import { ProDialog } from "./ProDialog";
import { ProIcon, type ProIconName } from "./ProIcon";
import { ProWatchlist } from "./ProWatchlist";
import { QuoteBar } from "./QuoteBar";
import { ScannerDialog } from "./ScannerDialog";
import { ScenarioCards } from "./ScenarioCards";
import { PlanDialog } from "./PlanDialog";
import { GlossaryDialog } from "./SmallDialogs";
import { NotesPanel, NoteToast } from "./NotesPanel";
import { useChartNotes } from "./useChartNotes";

type Dialog = "ai" | "frames" | "backtest" | "alert" | "terms" | "basis" | "plan";
/** Phần đang xem ở màn hẹp */
type View = "chart" | "cases" | "analysis" | "list";
const VIEWS: { id: View; label: string; icon: ProIconName }[] = [
  { id: "chart", label: "Biểu đồ", icon: "bars" }, { id: "cases", label: "Kịch bản", icon: "up" }, { id: "analysis", label: "Phân tích", icon: "spark" }, { id: "list", label: "Watchlist", icon: "star" },
];
const PHONE_PX = 700;
const STACK_PX = 860;   // hẹp hơn: mỗi lúc một phần, thẻ kịch bản ở mục riêng (cùng mốc với Pro.module.css)
const MAX_DRAWINGS = 50;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** `children`: phần của page.tsx (bảng lỗi, hạn mức xem). Luôn ở cùng một chỗ trong cây để không dựng lại. `loading`: lần vào
 *  trang đầu tiên, chưa có phân tích. Không có `data` và không `loading` là trang đang hiện bảng lỗi. */
export function WyckoffPro({ data, pending, loading, symbol, tf, asOf, wrap, children }: {
  data: Analysis | null; pending: boolean; loading: boolean; symbol: string; tf: Timeframe; asOf: string | null;
  /** Bọc phần vẽ từ dữ liệu bằng ranh giới lỗi của layout */
  wrap: (body: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  // Một nguồn giá trực tiếp cho cả thanh mã, biểu đồ và dòng của mã đó ở Watchlist; chưa có phân tích thì không hỏi (DEMO)
  const rt = useRealtime(data?.symbol ?? "DEMO", data?.timeframe ?? tf);
  const live = { session: rt.session, symbol: data?.symbol ?? null, bar: rt.data };
  const [scan, setScan] = useState(false);
  const [list, setList] = useState(false);
  const [view, setView] = useState<View>("chart");
  const openScan = useCallback(() => { setList(false); setScan(true); }, []);
  const state = data ? "ready" : loading ? "loading" : "error";
  const pageRef = useRef<HTMLDivElement>(null);
  const width = useRoom(pageRef, state);
  const cols = useColumns();
  const columns: Columns = { ...cols.shown, toggle: cols.toggle, openList: () => setList(true) };

  // Màn hẹp: nút vừa bấm có thể nằm ở phần vừa ẩn, khi đó focus về nút Biểu đồ của thanh chuyển; phần mới hiện từ mép trên
  const grabRef = useRef(false);
  const showChart = useCallback(() => { grabRef.current = true; setView("chart"); }, []);
  useEffect(() => {
    const page = pageRef.current;
    const y = page?.querySelector("[data-page-top]")?.getBoundingClientRect().bottom ?? 0;
    if (y < 0) window.scrollBy(0, y - 8);
    if (!grabRef.current) return;
    grabRef.current = false;
    const el = document.activeElement;
    if (!el || el === document.body || !(el as HTMLElement).offsetParent) page?.querySelector<HTMLElement>('[data-view-id="chart"]')?.focus({ preventScroll: true });
  }, [view]);

  return (
    <div ref={pageRef} className={css.page} data-state={state} data-view={view} data-list={cols.shown.list ? undefined : "off"} data-analysis={cols.shown.analysis ? undefined : "off"}>
      <div className={css.slot}>{children}</div>
      {data ? wrap(<ProBody data={data} rt={rt} pending={pending} compact={width > 0 && width < PHONE_PX} stacked={width > 0 && width < STACK_PX} columns={columns} onScan={openScan} onChart={showChart} />) : loading ? <ProSkeleton /> : null}
      {/* Đứng sau trong thứ tự Tab: không phải đi qua cả danh sách mã mới tới thanh nút và biểu đồ. Chỗ trên màn do `grid-area` đặt */}
      <ProWatchlist symbol={symbol} tf={tf} asOf={asOf} live={live} onScan={openScan} onOpen={showChart} className={css.side} />
      {state !== "error" && (
        <div role="group" aria-label="Phần đang xem" className={css.views}>
          {VIEWS.map((v) => <button key={v.id} type="button" data-view-id={v.id} aria-pressed={view === v.id} onClick={() => setView(v.id)}><ProIcon name={v.icon} size={20} />{v.label}</button>)}
        </div>
      )}
      {scan && <ScannerDialog onClose={() => setScan(false)} />}
      {list && (
        <ProDialog title="Chọn mã" onClose={() => setList(false)}>
          <ProWatchlist symbol={symbol} tf={tf} asOf={asOf} live={live} onScan={openScan} onOpen={() => setList(false)} className={css.listInDialog} />
        </ProDialog>
      )}
    </div>
  );
}

function ProBody({ data: d, rt, pending, compact, stacked, columns, onScan, onChart }: {
  data: Analysis; rt: Realtime; pending: boolean; compact: boolean; stacked: boolean; columns: Columns; onScan: () => void;
  /** Đưa màn hẹp về phần Biểu đồ */
  onChart: () => void;
}) {
  const params = useSearchParams(), phien = params.get("phien");
  const live = useMemo(() => placeLive(d, rt.data), [d, rt.data]);
  const quote = shownQuote(d, rt.data, live);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [on, setOn] = useState<Record<ProScenario["id"], boolean>>({ down: false, up: false });
  const [casesOpen, setCasesOpen] = useState(false);                   // hai thẻ và hai đường mặc định ẩn, người dùng tự bật
  const [basis, setBasis] = useState<ProScenario["id"]>("down");       // kịch bản đang đọc ở hộp Đánh giá
  const [alertFor, setAlertFor] = useState<ProScenario | null>(null);  // kịch bản vừa bấm Cảnh báo
  const [aiSeen, setAiSeen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [picked, setPicked] = useState<{ page: string; date: string; n: number } | null>(null);
  const [symbols, setSymbols] = useState<SymbolItem[]>([]);
  const [who, setWho] = useState<string | null>(null);
  const [, refresh] = useState(0);                                     // vẽ lại sau khi lưu cảnh báo
  const [sketch, setSketch] = useState<{ page: string; items: Drawing[] } | null>(null);
  const { reanalyze, refreshing } = useReanalyze(d.symbol, d.timeframe);

  useEffect(() => { storageOwner().then(setWho, () => {}); }, []);
  useEffect(() => {
    let alive = true;
    loadSymbols().then((all) => { if (alive) setSymbols(all); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const info = useMemo(() => symbols.find((x) => x.symbol === d.symbol) ?? null, [symbols, d.symbol]);   // đổi mã là có tên, sàn ngay

  // Phiên tô sáng: vừa bấm ở trang này, không thì phiên trong link "Định vị" của mã khác. Đổi mã, khung thì vạch cũ tự mất
  const page = `${d.symbol}-${d.timeframe}`;
  const locate = useCallback((date: string) => {
    setPicked((v) => ({ page, date, n: (v?.n ?? 0) + 1 }));
    onChart();
  }, [page, onChart]);
  const date = picked?.page === page ? picked.date : phien && ISO_DAY.test(phien) ? phien : null;
  const seq = `${page}|${picked?.page === page ? picked.n : phien}`;
  const focus = useMemo<FocusTarget | null>(() => (date ? { date, seq } : null), [date, seq]);

  // Mẫu hình LTSR: link từ Lọc cổ phiếu, chuông (`?mau-hinh=1`) mở sẵn tab và lớp vẽ; mở tab thì bật lớp vẽ, trừ khi người dùng đã tự tắt
  const patternLink = params.has(PATTERN_PARAM);
  const [tabPick, setTab] = useState<number | null>(null);
  const tab = tabPick ?? (patternLink ? PATTERN_TAB : 0);
  const [patternPick, setPatternOn] = useState<boolean | null>(null);
  const [past, setPast] = useState<{ page: string; id: string } | null>(null);
  // Chỉ tự vẽ mẫu hình hiện tại; lần trước chỉ vẽ khi người dùng chọn, để mức cũ không bị đọc là đang hiệu lực
  const drawable = [d.ltsr?.current, ...(d.ltsr?.past ?? [])].filter((x): x is LtsrPattern => !!x?.events.some((e) => e.mark));
  const pattern = drawable.find((x) => past?.page === page && x.id === past.id) ?? drawable.find((x) => x === d.ltsr?.current) ?? null;
  const showPattern = (id: string) => {
    const last = drawable.find((x) => x.id === id)?.events.findLast((e) => e.mark);
    setPast({ page, id });
    setPatternOn(true);
    if (last) locate(last.date);
  };

  // Hộp đóng lại sau khi đã mở hộp khác thì không đóng nhầm hộp mới
  const close = (which: Dialog) => () => setDialog((cur) => (cur === which ? null : cur));
  const scenarios = useMemo(() => d.pro.scenarios.filter((s) => on[s.id]), [d, on]);
  /** Bật đường minh họa: đóng hộp thoại, về biểu đồ và đưa đường vừa bật vào khung nhìn. */
  const draw = (id: ProScenario["id"]) => {
    setOn((v) => ({ ...v, [id]: true }));
    setCasesOpen(true);
    setDialog(null);
    setReveal((v) => ({ n: (v?.n ?? 0) + 1, text: `Đã vẽ đường ${d.pro.scenarios.find((s) => s.id === id)?.title ?? ""} trên biểu đồ` }));
    onChart();
  };
  const toggle = (id: ProScenario["id"]) => (on[id] ? setOn((v) => ({ ...v, [id]: false })) : draw(id));
  const showCases = (show: boolean) => { setCasesOpen(show); setOn({ down: show, up: show }); };
  const openBasis = (id: ProScenario["id"]) => { setBasis(id); setDialog("basis"); };
  const openAlert = (s: ProScenario | null) => { setAlertFor(s); setDialog("alert"); };
  const openAi = () => { setAiSeen(true); setDialog("ai"); };
  // Link từ Toàn cảnh, chuông (`?ke-hoach=1`) mở sẵn hộp Kế hoạch của bạn; đóng hộp thì bỏ tham số để tải lại trang không mở lại
  const planLink = params.has(PLAN_PARAM);
  const closePlan = () => {
    close("plan")();
    if (!planLink) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(PLAN_PARAM);
    window.history.replaceState(null, "", url);
  };

  // Ghi chú trên biểu đồ (#113): viết ở phiên gần nhất, sửa, định vị đều đưa màn hẹp về phần Biểu đồ
  const notes = useChartNotes(d.symbol, compact);
  const writeNote = () => { notes.begin(d.bars[d.bars.length - 1].t); onChart(); };
  const showNote = (n: ChartNote) => {
    notes.setShown(true);
    notes.collapse(n, false);
    const i = noteIndex(d.bars, n.day, d.timeframe);
    if (i >= 0) locate(d.bars[i].t); else onChart();
  };
  const rules = who ? parseRules(readStore(rulesKey(who, d.symbol))) : [];
  const hits = rules.filter((r) => ruleHit(r, d.pro.quote.price)).length;
  const save = (key: ((w: string) => string), value: string | null) => {
    if (!who || !writeStore(key(who), value)) return false;
    refresh((n) => n + 1);
    return true;
  };
  const from = alertFor ?? d.pro.scenarios.find((s) => s.id === d.pro.lead.id) ?? d.pro.scenarios[0];
  const start: PriceRule = { side: from.id, price: from.level };
  // Nét vẽ: đọc bản đã lưu của mã và khung; trình duyệt không lưu được thì vẫn giữ trong lúc mở trang
  const stored = useMemo(() => (who ? parseDrawings(readStore(drawKey(who, d.symbol, d.timeframe))) : []), [who, d.symbol, d.timeframe]);
  const drawings = sketch?.page === page ? sketch.items : stored;
  const saveDrawings = (items: Drawing[]) => {
    const kept = items.slice(-MAX_DRAWINGS);
    setSketch({ page, items: kept });
    if (who) writeStore(drawKey(who, d.symbol, d.timeframe), kept.length ? JSON.stringify(kept) : null);
  };
  const status = dataStatus(d, rt.data, rt.stale);
  const sub = [d.symbol, info?.exchange, d.timeframe, fmtDate(d.as_of)].filter(Boolean).join(" · ");
  const notices = d.notices.filter((t) => !(d.symbol === "DEMO" && t.includes("DEMO")));

  return (
    <ExplanationProvider symbol={d.symbol} tf={d.timeframe} enabled={aiSeen}>
      <SetStatus kind="ok" text={readyText(d.symbol, d.as_of)} />
      <div data-page-top className={cx(css.top, css.dim)} data-pending={pending}>
        <QuoteBar data={d} info={info} quote={quote} alerts={{ saved: rules.length, hit: hits }}
          onFrames={() => setDialog("frames")} onBacktest={() => setDialog("backtest")} onScan={onScan} onNote={writeNote} onAlert={() => openAlert(null)} />
        {notices.length > 0 && <Banner notices={notices} warnings={[]} />}
      </div>
      <main className={cx(css.center, expanded && css.expanded)} aria-busy={pending || undefined}>
        <div aria-hidden="true" className={cx("pointer-events-none absolute inset-x-2 top-0 z-10 h-0.5 overflow-hidden rounded-full", !pending && "invisible")}><div className="ws-progress h-full w-1/3 rounded-full bg-pro" /></div>
        <div className={cx(css.fill, css.dim)} data-pending={pending}>
          <ProChart data={d} live={live} realtime={rt} status={status} refresh={{ busy: refreshing, run: reanalyze }} scenarios={scenarios} drawings={drawings} onDrawings={saveDrawings} notes={notes}
            focus={focus} reveal={reveal} columns={columns} compact={compact} expanded={expanded} onExpanded={setExpanded} casesOpen={casesOpen && !stacked} onForecast={showCases}
            pattern={pattern} patternOn={patternPick ?? tab === PATTERN_TAB} onPattern={setPatternOn} />
          <ScenarioCards open={casesOpen} items={d.pro.scenarios} active={on} onToggle={toggle} onBasis={openBasis} onAlert={openAlert} />
        </div>
      </main>
      <div className={cx(css.analysis, css.dim)} data-pending={pending}>
        <AnalysisPanel data={d} price={quote.price} notes={<NotesPanel key={d.symbol} data={d} notes={notes} onWrite={writeNote} onEdit={(n) => { showNote(n); notes.revise(n); }} onLocate={showNote} />} tab={tab} onTab={setTab} pattern={pattern} onPattern={showPattern} onAsk={openAi} onPlan={() => setDialog("plan")} onGlossary={() => setDialog("terms")} onEvent={locate} onBasis={openBasis} />
      </div>
      <ProFoot asOf={d.as_of} />

      <NoteToast message={notes.message} onClose={notes.dismiss} />
      <AiDialog key={page} data={d} exchange={info?.exchange ?? null} open={dialog === "ai"} onClose={close("ai")} onDraw={draw} onFrames={() => setDialog("frames")} />
      {dialog === "frames" && <FramesDialog symbol={d.symbol} tf={d.timeframe} onBacktest={() => setDialog("backtest")} onAsk={openAi} onClose={close("frames")} />}
      {dialog === "backtest" && <BacktestDialog symbol={d.symbol} onLocate={(day) => { setDialog(null); locate(day); }} onClose={close("backtest")} />}
      {(dialog === "plan" || (dialog === null && planLink)) && <PlanDialog key={d.symbol} symbol={d.symbol} onClose={closePlan} />}
      {dialog === "terms" && <GlossaryDialog onClose={close("terms")} />}
      {dialog === "basis" && <EvaluationDialog sub={sub} pro={d.pro} shown={basis} onPick={setBasis} onDraw={draw} onAlert={openAlert} onClose={close("basis")} />}
      {dialog === "alert" && <AlertDialog symbol={d.symbol} sub={sub} pro={d.pro} start={start} rules={rules} onSave={(next) => save((w) => rulesKey(w, d.symbol), next.length ? JSON.stringify(next) : null)} onClose={close("alert")} />}
    </ExplanationProvider>
  );
}

/** Một dòng cuối trang. Màn rộng: thay cho chân trang chung (Pro.module.css ẩn đi) để cả trang vừa một khung màn hình, nên phải đủ link pháp lý. */
function ProFoot({ asOf }: { asOf: string | null }) {
  return (
    <div className={css.foot}>
      <nav aria-label="Văn bản pháp lý" className={css.legal}>{LEGAL_PAGES.map((p) => <Link key={p.slug} href={p.href}>{p.label}</Link>)}</nav>
      <span className={css.push}>{asOf && `Dữ liệu tới phiên ${fmtDate(asOf)}. `}Không phải khuyến nghị đầu tư</span>
      <SupportEntry />
    </div>
  );
}

/** Khung giữ chỗ lúc vào trang lần đầu, đúng kích thước ba cột; Watchlist đã có sẵn. */
function ProSkeleton() {
  return (
    <>
      <div data-page-top className={css.top} aria-busy="true" aria-label="Đang tải thanh mã">
        <div className={css.quote}><Skeleton className="h-11 w-40" /><Skeleton className="h-11 w-32" /><Skeleton className={cx("h-10 w-60", css.metrics)} /><div className={css.actions}><Skeleton className="h-10 w-full min-w-0" /></div></div>
      </div>
      <main className={css.center} aria-busy="true" aria-label="Đang tải biểu đồ">
        <div className={css.fill}>
          <div className={cx(css.panel, css.chart, "p-4")}><Skeleton className="h-8 w-2/3 flex-none" /><Skeleton className="mt-4 min-h-0 flex-1" /></div>
          <div className={css.cases} data-open="false"><Skeleton className="h-[116px]" /><Skeleton className="h-[116px]" /></div>
        </div>
      </main>
      <div className={css.analysis} aria-busy="true" aria-label="Đang tải phân tích">
        <div className={cx(css.panel, "gap-4 p-4")}><Skeleton className="h-8" /><Skeleton className="h-20" /><Skeleton className="h-28" /><Skeleton className="h-16" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      </div>
      <ProFoot asOf={null} />
    </>
  );
}
