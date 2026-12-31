"use client";

// Tab Bảng giá của Đầu tư giả lập (#85, docs/paper-trading.md#bảng-giá): dải chỉ số, bảng và ngăn chi tiết mã trên một màn
// hình. Số từ /api/paper/board (wyckoff/paper/board.py), lọc nhóm ở server, lọc nhanh và tìm ở trình duyệt.
// Ba kiểu xem: Tiêu điểm và 3 bước giá (board/BoardTable), Bản đồ nhiệt (board/BoardHeatmap). Bấm một mã thì chọn mã đó cho
// ngăn chi tiết (board/BoardInspector; dưới 1081px là bảng trượt từ đáy); bấm đúp, Enter, nút Mua / Bán hoặc bấm ô giá thì
// sang Đặt lệnh. Trong phiên có mã đã có giá trực tiếp, có mã còn giá phiên trước: dòng đó ghi ngày phiên, bộ lọc bỏ qua.
import { PanelRight, Plus, Star } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { addWatch, ApiError, getPaperBoard, getPaperSparks, getWatchedSymbols, removeWatch } from "@/lib/api";
import { fmtDate, fmtDec1, fmtInt } from "@/lib/format";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperBoard, PaperBoardGroup } from "@/lib/types";
import { BoardHeatmap } from "./board/BoardHeatmap";
import { BoardInspector } from "./board/BoardInspector";
import { FILTERS, passes, pickRows, type BoardFilter, type BoardMode, type Send, type Sort, type SortKey } from "./board/boardModel";
import { BoardTable } from "./board/BoardTable";
import { BoardLists } from "./BoardLists";
import { IndexCards } from "./IndexCards";
import { LoadError } from "./LoadError";
import { usePaperAccount } from "./PaperAccount";
import { PaperGuideButton } from "./PaperGuide";
import { usePaperTabActivated, usePaperTabActive, useSendToOrder } from "./PaperTabShell";
import { SearchInput, Segmented } from "./ui/Filters";

/** `watch` là nhóm ở trình duyệt: lấy cả bảng (`all`) rồi giữ các mã trong Danh sách theo dõi (#43) của tài khoản. */
type BoardTab = PaperBoardGroup | "watch";

const GROUPS: { id: BoardTab; label: string }[] = [
  { id: "vn30", label: "VN30" },
  { id: "vn100", label: "VN100" },
  { id: "hose", label: "HOSE" },
  { id: "upcom", label: "UPCOM" },
  { id: "watch", label: "Theo dõi" },
];
const MODES: { id: BoardMode; label: string }[] = [
  { id: "focus", label: "Tiêu điểm" },
  { id: "full", label: "3 bước giá" },
  { id: "map", label: "Bản đồ nhiệt" },
];

// Tải lại trong phiên: có dòng trực tiếp thì 10 giây một lần (mã mới có lệnh khớp, bước giá thay đổi); chưa có dòng nào
// (luồng DNSE vừa mở, mã chưa về) thì 30 giây để dòng trực tiếp tự hiện, không cần đổi tab
const LIVE_REFRESH_MS = 10_000;
const SESSION_REFRESH_MS = 30_000;

/** Giờ của server (`as_of`, giờ Việt Nam) nằm trong 09:00–15:05 thứ 2 – thứ 6, cùng khung với luồng realtime. */
export function inBoardSession(asOf: string | null | undefined): boolean {
  const m = asOf?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return false;
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  const minute = +m[4] * 60 + +m[5];
  return day >= 1 && day <= 5 && minute >= 9 * 60 && minute < 15 * 60 + 5;
}

/** Giải thích vì sao UPCOM không đủ mọi mã niêm yết (ngưỡng do server trả, scripts/sync_liquid.py); ở HOSE thì nói rõ cổ
 *  phiếu HNX cũ nằm đâu và vì sao có mã không thấy. */
function liquidityNote(d: PaperBoard, group: BoardTab): ReactNode {
  const l = d.liquidity;
  if (!l) return null;
  if (group === "hose") {
    return <>Từ 28/12/2026 cổ phiếu sàn HNX chuyển sang giao dịch trên HOSE nên nằm trong nhóm này. Trong số đó bảng chỉ có các mã đủ
      thanh khoản: trung vị giá trị khớp {fmtInt(l.sessions)} phiên từ {fmtDec1(l.min_value_bn)} tỷ đồng mỗi phiên.</>;
  }
  return <>Bảng chỉ có các mã đủ thanh khoản: trung vị giá trị khớp {fmtInt(l.sessions)} phiên gần nhất từ {fmtDec1(l.min_value_bn)} tỷ
    đồng mỗi phiên. Mã thưa giao dịch (nhất là UPCOM) không có trong bảng nên không đặt lệnh giả lập được; danh sách xét lại định kỳ.</>;
}

function emptyText(group: BoardTab, query: string, listId?: string | null): string {
  if (query) return "Không có mã nào khớp với từ khóa hoặc bộ lọc.";
  if (group === "list") return listId === "held" ? "Tài khoản chưa nắm giữ cổ phiếu nào." : "Danh mục chưa có mã nào.";
  if (group === "watch") return "Chưa theo dõi mã nào. Bấm ngôi sao cạnh mã ở bất kỳ nhóm nào để thêm vào đây.";
  if (group === "held") return "Tài khoản chưa nắm giữ cổ phiếu nào.";
  if (group === "upcom") return "Chưa có mã nào đủ thanh khoản của sàn này.";
  return "Chưa có dữ liệu giá.";
}

// Kiểu xem nhớ trong localStorage; trình duyệt chặn lưu trữ thì nhớ tới khi tải lại trang
const MODE_KEY = "paper-board-mode";
let modeMemory: BoardMode | null = null;
const modeListeners = new Set<() => void>();
const subscribeMode = (f: () => void) => { modeListeners.add(f); return () => { modeListeners.delete(f); }; };
function readMode(): BoardMode {
  if (modeMemory) return modeMemory;
  try { return MODES.find((m) => m.id === localStorage.getItem(MODE_KEY))?.id ?? "focus"; } catch { return "focus"; }
}
function saveMode(m: BoardMode) {
  modeMemory = m;
  try { localStorage.setItem(MODE_KEY, m); } catch { /* chỉ nhớ tới khi tải lại */ }
  modeListeners.forEach((f) => f());
}

/** Dưới mốc `wide` (1081px): ngăn chi tiết là bảng trượt từ đáy. */
const PHONE = "(width < 1081px)";
function subscribePhone(f: () => void) {
  const q = window.matchMedia(PHONE);
  q.addEventListener("change", f);
  return () => q.removeEventListener("change", f);
}
const phoneSnapshot = () => window.matchMedia(PHONE).matches;

const SPARK_MAX = 100;      // giới hạn số mã một lần của /api/paper/sparks

/** Nét giá 30 phiên theo mã: mỗi mã hỏi một lần, từng lượt 100 mã; lỗi thì chỉ thiếu nét, giá vẫn đủ. */
function useSparks(symbols: string[], on: boolean): Record<string, number[]> {
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  const missing = on ? symbols.filter((s) => !sparks[s]).slice(0, SPARK_MAX).join(",") : "";
  useEffect(() => {
    if (!missing) return;
    const ctl = new AbortController();
    const asked = missing.split(",");
    getPaperSparks(asked, ctl.signal)
      .then((x) => setSparks((cur) => ({ ...cur, ...Object.fromEntries(asked.map((k) => [k, x.sparks[k] ?? []])) })))   // không có nến: mảng rỗng, không hỏi lại
      .catch(() => undefined);
    return () => ctl.abort();
  }, [missing]);
  return sparks;
}

const Kbd = ({ children }: { children: ReactNode }) => <kbd className="rounded border border-line-strong bg-sunken px-1 font-mono text-xs text-fg-2">{children}</kbd>;

export function PaperBoardView({ initial, latest = null }: { initial: PaperBoard; latest?: PaperBoard | null }) {
  const account = usePaperAccount();
  const active = usePaperTabActive("board");
  const phone = useSyncExternalStore(subscribePhone, phoneSnapshot, () => false);
  const mode = useSyncExternalStore(subscribeMode, readMode, () => "focus" as BoardMode);
  const sendRaw = useSendToOrder();
  const [group, setGroup] = useState<BoardTab>(initial.group);
  const fetchGroup: PaperBoardGroup = group === "watch" ? "all" : group;
  const [activeList, setActiveList] = useState<{ id: string; name: string } | null>(null);
  const [addFor, setAddFor] = useState<{ id: string; n: number } | null>(null);
  const listKey = group === "list" ? (activeList?.id ?? null) : null;
  const [view, setView] = useState<{ d: PaperBoard; account: string | null; group: PaperBoardGroup; list: string | null }>(
    { d: initial, account, group: initial.group, list: null });
  const [watched, setWatched] = useState<ReadonlySet<string>>(new Set());
  const [watchError, setWatchError] = useState<string | null>(null);
  const [watchLoad, setWatchLoad] = useState<"loading" | "ok" | "error">("loading");
  const [watchTick, setWatchTick] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    getWatchedSymbols(ctl.signal)
      .then((r) => { setWatched(new Set(r.symbols)); setWatchLoad("ok"); })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        // Chơi thử không có danh sách theo dõi: coi như trống, ngôi sao báo lý do khi bấm
        setWatchLoad(err instanceof ApiError && err.code === "trial_limited" ? "ok" : "error");
      });
    return () => ctl.abort();
  }, [watchTick]);
  useEffect(() => {
    if (!watchError) return;
    const t = setTimeout(() => setWatchError(null), 5000);
    return () => clearTimeout(t);
  }, [watchError]);
  const toggleWatch = (symbol: string) => {
    const on = !watched.has(symbol);
    const flip = (v: boolean) => setWatched((s) => { const n = new Set(s); if (v) n.add(symbol); else n.delete(symbol); return n; });
    flip(on);
    setWatchError(null);
    (on ? addWatch(symbol) : removeWatch(symbol)).catch((err: unknown) => {
      flip(!on);
      setWatchError(err instanceof Error ? err.message : "Không cập nhật được danh sách theo dõi.");
    });
  };
  // Hàm ổn định cho dòng `memo`: dòng chỉ vẽ lại khi số liệu của nó đổi, không phải mỗi lần trang render
  const latestFns = useRef({ send: sendRaw, toggleWatch });
  useEffect(() => { latestFns.current = { send: sendRaw, toggleWatch }; });
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);                                  // bảng trượt chi tiết trên điện thoại
  const send = useCallback<Send>((symbol, side, price) => { setPicked(symbol); setSheet(false); latestFns.current.send(symbol, side, price); }, []);
  const onWatch = useCallback((symbol: string) => latestFns.current.toggleWatch(symbol), []);
  const onSelect = useCallback((symbol: string) => { setPicked(symbol); setSheet(true); }, []);
  const [filter, setFilter] = useState<BoardFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "symbol", desc: false });
  // Ngăn chi tiết nhớ riêng theo kiểu xem: bảng 3 bước giá cần hết bề ngang nên mặc định ẩn
  const [side, setSide] = useState<Record<BoardMode, boolean>>({ focus: true, map: true, full: false });
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  usePaperTabActivated("board", () => setTick((t) => t + 1));
  const [prevLatest, setPrevLatest] = useState(latest);
  if (latest !== prevLatest) {
    setPrevLatest(latest);
    if (latest && latest.group === fetchGroup && view.account === account) setView({ d: latest, account, group: fetchGroup, list: null });
  }
  const loading = view.account !== account || view.group !== fetchGroup || view.list !== listKey;
  useEffect(() => {
    if (tick === 0 && view.account === account && view.group === fetchGroup && view.list === listKey) return;
    if (fetchGroup === "list" && !listKey) return;
    const ctl = new AbortController();
    getPaperBoard(fetchGroup, account, ctl.signal, listKey)
      .then((d) => { setView({ d, account, group: fetchGroup, list: listKey }); setError(null); })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Không tải được bảng giá.");
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account, fetchGroup, listKey]);
  useEffect(() => { if (view.account === account && view.group !== "list") rememberPaperTab("board", account, view.d); }, [view, account]);

  const d = view.d;
  const live = d.rows.some((r) => r.live);
  const session = inBoardSession(d.as_of);
  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => { if (document.visibilityState === "visible") setTick((t) => t + 1); },
      live ? LIVE_REFRESH_MS : SESSION_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [session, live]);
  const scroller = useRef<HTMLDivElement>(null);
  const pickGroup = (g: BoardTab) => { setGroup(g); setFilter("all"); setError(null); scroller.current?.scrollTo({ top: 0 }); };
  const base = useMemo(() => (group === "watch" ? d.rows.filter((r) => watched.has(r.symbol)) : d.rows), [d.rows, group, watched]);
  const rows = useMemo(() => pickRows(base, filter, query, sort), [base, filter, query, sort]);
  const old = base.filter((r) => r.stale).length;
  const symbols = useMemo(() => rows.map((r) => r.symbol), [rows]);
  const sparks = useSparks(symbols, active && mode === "focus");
  // Mã của ngăn chi tiết: mã vừa chọn nếu còn trong bảng, không thì dòng đầu
  const current = d.rows.find((r) => r.symbol === picked) ?? rows[0] ?? null;
  const selected = phone && !sheet ? picked : (current?.symbol ?? null);
  const showSide = side[mode] && !phone;
  const watchWait = group === "watch" && watchLoad !== "ok" && watched.size === 0;     // chưa biết danh sách: không báo là trống
  const failed = loading && error != null;                                    // nhóm mới không tải được: không để số của nhóm cũ

  const toggleSort = useCallback((key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "symbol" })), []);

  // Đo phần phía trên (hàng chơi thử, dải chỉ số) để bảng và ngăn chi tiết vừa phần màn hình còn lại
  const deskRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = deskRef.current;
    if (!el || !active || phone) return;
    const measure = () => el.style.setProperty("--board-top", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active, phone]);

  // Phím tắt: ↑ ↓ chọn mã, Enter đặt lệnh, M / B mua bán, / vào ô tìm (chặn trước hộp Tìm mã nhanh chung). Không chạy khi đang
  // gõ chữ, đang mở hộp thoại, menu hay ở tab khác
  const keys = useRef({ symbols, selected });
  useEffect(() => { keys.current = { symbols, selected }; });
  useEffect(() => {
    if (!active || phone) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented
        || el?.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox]") || document.querySelector("dialog[open]")) return;
      const { symbols: list, selected: cur } = keys.current;
      const k = e.key.toLowerCase();
      const inDesk = el === document.body || deskRef.current?.contains(el);
      if (k === "/") {
        const box = deskRef.current?.querySelector<HTMLInputElement>("[data-board-search] input");
        if (!box) return;
        e.stopPropagation();
        box.focus();
      } else if ((k === "arrowdown" || k === "arrowup") && inDesk && list.length > 0) {
        const i = cur ? list.indexOf(cur) : -1;
        const next = list[Math.min(list.length - 1, Math.max(0, i + (k === "arrowdown" ? 1 : -1)))];
        setPicked(next);
        const row = scroller.current?.querySelector(`tr[data-row="${next}"]`);
        row?.scrollIntoView({ block: "nearest" });
        if (el?.dataset.rowSymbol) row?.querySelector<HTMLElement>("[data-row-symbol]")?.focus({ preventScroll: true });
      } else if (k === "enter" && cur && !e.repeat && (el === document.body || el?.dataset.rowSymbol === cur)) {
        send(cur);
      } else if ((k === "m" || k === "b") && cur && inDesk && !e.repeat) {
        send(cur, k === "m" ? "buy" : "sell");
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, phone, send]);

  // Bảng trượt trên điện thoại: Esc đóng, con trỏ vào bảng lúc mở và về dòng đã bấm lúc đóng, khóa cuộn trang phía sau
  const sheetOpen = phone && sheet && active && current != null;
  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sheetOpen) return;
    const back = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(false);
      if (e.key !== "Tab" || !sheetRef.current) return;
      const items = sheetRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]");      // Tab chạy vòng trong bảng trượt
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (!sheetRef.current.contains(at) || (e.shiftKey ? at === first || at === sheetRef.current : at === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      back?.focus();
    };
  }, [sheetOpen]);

  const clear = () => { setFilter("all"); setQuery(""); };
  const pane = "min-h-0 min-w-0 overflow-hidden rounded-lg border border-line bg-surface";
  return (
    <main className="flex flex-col gap-2.5" aria-busy={loading || undefined}>
      <h1 id="paper-board-h" className="sr-only">Bảng giá</h1>
      <IndexCards group={fetchGroup} onPick={pickGroup} />
      <div ref={deskRef} className={cx("grid gap-2.5 wide:h-[max(500px,calc(100dvh-var(--board-top,250px)-12px))]", showSide && "wide:grid-cols-[minmax(0,1fr)_336px]")}>
        <section aria-labelledby="paper-board-h" className={cx(pane, "@container flex flex-col")}>
          {/* z-30: danh sách Danh mục và ô giải thích nằm trên tiêu đề cố định của bảng */}
          <div className="relative z-40 flex flex-none flex-wrap items-center gap-2 px-3 pt-2.5 pb-2">
            <div role="group" aria-label="Lọc theo nhóm" className="flex max-w-full items-center gap-0.5 overflow-x-auto [scrollbar-width:none]">
              {GROUPS.map((g) => (
                <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => pickGroup(g.id)}
                  className={cx("inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos max-sm:h-10",
                    group === g.id ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>
                  {g.id === "watch" && <Star aria-hidden="true" className={cx("size-3.5", group === g.id && "fill-current text-ref")} />}
                  {g.label}
                </button>
              ))}
            </div>
            <BoardLists account={account} activeId={listKey} openFor={addFor}
              onSelect={(l) => { setActiveList(l); pickGroup("list"); }}
              onChanged={(id, l) => {
                if (!l) { setActiveList(null); pickGroup("all"); return; }
                setActiveList({ id, name: l.name });
                setTick((t) => t + 1);
              }} />
            <HelpTip term="Bảng giá" icon>
                {d.session_day
                  ? <>{live ? "Trực tiếp phiên" : "Giá cuối phiên"} {fmtDate(d.session_day)}. Bấm một mã để xem chi tiết, bấm đúp để đặt lệnh, bấm ô giá mua / bán để đặt lệnh với giá đó, bấm ngôi sao để thêm vào Theo dõi. </>
                  : <>Chưa có dữ liệu giá. </>}
                Dải chỉ số phía trên trong phiên lấy số từ luồng trực tiếp của DNSE (điểm, tổng khối lượng, giá trị, số mã tăng,
                đứng, giảm); khi chưa có luồng thì là nến theo phút của DNSE (có thể trễ, đầu phiên hiện phiên trước), tăng, đứng,
                giảm đếm trên giá cuối phiên các mã của bảng và giá trị là ước tính (≈); bấm tên chỉ số để lọc bảng. Giá nghìn đồng, đã điều chỉnh; KL, NN, Room tính bằng cổ phiếu (Room rút gọn theo triệu cổ phiếu, &ldquo;tr&rdquo;).
                TC là giá đóng cửa phiên trước, Trần và Sàn theo biên độ của sàn. 3 bước giá mua bán và giao dịch nước ngoài
                có cho rổ VN30 và các mã đang được giữ trong tài khoản giả lập, là ảnh chụp lúc đóng cửa phiên; ô &ldquo;-&rdquo; là
                chưa có số liệu. So TB20 là Tổng KL so với trung bình 20 phiên trước. Trong phiên, mã ghi ngày cạnh tên là mã chưa có giá hôm nay: số của phiên đó, không tính vào các bộ lọc nhanh. Chỉ để tham khảo khi đặt lệnh giả lập, không phải khuyến nghị.
              </HelpTip>
            {d.liquidity && (group === "hose" || d.liquidity.groups.includes(fetchGroup)) && (
              <HelpTip term={group === "hose" ? "Cổ phiếu từ HNX" : "Mã đủ thanh khoản"} icon float>{liquidityNote(d, group)}</HelpTip>
            )}
            <div className="ml-auto flex items-center gap-2 max-sm:w-full [&>button]:shrink-0">
              <div data-board-search="" className="min-w-0 max-sm:flex-1">
                <SearchInput label="Tìm mã hoặc tên công ty" placeholder={phone ? "Tìm mã, tên công ty" : "Tìm mã, công ty (phím /)"} value={query} onChange={setQuery} className="sm:w-56 sm:pointer-coarse:w-64" />
              </div>
              {/* Hướng dẫn Đầu tư giả lập chỉ ở Bảng giá (05/12/2026); lần đầu vào tự mở (PaperGuide) */}
              <PaperGuideButton />
              {/* Nút góp ý nổi che nút Bán của ngăn chi tiết: gắn vào hàng này. Chỉ khi tab đang mở, vì có nút này thì nút nổi ẩn */}
              {active && <SupportEntry className="size-9 justify-center rounded-md px-0 max-sm:size-10 [&>span]:hidden" />}
            </div>
          </div>
          <div className="flex flex-none items-center gap-2 px-3 pb-2 @max-[960px]:flex-wrap max-sm:flex-col max-sm:items-stretch">
            <div role="group" aria-label="Lọc nhanh" className="relative flex min-w-0 flex-1 gap-1 @max-[960px]:flex-none overflow-x-auto sm:flex-wrap [scrollbar-width:none] max-sm:order-2 max-sm:flex-none">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} title={f.title} onClick={() => setFilter(f.id)}
                  className={cx("inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-1.5 text-xs whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos max-sm:h-10 max-sm:px-3",
                    filter === f.id ? "border-attn bg-attn-soft font-medium text-fg" : "border-line text-fg-2 hover:border-line-strong hover:text-fg")}>
                  {f.label}
                  <span className="font-mono text-muted tabular-nums">{fmtInt(base.filter((r) => passes(f, r)).length)}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Segmented label="Kiểu xem" size={phone ? "md" : "sm"} value={mode} options={MODES} onChange={saveMode} />
              <button type="button" aria-pressed={showSide} onClick={() => setSide((s) => ({ ...s, [mode]: !s[mode] }))}
                aria-label="Ngăn chi tiết mã" title={showSide ? "Ẩn ngăn chi tiết" : "Hiện ngăn chi tiết"}
                className={cx("hidden size-8 cursor-pointer place-items-center rounded-md hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos wide:grid", showSide ? "text-fg" : "text-muted")}>
                <PanelRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
          {failed ? (
            <div className="min-h-[320px] flex-1 border-t border-line p-3"><LoadError message={error} onRetry={() => { setError(null); setTick((t) => t + 1); }} /></div>
          ) : watchWait && watchLoad === "error" ? (
            <div className="min-h-[320px] flex-1 border-t border-line p-3"><LoadError message="Chưa tải được danh sách theo dõi." onRetry={() => { setWatchLoad("loading"); setWatchTick((t) => t + 1); }} /></div>
          ) : (
            <div className="relative flex min-h-0 flex-1 flex-col border-t border-line">
              {/* Lỗi nổi phía trên bảng (không chiếm chỗ trong luồng nên không đẩy bảng) */}
              {(watchError ?? error) && (
                <div className="absolute inset-x-2 top-1 z-40 rounded-lg bg-surface">
                  <LoadError message={watchError ?? `${error} Đang hiện số của lần tải trước.`} onRetry={watchError ? undefined : () => setTick((t) => t + 1)} />
                </div>
              )}
              <div ref={scroller} className={cx("relative min-h-[320px] flex-1 overflow-auto [scrollbar-width:thin] transition-opacity max-wide:max-h-[72dvh]", loading && "pointer-events-none opacity-50")}>
                {rows.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 px-3 py-14 text-center">
                    <p className="m-0 text-sm text-muted">{loading || watchWait ? "Đang tải…" : emptyText(group, base.length > 0 ? "x" : "", activeList?.id)}</p>
                    {base.length > 0 && <button type="button" onClick={clear} className="inline-flex h-9 cursor-pointer items-center rounded-md border border-line-strong px-3 text-[13px] text-fg hover:border-muted">Bỏ bộ lọc</button>}
                    {group === "list" && activeList && activeList.id !== "held" && base.length === 0 && !loading && (
                      <button type="button" onClick={() => setAddFor((a) => ({ id: activeList.id, n: (a?.n ?? 0) + 1 }))}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-pos bg-pos-soft px-3 text-[13px] font-semibold text-pos-hover">
                        <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
                        Thêm cổ phiếu
                      </button>
                    )}
                  </div>
                ) : mode === "map" ? (
                  <BoardHeatmap rows={rows} selected={selected} onSelect={onSelect} onSend={send} />
                ) : (
                  <BoardTable rows={rows} full={mode === "full"} sort={sort} onSort={toggleSort} selected={selected} watched={watched} sparks={sparks}
                    bodyKey={`${view.account ?? ""}:${view.group}:${view.list ?? ""}:${mode}`} onSelect={onSelect} onSend={send} onWatch={onWatch} />
                )}
              </div>
            </div>
          )}
          <div className="flex h-8 flex-none items-center justify-between gap-4 border-t border-line px-3 text-xs whitespace-nowrap text-muted">
            <span className="flex min-w-0 items-center gap-1.5 truncate" role="status">
              <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", live ? "bg-pos motion-safe:animate-pulse" : "bg-faint")} />
              {live ? <><span className="tabular-nums">{fmtInt(base.length - old)} mã trực tiếp</span>{old > 0 && <span className="truncate text-sev-warn tabular-nums">· {fmtInt(old)} mã còn giá phiên trước</span>}</>
                : <span className="tabular-nums">{d.session_day ? `Cuối phiên ${fmtDate(d.session_day)}` : "Chưa có giá"} · {fmtInt(rows.length)} mã</span>}
            </span>
            <span className="hidden items-center gap-3 @min-[760px]:flex pointer-coarse:hidden" aria-label="Phím tắt">
              <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> chọn mã</span><span><Kbd>Enter</Kbd> đặt lệnh</span><span><Kbd>M</Kbd> mua</span><span><Kbd>B</Kbd> bán</span>
            </span>
          </div>
        </section>
        {showSide && (
          <aside aria-label="Chi tiết mã" className={cx(pane, "max-wide:hidden")}>
            {current && !failed ? <BoardInspector r={current} watched={watched.has(current.symbol)} onWatch={onWatch} onSend={send} />
              : <p className="m-0 px-4 py-14 text-center text-sm text-muted">Chọn một mã trong bảng để xem chi tiết.</p>}
          </aside>
        )}
      </div>
      {sheetOpen && (
        <>
          <div aria-hidden="true" onClick={() => setSheet(false)} className="fixed inset-0 z-40 bg-black/60" />
          <div ref={sheetRef} role="dialog" aria-modal="true" aria-label={`Chi tiết ${current.symbol}`} tabIndex={-1}
            className="fixed inset-x-0 bottom-0 z-40 h-[min(88dvh,780px)] overflow-hidden rounded-t-2xl border-t border-line-strong bg-surface outline-none motion-safe:animate-sheet-up">
            <BoardInspector r={current} watched={watched.has(current.symbol)} onWatch={onWatch} onSend={send} onClose={() => setSheet(false)} />
          </div>
        </>
      )}
    </main>
  );
}
