"use client";

// Trang Lọc cổ phiếu: thanh công cụ (bộ lọc đã lưu, phiên quét, sao chép link), 6 bộ lọc có sẵn, phễu điều kiện bên trái (từ
// 1081px; nhỏ hơn thì mở dạng hộp thoại), kết quả bên phải: lịch sử bộ lọc, ba cách xem (bảng, bản đồ, biểu đồ), khung xem nhanh.
// Từ 1081px vùng làm việc cao vừa màn hình, chỉ thân hai khung cuộn.
// Logic lọc ở `lib/screener.ts`. Mọi lần đổi điều kiện hay đổi bộ lọc đều hoàn tác được nên không hỏi trước.
import { Bell, BellOff, ChartCandlestick, ChartScatter, Check, Download, Filter, Link2, PanelLeft, Rows3, Save, Trash2, TriangleAlert, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { StarButton, WatchNotice, useWatched } from "@/components/watchlist/WatchButton";
import { ApiError, deleteFilter, getScan, setFilterNotify } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt } from "@/lib/format";
import { SCREENER_HREF } from "@/lib/market";
import {
  DEFAULT_SORT, EMPTY_FILTERS, PRESETS, SORT_OPTIONS, START_PRESET, addCond, canon, decodeFilters, encodeFilters, firstDir, funnel, hasHnx, hnxToHose, isActive, matches,
  needsLtsr, needsRules, normalizeFilters, removeCond, replaceCond, sortRows, type Cond, type CondId, type FilterContext, type Filters, type Sort, type SortKey,
} from "@/lib/screener";
import { comparable, compareSessions, countMatches } from "@/lib/screenerHistory";
import { condText, smaText, sortText, type TextContext } from "@/lib/screenerText";
import type { SavedFilter, ScanData } from "@/lib/types";
import { CandleGrid } from "./CandleGrid";
import { exportRows } from "./exportCsv";
import { FunnelPanel } from "./FunnelPanel";
import { HistoryStrip, STRIP, type HistoryColumn } from "./HistoryStrip";
import { PAGE_SIZES, Pagination, type PageSize } from "./Pagination";
import { PresetBar } from "./PresetBar";
import { QuickView } from "./QuickView";
import { COLUMN_SETS, ResultList, ResultsTable, type ColumnSet } from "./ResultsTable";
import { SaveFilterDialog, type SaveMode } from "./SaveFilterDialog";
import { RescanButton, ScanProgressCard, useScanJob } from "./ScanControls";
import { StockMap } from "./StockMap";
import { useMedia } from "./useMedia";
import { useScanCandles } from "./useScanCandles";
import { useScanHistory } from "./useScanHistory";
import { useStored } from "./useStored";

const NEW_FILTER = "";
/** Số bước hoàn tác giữ lại */
const UNDO_DEPTH = 30;
/** Ít hơn hoặc bằng ngưỡng này (và có điều kiện) thì gợi ý nới điều kiện */
const FEW_ROWS = 5;
const PANEL_STATES = ["open", "collapsed"] as const;
const SET_IDS = COLUMN_SETS.map((s) => s.id);

// Điện thoại (dưới 640px, danh sách, cả trang cuộn): mặc định 25 mã mỗi trang thay vì 50
const NARROW = "(max-width: 639px)";
/** Từ 1081px (breakpoint `wide`) khung xem nhanh là ngăn bên phải, nhỏ hơn là hộp thoại */
const WIDE = "(min-width: 1081px)";

const VIEWS = [{ id: "table", label: "Bảng", icon: Rows3 }, { id: "map", label: "Bản đồ", icon: ChartScatter }, { id: "grid", label: "Biểu đồ", icon: ChartCandlestick }] as const;
const VIEW_IDS = VIEWS.map((v) => v.id);
/** Khung cuộn của bảng và lưới: từ 1081px cao theo vùng làm việc, máy tính bảng cao vừa màn hình, điện thoại cuộn cả trang */
const SCROLL_BOX = "sm:max-h-[max(360px,calc(100dvh-20rem))] wide:max-h-none wide:min-h-0 wide:flex-1 wide:basis-0";
const BANNER_BTN = "h-8 cursor-pointer rounded-md px-1.5 font-semibold text-attn underline-offset-2 hover:underline max-sm:h-11";

/** Nhãn đổi đậm nhạt khi chọn: bản đậm giữ chỗ nên nút bên cạnh không xê dịch. */
const Steady = ({ label }: { label: string }) => (
  <span className="grid"><span className="[grid-area:1/1]">{label}</span><span aria-hidden="true" className="invisible font-semibold [grid-area:1/1]">{label}</span></span>
);

/** Trạng thái hoàn tác được: điều kiện, bộ lọc đã lưu đang mở, và bộ điều kiện gốc để biết đã sửa hay chưa. */
interface Draft {
  filters: Filters;
  selectedId: number | null;
}

function start(saved: SavedFilter[], id: number | null, link: string | null): Draft {
  const shared = link ? decodeFilters(link) : EMPTY_FILTERS;
  if (shared.conds.length) return { filters: shared, selectedId: null };
  const f = saved.find((x) => x.id === id) ?? saved[0];
  return f ? { filters: normalizeFilters(f.filters), selectedId: f.id } : { filters: START_PRESET.filters, selectedId: null };
}

/** Phễu cho màn hình hẹp: toàn màn hình trên điện thoại, nút lưu và xem kết quả ở đáy. */
function FilterSheet({ count, header, footer, onClose, children }: {
  count: number;
  header: React.ReactNode;
  footer: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    d.querySelector<HTMLElement>("[data-close]")?.focus(); // mặc định trình duyệt focus nút đầu tiên là "Xóa hết"
  }, []);
  return (
    // Hộp Thêm điều kiện nằm trong hộp này và React chuyển sự kiện close của nó lên đây: chỉ nhận của chính hộp này
    <dialog ref={ref} aria-labelledby={titleId} onClose={(e) => e.target === e.currentTarget && onClose()}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-sm text-fg backdrop:bg-black/60 sm:m-auto sm:h-[min(820px,calc(100dvh-32px))] sm:w-[420px] sm:rounded-xl sm:border sm:border-line">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-1 border-b border-line py-1.5 pr-2 pl-4">
          <h2 id={titleId} className="m-0 mr-auto text-base font-semibold">Điều kiện</h2>
          {header}
          <button type="button" data-close aria-label="Đóng" onClick={() => ref.current?.close()} className="grid size-11 cursor-pointer place-items-center rounded-lg text-fg-2 hover:bg-raised">
            <X aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-thin">{children}</div>
        <div className="flex gap-2 border-t border-line p-3">
          <div className="min-w-max flex-1">{footer}</div>
          <Button className="flex-1 tabular-nums" onClick={() => ref.current?.close()}>Xem {fmtInt(count)} mã</Button>
        </div>
      </div>
    </dialog>
  );
}

/** Gợi ý nới điều kiện khi không có hoặc ít mã khớp: bỏ điều kiện nào thì thêm bao nhiêu mã (đếm bằng đúng hàm lọc). */
function RelaxHints({ hints }: { hints: { id: CondId; label: string; gain: number; apply: () => void }[] }) {
  if (!hints.length) return null;
  return (
    <ul aria-label="Gợi ý bỏ điều kiện" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {hints.map((h) => (
        <li key={h.id} className="max-w-full">
          <button type="button" onClick={h.apply}
            className="inline-flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-left text-xs text-fg-2 transition-colors hover:border-attn hover:text-fg max-sm:min-h-10">
            <span className="min-w-0">Bỏ “{h.label}”</span>
            <span className="flex-none font-semibold text-attn tabular-nums">thêm {fmtInt(h.gain)} mã</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const TOOL_BTN = "inline-flex h-8 flex-none cursor-pointer items-center gap-1.5 rounded-md px-2 text-[13px] whitespace-nowrap text-muted hover:bg-raised hover:text-fg disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted max-wide:h-10";

/** Sao chép link kèm mọi điều kiện. Trình duyệt chặn bộ nhớ tạm thì đưa link lên thanh địa chỉ để chép tay. */
function CopyLink({ filters, onBlocked }: { filters: Filters; onBlocked: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  async function copy() {
    const path = `${SCREENER_HREF}?dk=${encodeURIComponent(encodeFilters(filters))}`;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
    } catch {
      window.history.replaceState(null, "", path);
      onBlocked();
    }
  }
  return (
    <Button variant="ghost" onClick={() => void copy()} disabled={!filters.conds.some(isActive)} title="Link mở trang này với đúng các điều kiện đang đặt"
      className="inline-flex h-9! items-center gap-2 px-3! text-[13px] disabled:cursor-default max-sm:px-2.5!">
      {copied ? <Check aria-hidden="true" className="size-4 text-attn" /> : <Link2 aria-hidden="true" className="size-4" />}
      {/* Hai nhãn xếp chồng: đổi chữ không làm nút đổi cỡ */}
      <span className="grid max-sm:sr-only">
        <span className={cx("[grid-area:1/1]", copied && "invisible")}>Sao chép link</span>
        <span aria-hidden="true" className={cx("[grid-area:1/1]", !copied && "invisible")}>Đã sao chép</span>
      </span>
      <span role="status" className="sr-only">{copied ? "Đã sao chép link" : ""}</span>
    </Button>
  );
}

export function ScreenerView({ data, saved: initialSaved, initialId = null, initialLink = null }: {
  data: ScanData;
  saved: SavedFilter[];
  /** ?bo-loc=<id> (từ trang Hôm nay): mở bộ lọc đã lưu đó nếu còn */
  initialId?: number | null;
  /** ?dk=<điều kiện>: link chia sẻ */
  initialLink?: string | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [saved, setSaved] = useState(initialSaved);
  const [draft, setDraft] = useState<Draft>(() => start(initialSaved, initialId, initialLink));
  const [past, setPast] = useState<Draft[]>([]);
  const { filters, selectedId } = draft;
  /** `live`: đang kéo hoặc đang gõ tiếp, nằm chung một bước hoàn tác. */
  function change(next: Partial<Draft>, live = false) {
    if (!live) setPast((p) => [...p.slice(-(UNDO_DEPTH - 1)), draft]);
    setDraft({ ...draft, ...next });
  }
  const setFilters = (f: Filters, live = false) => change({ filters: f }, live);
  function undo() {
    if (!past.length) return;
    setDraft(past[past.length - 1]);
    setPast(past.slice(0, -1));
  }
  // Ctrl+Z (Cmd+Z) hoàn tác điều kiện; trong ô nhập, ô chọn thì để trình duyệt xử lý như thường
  const undoRef = useRef(undo);
  useEffect(() => { undoRef.current = undo; });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input:not([type=checkbox]), textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      undoRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [saving, setSaving] = useState<SaveMode | null>(null);
  const [sheet, setSheet] = useState(false);
  const [panelState, setPanelState] = useStored("wyckoff_screener_panel", PANEL_STATES, "open");
  const [columnSet, setColumnSet] = useStored("wyckoff_screener_columns", SET_IDS, "overview");
  const [mode, setMode] = useStored("wyckoff_screener_view", VIEW_IDS, "table");
  const collapsed = panelState === "collapsed";
  // Số mã mỗi trang: người dùng chọn thì giữ lựa chọn; chưa chọn thì 25 trên điện thoại, 50 từ 640px
  const [pageSizeChoice, setPageSize] = useState<PageSize | null>(null);
  const narrow = useMedia(NARROW), wide = useMedia(WIDE);
  const pageSize = pageSizeChoice ?? (narrow ? PAGE_SIZES[0] : PAGE_SIZES[1]);
  const sectionRef = useRef<HTMLElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onDone = useCallback(() => startTransition(() => router.refresh()), [router]);
  // Nút Theo dõi trên từng mã (#43); danh sách này cũng là điều kiện "Chỉ mã đang theo dõi"
  const watched = useWatched();
  // `dense`: nút nhỏ trong hàng bảng (chuột); danh sách điện thoại giữ vùng chạm 44px
  const star = (symbol: string, dense?: boolean) => (
    <StarButton compact symbol={symbol} watched={watched.symbols?.has(symbol) ?? false} disabled={!watched.symbols || watched.busy === symbol} onClick={() => watched.toggle(symbol)} className={dense ? "size-7!" : undefined} />
  );
  const job = useScanJob(data.job, onDone);
  // Chỉ báo dừng / lỗi của lượt quét vừa kết thúc khi đang mở trang, không phải lượt cũ
  const [initialFinished] = useState(data.job.finished);
  const justFinished = !job.progress.running && job.progress.finished !== initialFinished;

  const [smaFast, smaSlow] = data.sma_periods;
  const text = useMemo<TextContext>(() => ({ sma: [smaFast, smaSlow], sectors: new Map(data.sectors.map((s) => [s.id, s.label])) }), [smaFast, smaSlow, data.sectors]);
  const ctx = useMemo<FilterContext>(() => ({ watched: watched.symbols }), [watched.symbols]);
  const selected = saved.find((f) => f.id === selectedId) ?? null;
  const dirty = selected != null && canon(normalizeFilters(selected.filters)) !== canon(filters);
  const active = filters.conds.filter(isActive);

  // Xem danh sách của một phiên quét cũ: giữ danh sách đang xem tới khi phiên mới bấm tải xong
  const [old, setOld] = useState<ScanData | null>(null);
  const [waiting, setWaiting] = useState<{ day: string; failed: boolean } | null>(null);
  const asked = useRef(0);
  const oldScans = useRef(new Map<string, ScanData>());
  const view = old ?? data;
  const asOf = view.as_of;
  const loadingDay = waiting != null && !waiting.failed;
  async function goTo(day: string) {
    const id = ++asked.current;
    if (day === data.as_of || day === old?.as_of) {
      if (day === data.as_of) setOld(null);
      return setWaiting(null);
    }
    setWaiting({ day, failed: false });
    try {
      const d = oldScans.current.get(day) ?? (await getScan(day));
      oldScans.current.set(day, d);
      if (id !== asked.current) return;
      setOld(d);
      setWaiting(null);
    } catch {
      if (id === asked.current) setWaiting({ day, failed: true });
    }
  }

  const flow = useMemo(() => funnel(view.rows, filters, ctx), [view.rows, filters, ctx]);
  const rows = useMemo(() => sortRows(flow.rows, sort, text.sectors), [flow.rows, sort, text.sectors]);

  // Lịch sử bộ lọc: tải sau khi danh sách đã hiện. Đếm lại 30 phiên theo giá trị trễ để kéo khoảng số vẫn mượt.
  const history = useScanHistory(data.as_of ? data.finished : null, data.held);
  const sessions = history.sessions;
  const sessionIndex = sessions?.findIndex((s) => s.asOf === asOf) ?? -1;
  const session = sessions?.[sessionIndex] ?? null;
  const before = sessions?.[sessionIndex - 1] ?? null;
  const lateFilters = useDeferredValue(filters);
  const columns = useMemo<HistoryColumn[] | null>(() => {
    if (!sessions) return null;
    const latest = sessions[sessions.length - 1], rules = needsRules(lateFilters), ltsr = needsLtsr(lateFilters);
    return sessions.map((s) => ({ asOf: s.asOf, count: countMatches(s.rows, (r) => matches(r, lateFilters, ctx)), oldRules: s !== latest && !comparable(s, latest, rules, ltsr) }));
  }, [sessions, lateFilters, ctx]);
  const filtering = lateFilters.conds.some(isActive);
  const moves = useMemo(
    () => (session && before && filtering && comparable(session, before, needsRules(lateFilters), needsLtsr(lateFilters)) ? compareSessions(session.rows, before.rows, (r) => matches(r, lateFilters, ctx)) : null),
    [session, before, filtering, lateFilters, ctx],
  );
  const movesNote = !filtering ? "Đặt điều kiện để thấy mã mới khớp và mã không còn khớp so với phiên trước."
    : !before ? "Chưa có phiên quét trước đó để so mã mới khớp."
    : `Phiên này và phiên trước quét bằng hai bộ quy tắc ${needsLtsr(lateFilters) ? "" : "Wyckoff "}khác nhau nên không so mã mới khớp.`;
  const fresh = useMemo<ReadonlySet<string>>(() => new Set(moves?.entered), [moves]);

  // Phân trang: đổi điều kiện, sắp xếp hay số dòng mỗi trang thì về trang 1 (so khóa ngay khi render, không cần effect)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const viewKey = `${canon(filters)}|${sort.key}|${sort.dir}|${pageSize}|${asOf}`;
  const [paging, setPaging] = useState({ key: viewKey, page: 1 });
  const page = paging.key === viewKey ? Math.min(paging.page, pages) : 1;
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  // Danh sách đổi thì về dòng đầu, không giữ vị trí cuộn cũ: từ 640px là khung bảng; điện thoại (cả trang cuộn) đưa đầu danh
  // sách lên dưới thanh kết quả ghim nếu đã cuộn qua. Lần vẽ đầu không cuộn trang.
  const firstView = useRef(true);
  useEffect(() => {
    sectionRef.current?.querySelector("[data-results]")?.scrollTo({ top: 0 });
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    if (!window.matchMedia(NARROW).matches) return;
    const top = sectionRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) sectionRef.current?.scrollIntoView({ block: "start" });
  }, [viewKey, page]);

  // Khung xem nhanh một mã. Qua mã khác bằng ↑ ↓ thì trang kết quả đi theo.
  const [sel, setSel] = useState<{ symbol: string; keyboard: boolean } | null>(null);
  const selRow = sel ? view.rows.find((r) => r.symbol === sel.symbol) : undefined;
  const selIndex = sel ? rows.findIndex((r) => r.symbol === sel.symbol) : -1;
  const opener = useRef<HTMLElement | null>(null);       // nút đã mở khung, để trả focus khi mã không có trong bảng
  function open(symbol: string, keyboard = false) {
    if (!sel) opener.current = document.activeElement as HTMLElement | null;
    setSel({ symbol, keyboard });
    const i = rows.findIndex((r) => r.symbol === symbol);
    if (i >= 0) setPaging({ key: viewKey, page: Math.floor(i / pageSize) + 1 });
  }
  const shownItem = (symbol: string) => [...(sectionRef.current?.querySelectorAll<HTMLElement>(`[data-symbol="${symbol}"]`) ?? [])].find((el) => el.offsetParent != null);
  function closeQuick() {
    const inside = document.activeElement?.closest("#quick-view") != null;
    const symbol = sel?.symbol;
    setSel(null);
    if (inside && symbol) requestAnimationFrame(() => {
      const back = opener.current?.isConnected && opener.current !== document.body ? opener.current : sectionRef.current?.querySelector<HTMLElement>('[aria-label="Cách xem"] [aria-pressed="true"]');
      (shownItem(symbol)?.querySelector<HTMLElement>("a, :scope > button") ?? back)?.focus({ preventScroll: true });
    });
  }
  const selSymbol = sel?.symbol;
  useEffect(() => {
    if (selSymbol) shownItem(selSymbol)?.scrollIntoView({ block: "nearest" });
  }, [selSymbol, page]);
  // Tải kèm mã trước, mã sau để bấm ↑ ↓ thấy biểu đồ ngay
  const quickCandles = useScanCandles(selRow ? [selRow.symbol, rows[selIndex + 1]?.symbol, rows[selIndex - 1]?.symbol].filter((s) => s != null) : [], asOf, data.finished, 120);
  const gridCandles = useScanCandles(mode === "grid" ? pageRows.map((r) => r.symbol) : [], asOf, data.finished);

  const stale = asOf ? view.rows.filter((r) => r.as_of < asOf).length : 0;
  const few = asOf != null && active.length > 0 && rows.length <= FEW_ROWS;
  // Bộ lọc cũ chỉ chọn sàn HNX: không còn mã nào từ 28/12/2026, giải thích thay vì gợi ý nới khoảng
  const hnx = active.find(hasHnx);
  const hnxOnly = hnx?.in.length === 1 ? hnx : undefined;
  const hints = !few ? [] : active
    .map((c) => {
      const next = removeCond(filters, c.id);
      return { id: c.id, label: condText(c, text), gain: view.rows.filter((r) => matches(r, next, ctx)).length - rows.length, apply: () => setFilters(next) };
    })
    .filter((h) => h.gain > 0)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 3);

  function pick(value: string) {
    if (value === NEW_FILTER) {
      // Đang ở "Bộ lọc mới" rồi: chọn lúc trang chưa sẵn sàng thì React trả ô về giá trị này, không được xóa điều kiện
      if (selectedId != null) change({ filters: EMPTY_FILTERS, selectedId: null });
      return;
    }
    const f = saved.find((x) => x.id === Number(value));
    if (f && f.id !== selectedId) change({ filters: normalizeFilters(f.filters), selectedId: f.id });
  }
  async function remove() {
    if (!selected || !window.confirm(`Xóa bộ lọc “${selected.name}”?`)) return;
    try {
      await deleteFilter(selected.id);
      setSaved((xs) => xs.filter((x) => x.id !== selected.id));
      setDraft((d) => ({ ...d, selectedId: null }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không xóa được bộ lọc. Thử lại sau.");
    }
  }
  const [switching, setSwitching] = useState(false);
  async function toggleNotify(f: SavedFilter) {
    setSwitching(true);
    setError(null);
    try {
      const { notify } = await setFilterNotify(f.id, !f.notify);
      setSaved((xs) => xs.map((x) => (x.id === f.id ? { ...x, notify } : x)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Không ${f.notify ? "tắt" : "bật"} được báo ở chuông. Thử lại sau.`);
    } finally {
      setSwitching(false);
    }
  }
  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: firstDir(key) }));

  const [sortBy, sortDir] = sortText(sort, text);
  const scanning = job.progress.running;
  const paged = asOf != null && mode !== "map" && rows.length > PAGE_SIZES[0];
  const tools = (
    <>
      <button type="button" disabled={!past.length} onClick={undo} title="Hoàn tác thay đổi gần nhất (Ctrl+Z)" className={TOOL_BTN}>
        <Undo2 aria-hidden="true" className="size-3.5" />Hoàn tác
      </button>
      <button type="button" disabled={!filters.conds.length} onClick={() => setFilters(EMPTY_FILTERS)} className={TOOL_BTN}>Xóa hết</button>
    </>
  );
  const panel = (
    <FunnelPanel rows={view.rows} steps={flow.steps} ctx={ctx} text={text} held={data.held.length}
      onEdit={(c: Cond, live?: boolean) => setFilters(replaceCond(filters, c), live)}
      onAdd={(id) => setFilters(addCond(filters, id))} onRemove={(id) => setFilters(removeCond(filters, id))} />
  );
  // Hai nút tách bạch: Cập nhật ghi đè bộ lọc đang chọn (chỉ bật khi đã sửa), Lưu mới luôn tạo bộ lọc khác
  const saveButtons = selected ? (
    <div className="flex gap-2">
      <Button onClick={() => setSaving("update")} disabled={!dirty} title={dirty ? `Ghi đè “${selected.name}”` : "Chưa sửa điều kiện nào"}
        className="flex-1 px-2! text-[13px] disabled:cursor-default wide:h-10!">Cập nhật</Button>
      <Button variant="ghost" onClick={() => setSaving("new")} className="flex-1 px-2! text-[13px] wide:h-10!">Lưu mới</Button>
    </div>
  ) : (
    <Button variant={sheet ? "ghost" : "primary"} onClick={() => setSaving("new")} className="inline-flex w-full items-center justify-center gap-2 text-[13px] wide:h-10!">
      <Save aria-hidden="true" className="size-4" />Lưu bộ lọc
    </Button>
  );
  const note = (
    <span className="text-xs text-faint">Danh sách chỉ mô tả trạng thái theo điều kiện bạn đặt, không xếp hạng và không phải khuyến nghị.</span>
  );
  const stateLabel = scanning ? "Đang quét thị trường…" : asOf ? `Phiên ${fmtDate(asOf)}` : "Chưa có lượt quét";
  const sheetButton = (
    <Button variant="ghost" onClick={() => setSheet(true)} className="inline-flex flex-none items-center gap-2 px-3! text-[13px] tabular-nums sm:h-9! max-sm:gap-1.5 max-sm:px-2.5!">
      <Filter aria-hidden="true" className="size-4 sm:max-md:hidden" />Điều kiện <span className={active.length ? "text-attn" : "text-faint"}>{active.length}</span>
    </Button>
  );

  return (
    <>
      <SetStatus kind={scanning ? "loading" : asOf ? "ok" : "error"} text={scanning ? stateLabel : asOf ? `Quét phiên ${fmtDate(asOf)} · ${view.rows.length} mã` : stateLabel} />
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="m-0 text-xl font-bold tracking-tight whitespace-nowrap text-fg sm:text-2xl">Lọc cổ phiếu</h1>
        {saved.length > 0 && (
          <div className="flex min-w-0 items-center gap-1.5 max-sm:order-last max-sm:w-full">
            <select aria-label="Bộ lọc đã lưu" value={selected?.id ?? NEW_FILTER} onChange={(e) => pick(e.target.value)}
              className="h-9 min-w-0 rounded-lg border border-line-strong bg-surface px-2.5 text-[13px] text-fg outline-none focus:border-attn max-sm:h-11 max-sm:flex-1 max-sm:text-base sm:w-[220px]">
              <optgroup label="Bộ lọc của bạn">{saved.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>
              <option value={NEW_FILTER}>{selected || !filters.conds.length ? "Bộ lọc mới" : "Chưa lưu"}</option>
            </select>
            {selected && (
              <button type="button" aria-pressed={selected.notify} aria-label="Báo ở chuông khi có mã mới khớp" disabled={switching} onClick={() => void toggleNotify(selected)}
                title={selected.notify ? "Đang báo ở chuông khi bộ lọc này có mã mới khớp. Bấm để tắt." : "Báo ở chuông khi bộ lọc này có mã mới khớp"}
                className={cx("grid size-9 flex-none cursor-pointer place-items-center rounded-lg hover:bg-raised disabled:cursor-default max-sm:size-11", selected.notify ? "text-attn" : "text-faint hover:text-fg")}>
                {selected.notify ? <Bell aria-hidden="true" className="size-4" /> : <BellOff aria-hidden="true" className="size-4" />}
              </button>
            )}
            {selected && (
              <button type="button" aria-label={`Xóa bộ lọc ${selected.name}`} title="Xóa bộ lọc đã lưu" onClick={() => void remove()} className="grid size-9 flex-none cursor-pointer place-items-center rounded-lg text-faint hover:bg-raised hover:text-neg max-sm:size-11">
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            )}
            {dirty && (
              <span className="inline-flex flex-none items-center gap-1 text-xs text-notice-warn">
                <span role="status">Đã sửa<span className="max-sm:sr-only">, chưa lưu</span></span>
                <button type="button" onClick={() => setFilters(normalizeFilters(selected.filters))} title={`Về điều kiện đã lưu của “${selected.name}”`}
                  className="h-8 cursor-pointer rounded-md px-2 text-fg-2 underline-offset-2 hover:bg-raised hover:text-fg hover:underline max-sm:h-11">Khôi phục</button>
              </span>
            )}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="flex items-center gap-x-2 pr-1 text-xs whitespace-nowrap text-muted tabular-nums max-sm:hidden">
            {scanning && <span aria-hidden="true" className="size-1.5 rounded-full bg-event motion-safe:animate-blink" />}
            {stateLabel}
            {stale > 0 && (
              <span className="inline-flex items-center gap-1 text-event max-md:hidden" title={`${fmtInt(stale)} mã có giá cũ hơn phiên ${fmtDate(asOf)}, ghi rõ ngày cạnh mã. Bấm “Quét lại” để cập nhật.`}>
                <TriangleAlert aria-hidden="true" className="size-3.5" />{fmtInt(stale)} mã có giá cũ hơn
              </span>
            )}
          </span>
          {/* Góp ý gắn vào thanh công cụ thay cho nút nổi (SupportEntry ẩn nút nổi): nút nổi đè cột cuối và phân trang */}
          <SupportEntry className="h-9 w-9 justify-center px-0 [&>span]:hidden" />
          <CopyLink filters={filters} onBlocked={() => setError("Trình duyệt chặn sao chép. Link đã nằm trên thanh địa chỉ, bạn chép từ đó.")} />
          <RescanButton busy={scanning} onStart={() => void job.start()} className="h-9! px-3! text-[13px]" />
        </div>
      </div>

      {scanning && <ScanProgressCard progress={job.progress} onStop={() => void job.stop()} />}
      {justFinished && job.progress.error && <p role="alert" className="m-0 text-[13px] text-neg">Lượt quét lỗi: {job.progress.error}. Bấm “Quét lại” để thử lần nữa.</p>}
      {justFinished && job.progress.stopped && <p role="status" className="m-0 text-[13px] text-muted">Đã dừng lượt quét; bảng vẫn là kết quả của lượt trước.</p>}
      {(job.error || error) && <p role="alert" className="m-0 text-[13px] text-neg">{job.error ?? error}</p>}

      {asOf != null && <PresetBar rows={view.rows} now={session} before={before} filters={filters} sma={text.sma} onPick={(p) => canon(p.filters) !== canon(filters) && change({ filters: p.filters, selectedId: null })} />}

      <main className="flex flex-col gap-4 wide:h-[max(480px,calc(100dvh-19.5rem))] wide:flex-row">
        <section aria-label="Điều kiện lọc" className={cx("flex flex-col overflow-hidden rounded-xl border border-line bg-surface max-wide:hidden wide:w-[304px] wide:flex-none min-[1360px]:w-[328px]", collapsed && "wide:hidden")}>
          <div className="flex h-11 flex-none items-center border-b border-line pr-2 pl-4">
            <h2 className="m-0 mr-auto text-sm font-semibold">Điều kiện</h2>
            {tools}
            <button type="button" onClick={() => setPanelState("collapsed")} aria-label="Thu gọn phần điều kiện" title="Thu gọn để bảng rộng hơn" className={cx(TOOL_BTN, "w-8 justify-center px-0")}>
              <PanelLeft aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-thin">{panel}</div>
          <div className="flex-none border-t border-line p-3">{!sheet && saveButtons}</div>
        </section>
        {/* Phễu thu gọn: cả dải hẹp là nút mở lại */}
        {collapsed && (
          <button type="button" onClick={() => setPanelState("open")} aria-label={`Mở phần điều kiện, ${active.length} đang dùng`} title="Mở phần điều kiện"
            className="hidden w-11 flex-none cursor-pointer flex-col items-center gap-3 rounded-xl border border-line bg-surface py-3 text-fg-2 hover:border-line-strong hover:bg-raised hover:text-fg wide:flex">
            <PanelLeft aria-hidden="true" className="size-4" />
            <span className={cx("text-[13px] font-semibold tabular-nums", active.length ? "text-attn" : "text-faint")}>{active.length}</span>
            <span className="text-xs font-semibold [writing-mode:vertical-rl]">Điều kiện</span>
          </button>
        )}

        <section ref={sectionRef} aria-labelledby="results-title" className="relative flex min-w-0 flex-1 scroll-mt-0 flex-col overflow-hidden rounded-xl border border-line bg-surface max-sm:-mx-4 max-sm:overflow-visible max-sm:rounded-none max-sm:border-x-0">
          {/* Số mã khớp, lịch sử bộ lọc, mã mới khớp. Điện thoại: ô số mã khớp là thanh ghim ở đỉnh vì cả trang cuộn. */}
          <div className={STRIP}>
            <div className="z-10 flex flex-none items-center px-4 max-sm:sticky max-sm:top-0 max-sm:gap-x-2 max-sm:border-b max-sm:border-line max-sm:bg-surface max-sm:py-2 sm:w-[128px] sm:pr-0">
              <h2 id="results-title" className="m-0 flex min-w-0 items-center gap-2 font-normal tabular-nums max-[359px]:flex-col max-[359px]:items-start max-[359px]:gap-0.5 max-sm:flex-none sm:flex-col sm:items-start sm:gap-1.5">
                <span className="text-[32px] leading-none font-bold tracking-tight max-sm:text-2xl">{fmtInt(rows.length)}</span>
                <span className="min-w-0 text-xs leading-[1.35] text-muted">
                  <span className="block whitespace-nowrap">mã khớp<span className="max-sm:hidden"> trên {fmtInt(view.rows.length)}</span></span>
                  {asOf && <span className="block whitespace-nowrap max-[374px]:hidden sm:hidden">phiên {fmtDateShort(asOf)}</span>}
                </span>
              </h2>
              {/* Điện thoại hẹp: ô sắp xếp co lại, số mã khớp và nút Điều kiện giữ nguyên */}
              <div className="ml-auto flex min-w-0 items-center gap-2 sm:hidden">
                <select aria-label="Sắp xếp" value={`${sort.key}:${sort.dir}`}
                  onChange={(e) => {
                    const [key, dir] = e.target.value.split(":");
                    setSort({ key: key as SortKey, dir: Number(dir) as 1 | -1 });
                  }}
                  className="h-11 max-w-[96px] min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-attn">
                  {SORT_OPTIONS.map((o) => <option key={o.key} value={`${o.key}:${o.dir}`}>{smaText(o.label, text.sma)}</option>)}
                  {!SORT_OPTIONS.some((o) => o.key === sort.key && o.dir === sort.dir) && <option value={`${sort.key}:${sort.dir}`}>Theo cột đã bấm</option>}
                </select>
                {sheetButton}
              </div>
            </div>
            {asOf && <HistoryStrip columns={columns} failed={history.failed} onRetry={history.retry} shown={waiting?.day ?? asOf} moves={moves} note={movesNote} onPick={(day) => void goTo(day)} onOpen={open} />}
          </div>
          {(old || waiting) && (
            <div role="status" className="flex min-h-9 flex-none flex-wrap items-center gap-x-2 border-b border-line bg-attn-soft px-4 text-[13px] text-fg tabular-nums">
              {!waiting ? `Đang xem danh sách của phiên ${fmtDate(asOf)}.` : waiting.failed ? `Không tải được danh sách phiên ${fmtDate(waiting.day)}.` : `Đang tải danh sách phiên ${fmtDate(waiting.day)}…`}
              {waiting?.failed && <button type="button" onClick={() => void goTo(waiting.day)} className={BANNER_BTN}>Thử lại</button>}
              <button type="button" onClick={() => void goTo(data.as_of as string)} className={BANNER_BTN}>Về phiên mới nhất</button>
            </div>
          )}
          {asOf && (
            <div className="flex h-11 flex-none items-center gap-x-4 border-b border-line px-4 max-md:gap-x-2.5 max-sm:h-[60px]">
              <div role="group" aria-label="Cách xem" className="flex flex-none gap-0.5 rounded-lg border border-line-strong p-0.5 max-sm:flex-1">
                {VIEWS.map((v) => (
                  <button key={v.id} type="button" aria-pressed={v.id === mode} onClick={() => setMode(v.id)}
                    className={cx("inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 text-[13px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-attn max-sm:h-10 max-sm:flex-1", v.id === mode ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>
                    <v.icon aria-hidden="true" className="size-3.5 max-[359px]:hidden" />
                    <Steady label={v.label} />
                  </button>
                ))}
              </div>
              {mode === "table" && (
                <>
                  <div role="group" aria-label="Bộ cột" className="flex self-stretch max-lg:hidden">
                    {COLUMN_SETS.map((s) => (
                      <button key={s.id} type="button" aria-pressed={s.id === columnSet} onClick={() => setColumnSet(s.id)}
                        className={cx("relative cursor-pointer px-2.5 text-[13px] whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn", s.id === columnSet ? "font-semibold text-fg" : "text-muted hover:text-fg")}>
                        <Steady label={s.label} />
                        {s.id === columnSet && <span aria-hidden="true" className="absolute inset-x-2.5 bottom-0 h-0.5 bg-attn" />}
                      </button>
                    ))}
                  </div>
                  {/* Máy tính bảng: không đủ chỗ cho bốn nhãn cạnh cách xem và nút Điều kiện */}
                  <select aria-label="Bộ cột" value={columnSet} onChange={(e) => setColumnSet(e.target.value as ColumnSet)}
                    className="h-9 min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-attn max-sm:hidden lg:hidden">
                    {COLUMN_SETS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </>
              )}
              <div className="flex min-w-0 items-center gap-2 sm:ml-auto">
                {mode !== "map" && <span id="results-order" className="min-w-0 truncate text-xs text-muted max-[1279px]:hidden">Xếp theo {sortBy}{sortDir && `, ${sortDir} trước`}</span>}
                <button type="button" disabled={!rows.length || loadingDay} onClick={() => exportRows(rows, asOf, text)} aria-label="Xuất CSV" title={`Tải ${fmtInt(rows.length)} mã đang khớp thành file CSV, mở được bằng Excel`}
                  className="inline-flex h-8 flex-none cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong px-2 text-[13px] whitespace-nowrap text-fg-2 hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-attn disabled:cursor-default disabled:opacity-40 sm:max-wide:h-9 max-sm:size-11">
                  <Download aria-hidden="true" className="size-4" /><span aria-hidden="true" className="max-[1439px]:hidden">Xuất CSV</span>
                </button>
                <div className="max-sm:hidden wide:hidden">{sheetButton}</div>
              </div>
            </div>
          )}
          {/* Phễu đang ẩn (màn hẹp hoặc thu gọn): điều kiện đang dùng ghi thành một hàng vuốt ngang, bỏ được từng cái */}
          {active.length > 0 && (
            <ul aria-label="Điều kiện đang dùng" className={cx("m-0 flex flex-none list-none gap-1.5 overflow-x-auto border-b border-line px-4 py-2 no-scrollbar", !collapsed && "wide:hidden")}>
              {active.map((c) => {
                const label = condText(c, text);
                return (
                  <li key={c.id} className="inline-flex h-7 max-w-[280px] flex-none items-center rounded-[7px] bg-attn-soft pl-2.5 text-xs text-fg tabular-nums max-sm:h-9">
                    <span className="truncate">{label}</span>
                    <button type="button" aria-label={`Bỏ điều kiện ${label}`} title="Bỏ điều kiện" onClick={() => setFilters(removeCond(filters, c.id))} className="grid h-full w-7 flex-none cursor-pointer place-items-center text-muted hover:text-fg max-sm:w-9">
                      <X aria-hidden="true" className="size-3" strokeWidth={2.6} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!asOf ? (
            <div className="flex min-h-[320px] flex-1 flex-col items-start justify-center gap-3 px-5 py-8 text-fg-2">
              <p className="m-0 text-base font-semibold text-fg">Chưa có lượt quét nào</p>
              <p className="m-0 text-[13px]">Bấm “Quét lại” để phân tích mọi mã trong dữ liệu, hoặc chạy <code className="font-mono">python scripts/scan_market.py</code>.</p>
              <RescanButton busy={scanning} onStart={() => void job.start()} />
            </div>
          ) : rows.length === 0 ? (
            <div className="flex min-h-[320px] flex-1 flex-col items-start justify-center gap-3 px-5 py-8 text-fg-2">
              <p className="m-0 text-base font-semibold text-fg">{hnxOnly ? "Sàn HNX không còn cổ phiếu nào" : active.length > 1 ? `Không có mã nào khớp cả ${active.length} điều kiện` : "Không có mã nào khớp điều kiện này"}</p>
              <p className="m-0 text-[13px]">{hnxOnly ? "Từ 28/12/2026 cổ phiếu HNX chuyển sang giao dịch trên HOSE. Đổi điều kiện Sàn sang HOSE để thấy các mã đó." : hints.length ? "Bỏ một điều kiện dưới đây, hoặc nới rộng khoảng đang chọn." : "Nới rộng khoảng đang chọn hoặc bỏ bớt điều kiện."}</p>
              {hnxOnly && <Button onClick={() => setFilters(replaceCond(filters, hnxToHose(hnxOnly)))} className="h-9! text-[13px] max-sm:h-11!">Đổi sàn sang HOSE</Button>}
              <RelaxHints hints={hints} />
              <Button variant="ghost" onClick={() => setFilters(EMPTY_FILTERS)} className="h-9! text-[13px] max-sm:h-11!">Xóa hết điều kiện</Button>
            </div>
          ) : (
            <>
              <WatchNotice notice={watched.notice} onClose={watched.clearNotice} className="flex-none px-4 pt-2" />
              {few && hints.length > 0 && (
                <div className="flex flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2 text-[13px] text-fg-2"><span>Ít mã khớp.</span><RelaxHints hints={hints} /></div>
              )}
              {/* Đang tải phiên khác: giữ danh sách cũ, làm mờ, không để trống */}
              <div aria-busy={loadingDay} className={cx("flex flex-col transition-opacity wide:min-h-0 wide:flex-1", loadingDay && "pointer-events-none opacity-50")}>
                {mode === "table" ? (
                  <>
                    <ResultsTable rows={pageRows} asOf={asOf} set={columnSet} sort={sort} onSort={onSort} text={text} star={star} fresh={fresh} selected={sel?.symbol ?? null} onOpen={open} className={SCROLL_BOX} />
                    <ResultList rows={pageRows} asOf={asOf} star={star} fresh={fresh} selected={sel?.symbol ?? null} onOpen={open} />
                  </>
                ) : mode === "map" ? (
                  <StockMap rows={view.rows} matched={rows} filters={filters} ctx={ctx} text={text} selected={sel?.symbol ?? null} onOpen={open} onRegion={(f) => setFilters(f)}
                    className="h-[max(420px,calc(100dvh-24rem))] max-sm:h-[520px] wide:h-auto wide:min-h-0 wide:flex-1" />
                ) : (
                  <CandleGrid rows={pageRows} asOf={asOf} candles={gridCandles.get} failed={gridCandles.failed} onRetry={gridCandles.retry} fresh={fresh} selected={sel?.symbol ?? null} onOpen={open} className={cx(SCROLL_BOX, "max-sm:overflow-visible")} />
                )}
              </div>
            </>
          )}

          <div className="flex flex-none flex-col border-t border-line">
            {paged && <Pagination page={page} pageSize={pageSize} total={rows.length} onPage={(p) => setPaging({ key: viewKey, page: p })} onPageSize={setPageSize} className="px-4" extra={<span className="max-[1439px]:hidden">{note}</span>} />}
            <div className={cx("flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-xs text-muted", paged && "border-t border-line", paged && !view.failed.length && !data.notices.length && "min-[1440px]:hidden")}>
              <span className={paged ? "min-[1440px]:hidden" : undefined}>{note}</span>
              {view.failed.length > 0 && (
                <span className="max-w-full truncate tabular-nums" title={view.failed.map((f) => `${f.symbol} (${f.reason})`).join("; ")}>
                  Không quét được {fmtInt(view.failed.length)} mã: {view.failed.map((f) => f.symbol).join(", ")}
                </span>
              )}
              {data.notices.map((n) => <span key={n}>{n}</span>)}
              {rows.length > 0 && <span className="ml-auto max-wide:hidden wide:max-[1239px]:hidden">Bấm {mode === "table" ? "một dòng" : mode === "map" ? "một chấm" : "một ô"} để xem nhanh, phím ↑ ↓ để qua mã khác</span>}
            </div>
          </div>
          {selRow && asOf && (
            <QuickView key={wide ? "aside" : "dialog"} modal={!wide} r={selRow} asOf={asOf} candles={quickCandles.get(selRow.symbol)} failed={quickCandles.failed} onRetry={quickCandles.retry}
              conds={filters.conds} ctx={ctx} text={text} star={star(selRow.symbol)} focus={sel?.keyboard ?? false}
              onPrev={selIndex > 0 ? () => open(rows[selIndex - 1].symbol) : null} onNext={selIndex >= 0 && selIndex + 1 < rows.length ? () => open(rows[selIndex + 1].symbol) : null} onClose={closeQuick} />
          )}
        </section>
      </main>

      {sheet && <FilterSheet count={rows.length} header={tools} footer={saveButtons} onClose={() => setSheet(false)}>{panel}</FilterSheet>}
      {saving && (
        <SaveFilterDialog
          mode={saving}
          filters={filters}
          summary={active.map((c) => condText(c, text))}
          suggested={smaText(PRESETS.find((p) => canon(p.filters) === canon(filters))?.title ?? "", text.sma)}
          current={selected}
          saved={saved}
          onClose={() => setSaving(null)}
          onSaved={(f) => {
            setSaved((xs) => [...xs.filter((x) => x.id !== f.id), f].sort((a, b) => a.name.localeCompare(b.name, "vi")));
            setDraft((d) => ({ ...d, selectedId: f.id }));
          }}
        />
      )}
    </>
  );
}
