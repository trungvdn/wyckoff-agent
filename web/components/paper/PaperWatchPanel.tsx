"use client";

// Cột mã bên trái trang Đặt lệnh: ô tìm mã, ô chọn nhóm (VN30, VN100, Theo dõi, Nắm giữ, các danh mục tự tạo ở Bảng giá; mỗi
// nhóm một màu nhận diện, token `list-*`), rồi danh sách mã: khối lượng, nét giá 30 phiên, giá và % thay đổi lấy từ
// /api/paper/board (cùng số với Bảng giá, màu theo `price_state` của API) và /api/paper/sparks. Bấm một mã thì đổi biểu đồ,
// bước giá, phiếu lệnh. Trong phiên, giá và % của mã đang xem lấy đúng số ở đầu biểu đồ, mã khác lấy giá trong phiên chung 5 giây
// một lần (`liveBoardRow`). Khối lượng và số của Bảng giá tự tải lại 30 giây một lần khi trang đang hiện. Cột chỉ có từ 1360px nên màn hẹp hơn không gọi API; tab
// Đặt lệnh đang ẩn (`active` false) thì tạm dừng, quay lại mà số chưa quá 30 giây thì dùng tiếp.
import { Check, ChevronDown, ChevronUp, Star } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useLiveStocks } from "@/components/market/useLiveStocks";
import { cx } from "@/components/ui/Card";
import { SymbolSearch } from "@/components/search/SymbolSearch";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperBoard, getPaperLists, getPaperSparks, getWatchedSymbols } from "@/lib/api";
import { fmtBoardPrice, fmtBoardVolume, fmtInt, fmtPct2 } from "@/lib/format";
import { liveBoardRow } from "@/lib/livePrice";
import type { PaperBoardRow } from "@/lib/types";
import { PRICE_STATE_CLS } from "./labels";
import { LoadError } from "./LoadError";
import type { QuoteStore } from "./shownQuote";

const REFRESH_MS = 30_000;

type Tone = "vn30" | "vn100" | "watch" | "held" | "own";
/** Class tĩnh của chấm màu nhóm (Tailwind cần tên class đầy đủ) */
const TONE: Record<Tone, { dot: string }> = {
  vn30: { dot: "bg-list-vn30" },
  vn100: { dot: "bg-list-vn100" },
  watch: { dot: "bg-list-watch" },
  held: { dot: "bg-list-held" },
  own: { dot: "bg-list-own" },
};

/** Một nhóm của cột: `vn30`, `vn100`, `watch` (Theo dõi), `held` (Nắm giữ) hoặc danh mục tự tạo (`list:<id>`). */
interface Group { key: string; label: string; tone: Tone }

const FIXED: Group[] = [
  { key: "vn30", label: "VN30", tone: "vn30" },
  { key: "vn100", label: "VN100", tone: "vn100" },
  { key: "watch", label: "Theo dõi", tone: "watch" },
  { key: "held", label: "Nắm giữ", tone: "held" },
];

function loadRows(key: string, account: string | null, signal: AbortSignal): Promise<PaperBoardRow[]> {
  if (key === "vn30" || key === "vn100" || key === "held") return getPaperBoard(key, account, signal).then((b) => b.rows);
  if (key === "watch") {
    return Promise.all([getPaperBoard("all", account, signal), getWatchedSymbols(signal)])
      .then(([b, w]) => { const s = new Set(w.symbols); return b.rows.filter((r) => s.has(r.symbol)); });
  }
  return getPaperBoard("list", account, signal, key.slice(5)).then((b) => b.rows);
}

/** Id của nhóm ở `/api/realtime/market/stocks?ds=` (wyckoff/watch_lists.py) để server hỏi dày các mã của nhóm; VN100 không có id. */
function feedList(key: string | null): string | undefined {
  if (key === "held") return "paper";
  if (key?.startsWith("list:")) return `my-${key.slice(5)}`;
  return key === "vn30" || key === "watch" ? key : undefined;
}

type SortKey = "symbol" | "price" | "change_pct" | "volume";

function GroupMark({ g, on }: { g: Group; on: boolean }) {
  return g.key === "watch"
    ? <Star aria-hidden="true" className={cx("size-3.5 shrink-0 text-list-watch", on && "fill-current")} />
    : <span aria-hidden="true" className={cx("size-2 shrink-0 rounded-full", TONE[g.tone].dot)} />;
}

const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");

const SPARK_MAX = 100;      // giới hạn số mã một lần của /api/paper/sparks

/** Nét giá đóng cửa 30 phiên, co giãn theo cao thấp của chính mã; chỉ để thấy hình dáng, số nằm ở cột giá. */
const Spark = memo(function Spark({ v, cls }: { v: number[] | undefined; cls: string }) {
  if (!v || v.length < 2) return <span />;
  const lo = Math.min(...v), span = Math.max(...v) - lo || 1;
  return (
    <svg aria-hidden="true" viewBox="0 0 60 24" preserveAspectRatio="none" className={cx("h-6 w-full", cls)}>
      <polyline fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
        points={v.map((x, i) => `${(i / (v.length - 1)) * 60},${22 - ((x - lo) / span) * 20}`).join(" ")} />
    </svg>
  );
});

/** Cùng mốc với `min-[1360px]:block` của cột ở PaperOverviewView. */
const WIDE = "(min-width: 1360px)";
function subscribeWide(f: () => void) {
  const q = window.matchMedia(WIDE);
  q.addEventListener("change", f);
  return () => q.removeEventListener("change", f);
}
const wideSnapshot = () => window.matchMedia(WIDE).matches;

export const PaperWatchPanel = memo(function PaperWatchPanel({ account, symbol, onPick, quote, active = true }: {
  account: string | null; symbol: string; onPick: (s: string) => void; quote: QuoteStore; active?: boolean;
}) {
  const wide = useSyncExternalStore(subscribeWide, wideSnapshot, () => false);
  const [groups, setGroups] = useState<Group[]>(FIXED);
  useEffect(() => {
    if (!wide) return;
    const ctl = new AbortController();
    // Danh mục tự tạo ở Bảng giá (Nắm giữ là danh mục khóa của hệ thống, đã có nút riêng)
    getPaperLists(account, ctl.signal).then((r) => {
      setGroups([...FIXED, ...r.lists.filter((l) => !l.locked).map((l) => ({ key: `list:${l.id}`, label: l.name, tone: "own" as const }))]);
    }).catch(() => { /* chơi thử hoặc lỗi mạng: chỉ còn các nhóm cố định */ });
    return () => ctl.abort();
  }, [account, wide]);

  const [open, setOpen] = useState<string | null>("vn30");
  const [rows, setRows] = useState<{ key: string; rows: PaperBoardRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);   // tăng khi bấm Thử lại
  const loadedAt = useRef({ key: "", at: 0 });
  const live = wide && active;
  useEffect(() => {
    if (!open || !live) return;
    const ctl = new AbortController();
    const key = `${account ?? ""}|${open}`;
    const load = () => loadRows(open, account, ctl.signal)
      .then((r) => { loadedAt.current = { key, at: Date.now() }; setRows({ key: open, rows: r }); setError(null); })
      .catch((e: unknown) => { if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Không tải được danh mục."); });
    // Số của đúng nhóm này còn mới (vừa sang tab khác rồi quay lại): đợi hết 30 giây rồi mới tải, không gọi lại ngay
    const age = loadedAt.current.key === key ? Date.now() - loadedAt.current.at : Infinity;
    if (age >= REFRESH_MS) load();
    let id = 0;
    const next = (ms: number) => {
      id = window.setTimeout(() => { if (document.visibilityState === "visible") load(); next(REFRESH_MS); }, ms);
    };
    next(age >= REFRESH_MS ? REFRESH_MS : REFRESH_MS - age);
    return () => { ctl.abort(); window.clearTimeout(id); };
  }, [open, account, live, attempt]);

  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    const onDown = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [menu]);

  const current = groups.find((g) => g.key === open) ?? null;
  const loaded = current && rows?.key === current.key ? rows.rows : null;
  const feed = useLiveStocks(live, feedList(open));
  const prices = feed.stale ? null : feed.data;
  const chartQuote = useSyncExternalStore(quote.subscribe, quote.get, () => null);
  const shown = useMemo(() => loaded?.map((r) => liveBoardRow(r, chartQuote, prices)) ?? null, [loaded, chartQuote, prices]);
  // Sắp xếp ở trình duyệt, chỉ đổi thứ tự hiển thị; chưa chọn cột thì giữ thứ tự của API
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const sorted = useMemo(() => {
    if (!shown || !sort) return shown;
    const dir = sort.desc ? -1 : 1;
    return [...shown].sort((a, b) => {
      if (sort.key === "symbol") return a.symbol.localeCompare(b.symbol) * dir;
      const x = a[sort.key] ?? -Infinity;
      const y = b[sort.key] ?? -Infinity;
      return (x === y ? a.symbol.localeCompare(b.symbol) : x < y ? -1 : 1) * dir;
    });
  }, [shown, sort]);
  // Nét giá: tải theo từng nhóm, mã nào đã có thì không hỏi lại; lỗi thì chỉ thiếu nét, giá vẫn đủ
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  const missing = shown ? shown.map((x) => x.symbol).filter((x) => !sparks[x]).slice(0, SPARK_MAX).join(",") : "";
  useEffect(() => {
    if (!missing || !live) return;
    const ctl = new AbortController();
    const asked = missing.split(",");
    getPaperSparks(asked, ctl.signal)
      // Mã không có dữ liệu ghi mảng rỗng để không hỏi lại
      .then((x) => setSparks((cur) => ({ ...cur, ...Object.fromEntries(asked.map((k) => [k, x.sparks[k] ?? []])) })))
      .catch(() => undefined);
    return () => ctl.abort();
  }, [missing, live]);
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s?.key !== key ? { key, desc: key !== "symbol" } : s.desc === (key !== "symbol") ? { key, desc: !s.desc } : null));
  const sortBtn = (key: SortKey, label: string) => (
    <button key={key} type="button" aria-pressed={sort?.key === key} aria-label={`Xếp theo ${label}${sort?.key === key ? (sort.desc ? ", đang giảm dần" : ", đang tăng dần") : ""}`}
      onClick={() => toggleSort(key)}
      className={cx("inline-flex h-6 cursor-pointer items-center gap-0.5 rounded px-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", sort?.key === key ? "font-semibold text-fg" : "text-muted")}>
      {label}
      {sort?.key === key && (sort.desc ? <ChevronDown aria-hidden="true" className="size-3" /> : <ChevronUp aria-hidden="true" className="size-3" />)}
    </button>
  );
  return (
    <section aria-labelledby="paper-watch-h" className="flex h-full min-h-0 min-w-0 flex-col">
      <h2 id="paper-watch-h" className="sr-only">Danh mục</h2>
      {/* z-20: danh sách gợi ý và danh sách nhóm nằm trên các dòng mã; gợi ý rộng hơn cột, đè sang biểu đồ */}
      <div className="relative z-20 flex flex-none flex-col gap-2 border-b border-line p-2.5 pb-1.5">
        <div data-desk-search=""><SymbolSearch compact placeholder="Tìm mã (phím /)" onSelect={onPick} className="w-full! focus-within:w-full!" /></div>
        <div ref={menuRef} className="relative">
          <button type="button" aria-haspopup="listbox" aria-expanded={menu} aria-label={`Nhóm mã: ${current?.label ?? "chưa chọn"}`} onClick={() => setMenu((m) => !m)}
            className={cx("flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border bg-transparent px-2.5 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-pos",
              menu ? "border-line-strong" : "border-line hover:border-line-strong")}>
            {current && <GroupMark g={current} on />}
            <span className="min-w-0 flex-1 truncate font-semibold text-fg">{current?.label ?? "Chọn danh mục"}</span>
            <span className="font-mono text-xs text-muted tabular-nums">{sorted ? fmtInt(sorted.length) : ""}</span>
            <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-muted transition-transform", menu && "rotate-180")} />
          </button>
          {menu && (
            <ul role="listbox" aria-label="Danh sách danh mục" className="scroll-thin absolute inset-x-0 top-full z-30 m-0 mt-1 max-h-64 list-none overflow-y-auto rounded-lg border border-line-strong bg-raised p-1 shadow-lg">
              {groups.map((g) => {
                const on = open === g.key;
                return (
                  <li key={g.key} role="option" aria-selected={on}>
                    <button type="button" onClick={() => { setOpen(g.key); setMenu(false); }}
                      className={cx("flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-sunken",
                        on ? "font-semibold text-fg" : "text-fg-2")}>
                      <GroupMark g={g} on={on} />
                      <span className="min-w-0 flex-1 truncate">{g.label}</span>
                      {on && <Check aria-hidden="true" className="size-4 shrink-0 text-pos" strokeWidth={2.5} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div role="group" aria-label="Sắp xếp" className="flex items-center justify-between text-xs">
          {sortBtn("symbol", "Mã")}{sortBtn("volume", "KL")}{sortBtn("price", "Giá")}{sortBtn("change_pct", "+/-%")}
        </div>
      </div>
      {/* Tải lại lỗi mà đã có danh sách: giữ số cũ nhưng nói rõ là số cũ */}
      {error && sorted && (
        <p role="status" className="m-0 flex flex-none items-center justify-between gap-2 border-b border-line bg-ref/10 px-2.5 py-1 text-xs text-ref">
          Chưa cập nhật được giá
          <button type="button" onClick={() => { loadedAt.current = { key: "", at: 0 }; setAttempt((n) => n + 1); }} className="h-6 cursor-pointer rounded px-1.5 font-semibold underline underline-offset-2">Thử lại</button>
        </p>
      )}
      <div className={cx("scroll-thin min-h-0 flex-1 overflow-y-auto", error && sorted && "opacity-60")}>
        {error && !sorted ? <div className="p-2.5"><LoadError message={error} className="text-xs" onRetry={() => { setError(null); setAttempt((n) => n + 1); }} /></div>
          : !sorted ? <div role="status" className="flex flex-col gap-3 p-2.5"><span className="sr-only">Đang tải danh mục…</span>{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>
            : sorted.length === 0 ? <p className="m-0 px-3 py-6 text-center text-[13px] text-muted">{current?.key === "watch" ? "Chưa theo dõi mã nào. Bấm ngôi sao ở Bảng giá để thêm." : current?.key === "held" ? "Chưa nắm giữ mã nào." : "Danh mục này chưa có mã. Thêm mã ở Bảng giá."}</p>
              : (
                <ul className="m-0 list-none p-0">
                  {sorted.map((r) => {
                    const cls = r.price_state ? PRICE_STATE_CLS[r.price_state] : "text-fg";
                    const sel = r.symbol === symbol;
                    return (
                      <li key={r.symbol}>
                        <button type="button" aria-pressed={sel} title={r.name ?? undefined} onClick={() => onPick(r.symbol)}
                          className={cx("grid h-11 w-full cursor-pointer grid-cols-[50px_minmax(0,1fr)_64px] items-center gap-2 px-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
                            sel ? "bg-pos-soft shadow-[inset_3px_0_0_var(--color-pos)]" : "hover:bg-raised")}>
                          <span className="min-w-0">
                            <span className="block text-[13px] leading-[18px] font-semibold text-fg">{r.symbol}</span>
                            <span className="block font-mono text-xs leading-4 whitespace-nowrap text-muted tabular-nums">{fmtBoardVolume(r.volume)}</span>
                          </span>
                          <Spark v={sparks[r.symbol]} cls={tone(r.change_pct)} />
                          <span className="text-right font-mono tabular-nums">
                            <span className={cx("block text-[13px] leading-[18px] font-semibold", cls)}>{fmtBoardPrice(r.price)}</span>
                            <span className={cx("block text-xs leading-4", tone(r.change_pct))}>{r.change_pct == null ? "—" : fmtPct2(r.change_pct)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
      </div>
    </section>
  );
});
