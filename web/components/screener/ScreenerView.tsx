"use client";

// Trang Lọc cổ phiếu: một toolbar (tên trang, bộ lọc đã lưu, phiên quét), bảng điều kiện bên trái (từ 1081px; nhỏ hơn thì mở
// dạng hộp thoại), kết quả bên phải. Từ 1081px vùng làm việc cao vừa màn hình, chỉ thân hai khung cuộn. Logic lọc ở
// `lib/screener.ts`, giao diện không đổi cách lọc.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { StarButton, WatchNotice, useWatched } from "@/components/watchlist/WatchButton";
import { cx } from "@/components/ui/Card";
import { ApiError, deleteFilter } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { EMPTY_FILTERS, SORT_OPTIONS, activeChips, matches, normalizeFilters, sortRows, type Filters, type SortKey } from "@/lib/screener";
import type { SavedFilter, ScanData } from "@/lib/types";
import { FilterPanel } from "./FilterPanel";
import { ResultCards, ResultsTable } from "./ResultsTable";
import { SaveFilterDialog, type SaveMode } from "./SaveFilterDialog";
import { PAGE_SIZES, Pagination, type PageSize } from "./Pagination";
import { RescanButton, ScanProgressCard, useScanJob } from "./ScanControls";

const FILTER_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 5h18l-7 8v6l-4 2v-8Z" />
  </svg>
);
const SAVE_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 3h11l3 3v15H5Z" />
    <path d="M8 3v5h7V3" />
  </svg>
);
const SELECT = "h-11 min-w-0 rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-fg outline-none focus:border-pos";
const NEW_FILTER = "";

/** Toolbar đầu trang: tên trang (PageTitle của layout bỏ qua trang này để không lặp), rồi các nhóm điều khiển cùng hàng. */
function PageBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="m-0 text-xl font-bold tracking-tight whitespace-nowrap text-fg sm:text-2xl">Lọc cổ phiếu</h1>
      <span aria-hidden="true" className="h-6 w-px bg-line max-sm:hidden" />
      {children}
    </div>
  );
}

const UNDO_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);
/** Số bước hoàn tác giữ lại */
const UNDO_DEPTH = 30;

// Thu gọn bảng điều kiện (từ 1081px): lưu ở localStorage của máy này; server và lần vẽ đầu coi như đang mở
const PANEL_KEY = "wyckoff_screener_panel";
const PANEL_EVENT = "wyckoff:screener-panel";
function subscribePanel(cb: () => void) {
  window.addEventListener(PANEL_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PANEL_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function readPanelCollapsed() {
  try {
    return localStorage.getItem(PANEL_KEY) === "collapsed";
  } catch {
    return false;
  }
}
function setPanelCollapsed(collapsed: boolean) {
  try {
    if (collapsed) localStorage.setItem(PANEL_KEY, "collapsed");
    else localStorage.removeItem(PANEL_KEY);
  } catch {
    // Trình duyệt chặn localStorage: không nhớ được, vẫn đổi trong phiên này qua sự kiện
  }
  window.dispatchEvent(new Event(PANEL_EVENT));
}
// Điện thoại (dưới 640px, danh sách thẻ, cả trang cuộn): mặc định 25 mã mỗi trang thay vì 50
const NARROW = "(max-width: 639px)";
function subscribeNarrow(cb: () => void) {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const readNarrow = () => window.matchMedia(NARROW).matches;
const PANEL_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" />
  </svg>
);

const CLOSE_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg>
);

/** Thanh kết quả hiện tối đa ngần này chip, còn lại gộp vào nút "+N" (bấm để xem hết) */
const CHIP_LIMIT = 4;

/** Ít hơn hoặc bằng ngưỡng này (và có điều kiện) thì gợi ý nới điều kiện */
const FEW_ROWS = 5;

/** Chuỗi so sánh hai bộ điều kiện (bỏ điều kiện số rỗng, cố định thứ tự khóa) để biết bộ lọc đã lưu có bị sửa chưa. */
function canon(f: Filters): string {
  const num = Object.fromEntries(Object.entries(f.num).filter(([, v]) => v != null).sort(([a], [b]) => a.localeCompare(b)));
  return JSON.stringify({ ...f, stages: [...f.stages].sort(), statuses: [...f.statuses].sort(), phases: [...f.phases].sort(), num });
}

/** Hộp điều kiện cho màn hình hẹp: toàn màn hình trên điện thoại, nút lưu và xem kết quả ở đáy. */
function FilterSheet({ count, active, onClear, onClose, footer, children }: {
  count: number;
  active: number;
  onClear: () => void;
  onClose: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-sm text-fg backdrop:bg-black/60 sm:m-auto sm:h-[min(820px,calc(100dvh-32px))] sm:w-[420px] sm:rounded-xl sm:border sm:border-line"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-line py-2 pr-2 pl-4">
          <h2 id={titleId} className="m-0 text-base font-semibold">Điều kiện <span className="font-normal text-muted tabular-nums">· {active} đang dùng</span></h2>
          <button type="button" disabled={!active} onClick={onClear} className="ml-auto h-9 cursor-pointer rounded-lg px-2 text-[13px] text-muted hover:text-fg disabled:cursor-default disabled:opacity-50">
            Xóa hết
          </button>
          <button type="button" aria-label="Đóng" onClick={() => ref.current?.close()} className="grid size-11 cursor-pointer place-items-center rounded-lg text-fg-2 hover:bg-raised">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg>
          </button>
        </div>
        <div data-filter-scroll className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-thin">{children}</div>
        <div className="flex flex-col gap-2 border-t border-line p-4">
          {footer}
          <Button className="w-full tabular-nums" onClick={() => ref.current?.close()}>Xem {count} mã</Button>
        </div>
      </div>
    </dialog>
  );
}

/** Thẻ một điều kiện đang dùng, có nút bỏ riêng. */
function ActiveChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <li className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-pos-dim bg-pos-soft pr-0.5 pl-2.5 text-xs font-medium text-pos-hover">
      <span className="truncate">{label}</span>
      <button type="button" aria-label={`Bỏ điều kiện ${label}`} title="Bỏ điều kiện" onClick={onClear} className="grid size-6 flex-none cursor-pointer place-items-center rounded-full hover:bg-pos-dim hover:text-fg">
        {CLOSE_ICON}
      </button>
    </li>
  );
}

/** Gợi ý nới điều kiện khi không có hoặc ít mã khớp: bỏ điều kiện nào thì thêm bao nhiêu mã (đếm bằng đúng hàm lọc). */
function RelaxHints({ hints, onPick }: { hints: { id: string; label: string; gain: number; apply: () => void }[]; onPick?: () => void }) {
  if (!hints.length) return null;
  return (
    <ul aria-label="Gợi ý bỏ điều kiện" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {hints.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            onClick={() => { h.apply(); onPick?.(); }}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs text-fg-2 transition-colors hover:border-pos hover:text-fg"
          >
            Bỏ “{h.label}”
            <span className="font-mono font-semibold text-pos-hover tabular-nums">+{h.gain} mã</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ScreenerView({ data, saved: initialSaved, initialId = null }: { data: ScanData; saved: SavedFilter[]; initialId?: number | null }) {
  // Mặc định bộ lọc đầu tiên; ?bo-loc=<id> (từ trang Hôm nay) mở bộ lọc đó nếu còn tồn tại
  const initial = initialSaved.find((f) => f.id === initialId) ?? initialSaved[0] ?? null;
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [saved, setSaved] = useState(initialSaved);
  const [selectedId, setSelectedId] = useState<number | null>(initial?.id ?? null);
  const [filters, setFiltersRaw] = useState<Filters>(() => (initial ? normalizeFilters(initial.filters) : EMPTY_FILTERS));
  // Hoàn tác: các bộ điều kiện trước đó (mới nhất ở cuối). Chọn bộ lọc đã lưu khác thì bắt đầu lại.
  const [past, setPast] = useState<Filters[]>([]);
  function setFilters(next: Filters) {
    if (canon(next) === canon(filters)) return;
    setPast((p) => [...p.slice(-(UNDO_DEPTH - 1)), filters]);
    setFiltersRaw(next);
  }
  function undo() {
    if (!past.length) return;
    setFiltersRaw(past[past.length - 1]);
    setPast(past.slice(0, -1));
  }
  // Ctrl+Z (Cmd+Z) hoàn tác điều kiện; trong ô nhập, ô chọn thì để trình duyệt xử lý như thường
  const undoRef = useRef(undo);
  useEffect(() => { undoRef.current = undo; });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      undoRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "value20", dir: -1 });
  const [saving, setSaving] = useState<SaveMode | null>(null);
  const [sheet, setSheet] = useState(false);
  const [allChips, setAllChips] = useState(false);
  // Số mã mỗi trang: người dùng chọn thì giữ lựa chọn; chưa chọn thì 25 trên điện thoại, 50 từ 640px
  const [pageSizeChoice, setPageSize] = useState<PageSize | null>(null);
  const narrow = useSyncExternalStore(subscribeNarrow, readNarrow, () => false);
  const pageSize = pageSizeChoice ?? (narrow ? PAGE_SIZES[0] : PAGE_SIZES[1]);
  const sectionRef = useRef<HTMLElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onDone = useCallback(() => startTransition(() => router.refresh()), [router]);
  // Nút Theo dõi trên từng mã (#43)
  const watched = useWatched();
  // `dense`: nút nhỏ trong hàng bảng (chuột); thẻ điện thoại giữ vùng chạm 44px
  const star = (symbol: string, dense?: boolean) => (
    <StarButton compact symbol={symbol} watched={watched.symbols?.has(symbol) ?? false} disabled={!watched.symbols || watched.busy === symbol} onClick={() => watched.toggle(symbol)} className={dense ? "size-7!" : undefined} />
  );
  const job = useScanJob(data.job, onDone);
  // Chỉ báo dừng / lỗi của lượt quét vừa kết thúc khi đang mở trang, không phải lượt cũ
  const [initialFinished] = useState(data.job.finished);
  const justFinished = !job.progress.running && job.progress.finished !== initialFinished;

  const selected = saved.find((f) => f.id === selectedId) ?? null;
  const dirty = selected != null && canon(normalizeFilters(selected.filters)) !== canon(filters);
  const chips = activeChips(filters);
  const rows = useMemo(() => sortRows(data.rows.filter((r) => matches(r, filters)), sort.key, sort.dir), [data.rows, filters, sort]);
  // Phân trang: đổi điều kiện, sắp xếp hay số dòng mỗi trang thì về trang 1 (so khóa ngay khi render, không cần effect)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const viewKey = `${canon(filters)}|${sort.key}|${sort.dir}|${pageSize}`;
  const [paging, setPaging] = useState({ key: viewKey, page: 1 });
  const page = paging.key === viewKey ? Math.min(paging.page, pages) : 1;
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  function goPage(p: number) {
    setPaging({ key: viewKey, page: p });
  }
  // Danh sách đổi (điều kiện, bộ lọc, sắp xếp, số dòng, trang) thì về dòng đầu, không giữ vị trí cuộn cũ: từ 640px là khung
  // bảng; điện thoại (cả trang cuộn) đưa đầu danh sách lên dưới thanh kết quả ghim nếu đã cuộn qua. Lần vẽ đầu không cuộn trang.
  const firstView = useRef(true);
  useEffect(() => {
    document.getElementById("screener-table")?.scrollTo({ top: 0 });
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    if (!window.matchMedia(NARROW).matches) return;
    const top = sectionRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) sectionRef.current?.scrollIntoView({ block: "start" });
  }, [viewKey, page]);
  const asOf = data.as_of;
  const stale = asOf ? data.rows.filter((r) => r.as_of < asOf).length : 0;
  const smaLabel = `So SMA${data.sma_periods[0]}`;
  const few = asOf != null && chips.length > 0 && rows.length <= FEW_ROWS;
  // Chỉ đếm khi ít kết quả: mỗi điều kiện lọc lại ~320 dòng bằng đúng `matches`, không đổi logic lọc
  const relax = useMemo(() => {
    if (!few) return [];
    return activeChips(filters)
      .map((c) => {
        const next = c.clear(filters);
        return { id: c.id, label: c.label, gain: data.rows.filter((r) => matches(r, next)).length - rows.length, next };
      })
      .filter((h) => h.gain > 0)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 3);
  }, [few, filters, data.rows, rows.length]);
  const hints = relax.map((h) => ({ ...h, apply: () => setFilters(h.next) }));

  function pick(id: string) {
    if ((id === NEW_FILTER ? null : Number(id)) === selectedId) return;   // chọn lại đúng bộ lọc đang chọn: không đổi gì
    // Điều kiện chưa lưu (bộ lọc đang chọn đã sửa, hoặc bộ lọc mới đã có điều kiện) sẽ mất khi đổi: hỏi trước.
    // Hủy thì ô chọn tự giữ bộ lọc cũ vì giá trị lấy từ selectedId.
    const unsaved = selected ? dirty : chips.length > 0;
    if (unsaved) {
      const target = id === NEW_FILTER ? "bộ lọc mới" : `“${saved.find((x) => x.id === Number(id))?.name ?? ""}”`;
      const what = selected ? `Điều kiện đã sửa của “${selected.name}” chưa được lưu` : "Điều kiện đang đặt chưa được lưu thành bộ lọc";
      if (!window.confirm(`${what} và sẽ mất nếu chuyển sang ${target}. Vẫn chuyển?`)) return;
    }
    setPast([]);
    if (id === NEW_FILTER) {
      setSelectedId(null);
      setFiltersRaw(EMPTY_FILTERS);
      return;
    }
    const f = saved.find((x) => x.id === Number(id));
    if (f) {
      setSelectedId(f.id);
      setFiltersRaw(normalizeFilters(f.filters));
    }
  }
  // Khôi phục điều kiện đã lưu của bộ lọc đang chọn (hoàn tác được)
  const revert = () => selected && setFilters(normalizeFilters(selected.filters));

  async function remove() {
    if (!selected || !window.confirm(`Xóa bộ lọc “${selected.name}”?`)) return;
    try {
      await deleteFilter(selected.id);
      setSaved((xs) => xs.filter((x) => x.id !== selected.id));
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không xóa được bộ lọc.");
    }
  }

  function onSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: SORT_OPTIONS.find((o) => o.key === key)?.dir ?? -1 }));
  }

  const clearAll = () => setFilters(EMPTY_FILTERS);
  const TOOL_BTN = "inline-flex h-8 cursor-pointer whitespace-nowrap items-center gap-1 rounded-md px-2 text-xs text-muted hover:bg-raised hover:text-fg disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted";
  const panelHeader = (
    <div className="flex h-11 flex-none items-center gap-1 border-b border-line pr-2 pl-4">
      <span className="mr-auto text-[13px] font-semibold whitespace-nowrap">Điều kiện <span className="font-normal text-muted tabular-nums">· {chips.length} đang dùng</span></span>
      <button type="button" disabled={!past.length} onClick={undo} aria-label="Hoàn tác" title="Hoàn tác thay đổi điều kiện gần nhất (Ctrl+Z)" className={cx(TOOL_BTN, "w-8 justify-center px-0")}>
        {UNDO_ICON}
      </button>
      <button type="button" disabled={!chips.length} onClick={clearAll} className={TOOL_BTN}>Xóa hết</button>
      <button type="button" onClick={() => setPanelCollapsed(true)} aria-label="Thu gọn bảng điều kiện" title="Thu gọn để bảng kết quả rộng hơn"
        className={cx(TOOL_BTN, "w-8 justify-center px-0 max-wide:hidden")}>
        {PANEL_ICON}
      </button>
    </div>
  );
  const panel = <FilterPanel filters={filters} onChange={setFilters} heldCount={data.held.length} />;
  // Hai nút tách bạch: Cập nhật ghi đè bộ lọc đang chọn (chỉ bật khi đã sửa), Lưu mới luôn tạo bộ lọc khác
  const saveButtons = selected ? (
    <div className="flex gap-2">
      <Button onClick={() => setSaving("update")} disabled={!dirty} title={dirty ? `Ghi đè “${selected.name}”` : "Chưa sửa điều kiện nào"}
        className="inline-flex h-10! min-w-0 flex-1 items-center justify-center gap-2 text-[13px] disabled:cursor-not-allowed">
        {SAVE_ICON}<span className="truncate">Cập nhật</span>
      </Button>
      <Button variant="ghost" onClick={() => setSaving("new")} className="inline-flex h-10! flex-1 items-center justify-center gap-2 text-[13px]">+ Lưu mới</Button>
    </div>
  ) : (
    <Button onClick={() => setSaving("new")} className="inline-flex h-10! w-full items-center justify-center gap-2 text-[13px]">{SAVE_ICON}Lưu bộ lọc mới</Button>
  );
  const scanning = job.progress.running;
  const collapsed = useSyncExternalStore(subscribePanel, readPanelCollapsed, () => false);
  const paged = asOf != null && rows.length > PAGE_SIZES[0];
  const note = (
    <span className="inline-flex items-center gap-1.5 text-xs text-faint sm:ml-auto">
                {/* Hàng phân trang hẹp thì chỉ còn dấu ?; khi không phân trang câu này đứng một hàng riêng nên luôn hiện */}
                <span className={paged ? "max-[1359px]:sr-only" : undefined}>Chỉ mô tả trạng thái, không xếp hạng, không phải khuyến nghị.</span>
                {/* Tooltip mở lên trên: dòng này nằm ở đáy khung (khung cắt phần tràn) */}
                <span className="group/note relative inline-flex">
                  <button type="button" aria-label="Lưu ý về kết quả lọc" aria-describedby="screener-note"
                    className="grid size-4 cursor-help place-items-center rounded-full border border-line-strong text-2xs leading-none font-semibold text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
                    ?
                  </button>
                  <span id="screener-note" role="tooltip"
                    className="pointer-events-none absolute right-0 bottom-full z-30 mb-2 w-80 max-w-[80vw] rounded-lg border border-line-strong bg-raised px-3 py-2 text-left text-xs leading-relaxed text-fg-2 opacity-0 shadow-lg transition-opacity duration-150 group-hover/note:opacity-100 group-focus-within/note:opacity-100">
                    Kết quả chỉ mô tả trạng thái theo bộ lọc bạn đặt, không xếp hạng và không phải khuyến nghị. Bộ phát hiện range chưa vượt được
                    kiểm định placebo (điều tra H8). “Tới vô hiệu” âm là mức vô hiệu nằm dưới giá; “đã thủng” là giá đã ở dưới mức đó.
                  </span>
                </span>
              </span>
  );

  return (
    <>
      <SetStatus
        kind={scanning ? "loading" : asOf ? "ok" : "error"}
        text={scanning ? "Đang quét thị trường…" : asOf ? `Quét phiên ${fmtDate(asOf)} · ${data.rows.length} mã` : "Chưa có lượt quét"}
      />
      {/* Thanh công cụ một hàng: bộ lọc đã lưu bên trái; phiên quét và Quét lại bên phải */}
      <PageBar>
        <div className="flex min-w-0 items-center gap-1.5 max-sm:w-full">
          <label className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
            <span className="text-xs whitespace-nowrap text-muted max-sm:sr-only">Bộ lọc đã lưu</span>
            <select value={selectedId ?? NEW_FILTER} onChange={(e) => pick(e.target.value)}
              className={cx(SELECT, "h-9! min-w-0 flex-1 text-[13px] sm:w-[220px] sm:flex-none", dirty && "border-notice-warn")}>
              {saved.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              <option value={NEW_FILTER}>— Bộ lọc mới —</option>
            </select>
          </label>
          {selected && (
            <button type="button" aria-label={`Xóa bộ lọc ${selected.name}`} title="Xóa bộ lọc đã lưu" onClick={() => void remove()} className="grid size-9 flex-none cursor-pointer place-items-center rounded-lg text-faint hover:bg-raised hover:text-neg">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
            </button>
          )}
          {/* Bộ lọc đã lưu bị sửa: nhãn và nút khôi phục (cuối nhóm trái, hiện ẩn không đẩy phần tử nào) */}
          {dirty && (
            <span role="status" className="inline-flex h-7 flex-none items-center gap-1 rounded-full border border-notice-warn/40 bg-notice-warn/10 pr-0.5 pl-2.5 text-xs font-medium text-notice-warn">
              Đã sửa, chưa lưu
              <button type="button" onClick={revert} title={`Khôi phục điều kiện đã lưu của “${selected?.name}”`}
                className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 text-fg-2 hover:bg-notice-warn/15 hover:text-fg">
                {UNDO_ICON}Khôi phục
              </button>
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 sm:ml-auto max-sm:w-full max-sm:justify-between">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs whitespace-nowrap text-muted tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cx("size-1.5 rounded-full", scanning ? "bg-event motion-safe:animate-blink" : asOf ? "bg-pos" : "bg-neg")} />
              {scanning ? "Đang quét thị trường…" : asOf ? <>Phiên <span className="font-mono text-fg-2">{fmtDate(asOf)}</span> · {data.rows.length} mã</> : "Chưa có lượt quét"}
            </span>
            {/* Cảnh báo dữ liệu cũ đặt cạnh phiên quét */}
            {stale > 0 && (
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-event-soft px-2 text-event" title={`${stale} mã có giá cũ hơn phiên ${fmtDate(asOf)}. Bấm “Quét lại” để cập nhật.`}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
                <span className="font-mono">{stale}</span> mã dữ liệu cũ
              </span>
            )}
          </span>
          {/* Góp ý gắn vào toolbar thay cho nút nổi (SupportEntry ẩn nút nổi): nút nổi đè cột GTGD, phân trang, nút theo dõi */}
          <span className="flex flex-none items-center gap-2">
            <SupportEntry className="h-9 w-9 justify-center px-0 [&>span]:hidden" />
            <RescanButton busy={scanning} onStart={() => void job.start()} className="h-9! px-3! text-[13px]" />
          </span>
        </div>
      </PageBar>

      {scanning && <ScanProgressCard progress={job.progress} onStop={() => void job.stop()} />}
      {justFinished && job.progress.error && <p role="alert" className="m-0 text-[13px] text-neg">Lượt quét lỗi: {job.progress.error}. Bấm “Quét lại” để thử lần nữa.</p>}
      {justFinished && job.progress.stopped && <p role="status" className="m-0 text-[13px] text-muted">Đã dừng lượt quét; bảng vẫn là kết quả của lượt trước.</p>}
      {(job.error || error) && <p role="alert" className="m-0 text-[13px] text-neg">{job.error ?? error}</p>}

      {/* Từ 1081px vùng làm việc cao vừa màn hình: trang không cuộn, chỉ thân bảng điều kiện và thân bảng kết quả cuộn riêng
          (một tầng cuộn mỗi bên). Hẹp hơn: cuộn cả trang, bảng có khung cao theo màn hình. */}
      <main className="flex flex-col gap-4 wide:h-[max(420px,calc(100dvh-16.5rem))] wide:flex-row wide:gap-4">
        <form
          aria-label="Điều kiện lọc"
          onSubmit={(e) => e.preventDefault()}
          className={cx("flex flex-col overflow-hidden rounded-xl border border-line bg-surface max-wide:hidden wide:w-[284px] wide:flex-none min-[1440px]:w-[300px]", collapsed && "wide:hidden")}
        >
          {panelHeader}
          <div data-filter-scroll className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-thin">{panel}</div>
          <div className="flex-none border-t border-line p-3">{saveButtons}</div>
        </form>

        {/* Bảng điều kiện thu gọn: dải hẹp, cả dải là nút mở lại; số trên dải là số điều kiện đang dùng */}
        {collapsed && (
          <button type="button" onClick={() => setPanelCollapsed(false)} aria-label={`Mở bảng điều kiện (${chips.length} đang dùng)`} title="Mở bảng điều kiện"
            className="hidden w-11 flex-none cursor-pointer flex-col items-center gap-3 rounded-xl border border-line bg-surface py-3 text-fg-2 hover:border-line-strong hover:bg-raised hover:text-fg wide:flex">
            {PANEL_ICON}
            <span className={cx("inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 font-mono text-2xs font-semibold tabular-nums", chips.length ? "bg-pos-soft text-pos-hover" : "bg-raised text-muted")}>{chips.length}</span>
            <span className="text-xs font-semibold [writing-mode:vertical-rl]">Điều kiện</span>
          </button>
        )}
        <section ref={sectionRef} aria-labelledby="results-title" className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent">
          {/* Thanh kết quả một hàng: số mã khớp và điều kiện đang dùng (bỏ từng cái); "Xóa hết" ở bảng điều kiện.
              Điện thoại: thêm nút Điều kiện, ô sắp xếp; thanh ghim ở đỉnh vì cả trang cuộn. */}
          <div className="z-10 flex min-h-12 flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-2 max-sm:sticky max-sm:gap-x-2 max-sm:top-0 max-sm:-mx-1 max-sm:bg-bg/95 max-sm:px-1 max-sm:backdrop-blur-md sm:px-4">
            <h2 id="results-title" className="m-0 text-[13px] font-semibold whitespace-nowrap tabular-nums">
              <span className="font-mono text-[15px]">{rows.length}</span> mã<span className="max-sm:sr-only"> khớp</span>
              <span className={cx("font-normal text-muted", !chips.length && "hidden")}> / {data.rows.length}</span>
            </h2>
            <span aria-hidden="true" className="h-4 w-px bg-line max-sm:hidden" />
            {chips.length > 0 ? (
              <ul aria-label="Điều kiện đang dùng" className="m-0 flex min-w-0 flex-1 list-none flex-wrap gap-1.5 p-0 max-sm:order-last max-sm:basis-full">
                {(allChips || chips.length <= CHIP_LIMIT + 1 ? chips : chips.slice(0, CHIP_LIMIT)).map((c) => (
                  <ActiveChip key={c.id} label={c.label} onClear={() => setFilters(c.clear(filters))} />
                ))}
                {chips.length > CHIP_LIMIT + 1 && (
                  <li>
                    <button type="button" aria-expanded={allChips} onClick={() => setAllChips((v) => !v)}
                      className="inline-flex h-7 cursor-pointer items-center rounded-full border border-line-strong px-2.5 text-xs font-medium text-fg-2 tabular-nums hover:bg-raised hover:text-fg">
                      {allChips ? "Thu gọn" : `+${chips.length - CHIP_LIMIT} điều kiện`}
                    </button>
                  </li>
                )}
              </ul>
            ) : (
              <span className="flex-1 text-xs text-muted max-sm:hidden">Chưa lọc: đang hiện mọi mã đã quét</span>
            )}
            <Button variant="ghost" onClick={() => setSheet(true)} className="inline-flex h-9! items-center gap-2 px-3! text-[13px] tabular-nums wide:hidden max-sm:gap-1.5 max-sm:px-2.5!">
              {FILTER_ICON}<span className="max-[379px]:sr-only">Điều kiện</span>
              <span className={cx("inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 font-mono text-2xs", chips.length ? "bg-pos text-on-pos" : "bg-raised text-muted")}>{chips.length}</span>
            </Button>
            <select
              aria-label="Sắp xếp"
              value={`${sort.key}:${sort.dir}`}
              onChange={(e) => {
                const [key, dir] = e.target.value.split(":");
                setSort({ key: key as SortKey, dir: Number(dir) as 1 | -1 });
              }}
              className={cx(SELECT, "ml-auto h-9! max-w-[128px] px-2! text-[13px] sm:hidden")}
            >
              {SORT_OPTIONS.map((o) => <option key={o.key} value={`${o.key}:${o.dir}`}>{o.label}</option>)}
              {!SORT_OPTIONS.some((o) => o.key === sort.key && o.dir === sort.dir) && <option value={`${sort.key}:${sort.dir}`}>Đang sắp xếp theo cột</option>}
            </select>
          </div>

          {!asOf ? (
            <div className="flex min-h-[320px] flex-1 flex-col items-start justify-center gap-3 px-5 py-8 text-fg-2 max-sm:px-0">
              <p className="m-0 font-semibold text-fg">Chưa có lượt quét nào</p>
              <p className="m-0 text-[13px]">Bấm “Quét lại” để phân tích mọi mã trong dữ liệu, hoặc chạy <code className="font-mono">python scripts/scan_market.py</code>.</p>
              <RescanButton busy={scanning} onStart={() => void job.start()} />
            </div>
          ) : rows.length === 0 ? (
            <div className="flex min-h-[320px] flex-1 flex-col items-start justify-center gap-3 px-5 py-8 text-fg-2 max-sm:px-0">
              <p className="m-0 font-semibold text-fg">Không có mã nào khớp mọi điều kiện</p>
              <p className="m-0 text-[13px]">{hints.length ? "Bỏ một điều kiện dưới đây để thấy thêm mã:" : "Thử nới hoặc bỏ bớt điều kiện."}</p>
              <RelaxHints hints={hints} />
              <Button variant="ghost" onClick={clearAll} className="h-9! text-[13px]">Xóa hết điều kiện</Button>
            </div>
          ) : (
            <>
              <WatchNotice notice={watched.notice} onClose={watched.clearNotice} className="flex-none px-4 pt-2 max-sm:px-0" />
              {few && (
                <div role="status" className="flex flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-sunken/50 px-4 py-2 text-[13px] text-fg-2 max-sm:mb-2 max-sm:rounded-xl max-sm:border max-sm:px-3.5">
                  <span>
                    Chỉ <span className="font-mono font-semibold text-fg tabular-nums">{rows.length}</span> mã khớp.
                    {hints.length ? " Bỏ một điều kiện để thấy thêm:" : " Thử nới điều kiện để thấy thêm mã."}
                  </span>
                  <RelaxHints hints={hints} />
                </div>
              )}
              <ResultsTable rows={pageRows} asOf={asOf} sort={sort} onSort={onSort} smaLabel={smaLabel} star={star}
                className="sm:max-h-[max(320px,calc(100dvh-25rem))] lg:max-h-[max(320px,calc(100dvh-22.5rem))] wide:max-h-none wide:min-h-0 wide:flex-1 wide:basis-0" />
              <ResultCards rows={pageRows} asOf={asOf} star={star} />
            </>
          )}

          {/* Chân khung: phân trang kèm lưu ý một dòng (chi tiết trong dấu ?); hàng ghi chú dữ liệu chỉ khi có */}
          <div className="flex flex-none flex-col border-t border-line max-sm:border-0">
            {paged && (
              <Pagination page={page} pageSize={pageSize} total={rows.length} onPage={goPage} onPageSize={setPageSize} className="px-4 max-sm:px-0" extra={note} />
            )}
            {(!paged || data.failed.length > 0 || data.notices.length > 0) && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/60 px-4 py-1.5 text-xs text-muted first:border-t-0 max-sm:border-0 max-sm:px-0">
              {data.failed.length > 0 && (
                <span className="max-w-full truncate" title={data.failed.map((f) => `${f.symbol} (${f.reason})`).join("; ")}>
                  Không quét được <span className="tabular-nums">{data.failed.length}</span> mã: {data.failed.map((f) => f.symbol).join(", ")}
                </span>
              )}
              {data.notices.map((n) => <span key={n}>{n}</span>)}
              {!paged && note}
            </div>}
          </div>
        </section>
      </main>

      {sheet && (
        <FilterSheet count={rows.length} active={chips.length} onClear={clearAll} onClose={() => setSheet(false)} footer={saveButtons}>
          {panel}
        </FilterSheet>
      )}
      {saving && (
        <SaveFilterDialog
          mode={saving}
          filters={filters}
          summary={chips.map((c) => c.label)}
          current={selected}
          saved={saved}
          onClose={() => setSaving(null)}
          onSaved={(f) => {
            setSaved((xs) => [...xs.filter((x) => x.id !== f.id), f].sort((a, b) => a.name.localeCompare(b.name, "vi")));
            setSelectedId(f.id);
          }}
        />
      )}
    </>
  );
}
