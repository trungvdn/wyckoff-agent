"use client";

// Cột trái: ô chọn danh sách (Theo dõi, VN30, Nắm giữ, danh mục tự tạo, ngành), ô tìm, lọc theo pha, bảng mã (mockup Wyckoff Pro V4).
// Theo dõi lấy từ `/api/watchlist` (#43), danh sách khác từ lượt quét mới nhất (`/api/watchlist/lists/{id}`). Ô tìm lọc danh sách
// và mở được mọi mã khác. Nằm ở khung layout nên bộ lọc, vị trí cuộn giữ khi đổi mã. Chỉ hiện số do server tính.
// Trong phiên, giá và % lấy từ giá trực tiếp như thanh mã (docs/watchlist.md#giá-trong-phiên); pha vẫn theo phiên đã đóng.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useLiveStocks } from "@/components/market/useLiveStocks";
import { loadSymbols } from "@/components/search/SymbolSearch";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/Card";
import { useWatched } from "@/components/watchlist/WatchButton";
import { getListGroups } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2, fmtPrice, fmtTime } from "@/lib/format";
import { livePrice, type LivePrice, type LiveSource } from "@/lib/livePrice";
import { PAPER_BOARD_HREF, PAPER_HREF, PORTFOLIO_HREF, WATCHLIST_HREF, symbolHref } from "@/lib/market";
import type { ListGroup, ListItem, SymbolItem, Timeframe } from "@/lib/types";
import { loadList, rememberSource, useListCache, useSelectedSource } from "@/lib/watchlistCache";
import { beginWorkspaceNav } from "@/lib/workspaceNav";
import { dayTone } from "@/lib/dayTone";
import { isPhase, type Phase } from "@/lib/wyckoffPro";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";

const WATCH = "watch", VN30 = "vn30";
/** Hiện ngay khi chưa hỏi được máy chủ các danh sách khác */
const BASIC: ListGroup[] = [{ label: null, lists: [{ id: WATCH, label: "Theo dõi" }, { id: VN30, label: "VN30" }, { id: "held", label: "Nắm giữ" }, { id: "paper", label: "Nắm giữ giả lập" }] }];

type Priced = ListItem & { price: number; day_pct: number };
const isOk = (r: ListItem): r is Priced => r.error === null && typeof r.price === "number";
const phaseOf = (r: ListItem): Phase | null => {
  const p = r.phase?.replace("Pha ", "");
  return isPhase(p) ? p : null;
};
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
/** Tải trước danh sách theo dõi ở nền sau khi danh sách đang chọn về (hoặc tối đa chừng này) */
const PRELOAD_MS = 4_000;
/** Nhiều pha hơn chừng này thì nút lọc chỉ ghi chữ cái để vừa một dòng */
const MAX_NAMED = 3;

function sub(r: ListItem): string {
  if (!isOk(r)) return "Chưa có pha";
  if (r.locked) return "Đang khóa";
  return r.phase === "Cấu trúc vô hiệu" ? "Vô hiệu" : r.phase?.split(",")[0] || "Chưa có pha";   // "Thoát xuống, chờ xác nhận" -> "Thoát xuống"
}

/** Màu nhãn pha: B xanh dương, E theo chiều của xu hướng mới, pha khác vàng; chưa có pha thì xám. */
function phaseTone(r: ListItem): string | undefined {
  const p = phaseOf(r);
  if (p === null) return undefined;
  if (p === "E") return r.stage?.startsWith("Markup") ? css.demand : css.supply;
  return p === "B" ? css.neutral : css.climax;
}

function hint(r: ListItem): string {
  if (!isOk(r)) return `${r.symbol}: ${r.error ?? "chưa phân tích được"}`;
  const e = r.last_event;
  const event = e && !r.locked ? `${e.kind} ${e.ago === 0 ? "ở phiên này" : `${fmtInt(e.ago)} phiên trước`}` : null;
  return [r.symbol, r.locked ? "pha hiện khi mã nằm trong số mã bạn được xem hôm nay" : r.stage, r.locked ? null : r.phase, event, r.as_of ? `khung ngày, phiên ${fmtDate(r.as_of)}` : null].filter(Boolean).join(" · ");
}

function Row({ r, live, current, tf, onOpen }: { r: ListItem; live: LivePrice | null; current: boolean; tf: Timeframe; onOpen?: () => void }) {
  const ok = isOk(r) ? r : null;
  const now = live ?? (ok && { price: ok.price, pct: ok.day_pct, state: ok.day_state });
  return (
    <li>
      <Link href={symbolHref(r.symbol, tf)} scroll={false} onClick={onOpen} aria-current={current ? "page" : undefined} title={live ? `${hint(r)} · giá trong phiên` : hint(r)} data-faded={!ok || (r.phase === "Cấu trúc vô hiệu" && !current)} className={css.stock}>
        <span className={css.code}><b>{r.symbol}</b><span className={cx(css.badge, phaseTone(r))}>{sub(r)}</span></span>
        <span><b>{fmtPrice(now?.price)}</b><small className={now ? dayTone(now.pct, now.state) : "text-muted"}>{now ? fmtPct2(now.pct) : ""}</small></span>
      </Link>
    </li>
  );
}

/** Thêm mã đang xem vào Theo dõi ngay từ danh sách trống; thêm xong thì danh sách tự tải lại (lib/watchlistCache.ts). */
function AddCurrent({ symbol }: { symbol: string }) {
  const w = useWatched();
  if (w.symbols?.has(symbol)) return null;
  return (
    <>
      <button type="button" disabled={!w.symbols || w.busy !== null} onClick={() => void w.toggle(symbol)} className={cx(css.outline, css.goldLine)}>Thêm {symbol}</button>
      {w.notice && <span role="alert" className="text-notice-warn">{w.notice.text}</span>}
    </>
  );
}

/** Danh sách trống: nói rõ thiếu gì và chỗ để thêm. */
function Empty({ source }: { source: string }) {
  if (source === WATCH) return <>Chưa theo dõi mã nào.</>;
  if (source === "held") return <>Chưa có mã nào ở Nắm giữ. <Link href={PORTFOLIO_HREF} className="text-pro hover:text-fg">Thêm mã</Link></>;
  if (source === "paper") return <>Bạn chưa nắm giữ mã nào ở Đầu tư giả lập. <Link href={PAPER_HREF} className="text-pro hover:text-fg">Mở Đầu tư giả lập</Link></>;
  if (source.startsWith("my-")) return <>Danh mục này chưa có mã. <Link href={PAPER_BOARD_HREF} className="text-pro hover:text-fg">Thêm ở Bảng giá</Link></>;
  return <>Danh sách này chưa có mã nào.</>;
}

export function ProWatchlist({ symbol, tf, asOf, live, onScan, onOpen, className }: {
  symbol: string; tf: Timeframe; asOf: string | null; live: LiveSource; onScan: () => void;
  /** Bấm một mã (hộp Watchlist ở màn hẹp đóng lại) */
  onOpen?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [groups, setGroups] = useState<ListGroup[] | null>(null);
  useEffect(() => {
    let alive = true;
    getListGroups().then((r) => { if (alive) setGroups(r.groups); }, () => {});
    return () => { alive = false; };
  }, []);
  const chosen = useSelectedSource();
  const shown = groups ?? BASIC;
  // Danh sách đã nhớ không còn (danh mục tự tạo bị xóa, đổi tài khoản) thì coi như chưa chọn
  const choice = chosen && (!groups || groups.some((g) => g.lists.some((l) => l.id === chosen))) ? chosen : null;
  const vn30 = useListCache(VN30, choice === null || choice === VN30);
  // Chưa chọn thì VN30 (đọc lượt quét đã lưu, nhanh); máy chủ chưa có lượt quét nào thì mở danh sách theo dõi
  const source = choice ?? (vn30.data !== null && vn30.data.as_of === null ? WATCH : VN30);
  const list = useListCache(source);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [query, setQuery] = useState("");
  const [symbols, setSymbols] = useState<SymbolItem[]>([]);

  // Cột ẩn (màn hẹp ở phần khác, người dùng thu cột) thì không hỏi giá
  const asideRef = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!asideRef.current) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(asideRef.current);
    return () => io.disconnect();
  }, []);
  const feed = useLiveStocks(live.session && seen, source);
  const board = live.session ? feed.data : null;
  const priceOf = (r: ListItem) => livePrice(r, live, board);

  const settled = list.data !== null || list.error !== null;
  useEffect(() => {
    if (source === WATCH) return;
    const timer = window.setTimeout(() => void loadList(WATCH, { background: true }), settled ? 300 : PRELOAD_MS);
    return () => window.clearTimeout(timer);
  }, [source, settled]);

  const selectRef = useRef<HTMLSelectElement>(null);
  /** Đổi sang danh sách luôn có mã; đang ở đó rồi thì đưa focus tới ô chọn */
  const switchList = () => { if (source !== VN30) pick(VN30); selectRef.current?.focus(); };
  const pick = (id: string) => { rememberSource(id); setPhase(null); setQuery(""); };
  const items = list.data?.rows ?? [];
  const phases = [...new Set(items.map(phaseOf))].filter((p): p is Phase => p !== null).sort();
  // Đưa dòng của mã đang xem vào khung nhìn khi danh sách vừa về hoặc đổi mã (chỉ cuộn trong danh sách)
  const listRef = useRef<HTMLUListElement>(null);
  const loaded = items.length > 0;
  useEffect(() => {
    const box = listRef.current;
    if (!box) return;
    const row = box.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row) { box.scrollTop = 0; return; }
    const a = box.getBoundingClientRect(), b = row.getBoundingClientRect();
    if (b.top < a.top || b.bottom > a.bottom) box.scrollTop += b.top - a.top - (a.height - b.height) / 2;
  }, [loaded, source, symbol]);
  const q = plain(query.trim());
  const named = new Map(symbols.map((s) => [s.symbol, plain(`${s.symbol} ${s.alias ?? ""} ${s.name ?? ""}`)]));
  const matches = (code: string) => !q || plain(code).startsWith(q) || (q.length > 1 && !!named.get(code)?.includes(q));
  const active = phase && phases.includes(phase) ? phase : null;
  const rows = items.filter((r) => (!active || phaseOf(r) === active) && matches(r.symbol))
    .sort((a, b) => Number(a.phase === "Cấu trúc vô hiệu") - Number(b.phase === "Cấu trúc vô hiệu"));
  const inList = new Set(items.map((r) => r.symbol));
  const others = q ? symbols.filter((s) => !inList.has(s.symbol) && matches(s.symbol)).slice(0, 6) : [];

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") setQuery("");
    if (e.key !== "Enter") return;
    const typed = query.trim().toUpperCase();
    const target = [...rows.map((r) => r.symbol), ...others.map((s) => s.symbol)].find((s) => s === typed) ?? rows[0]?.symbol ?? others[0]?.symbol;
    if (!target) return;
    const href = symbolHref(target, tf);
    setQuery("");
    onOpen?.();
    beginWorkspaceNav(href);
    router.push(href, { scroll: false });
  }

  const mine = items.find((r) => r.symbol === symbol && isOk(r));
  const anyLive = items.some((r) => priceOf(r) !== null);
  const mismatch = tf !== "1D" ? "Pha và giá ở đây theo khung ngày." : asOf && mine?.as_of && mine.as_of !== asOf ? `${symbol} ở đây tới phiên ${fmtDateShort(mine.as_of)}, biểu đồ tới ${fmtDateShort(asOf)}.` : null;

  return (
    <aside ref={asideRef} aria-label="Danh sách mã" className={cx(css.panel, className)}>
      <div className={css.heading}>
        <ProIcon name="star" className={css.gold} />
        <b>Watchlist</b>
        <span className={cx(css.badge, css.push, !list.data && "invisible")}>{fmtInt(list.data?.count ?? 0)} mã</span>
      </div>
      <select ref={selectRef} aria-label="Chọn danh sách" value={source} onChange={(e) => pick(e.target.value)} className={css.groupSelect}>
        {shown.map((g) => {
          const options = g.lists.map((l) => <option key={l.id} value={l.id}>{l.label}</option>);
          return g.label ? <optgroup key={g.label} label={g.label}>{options}</optgroup> : options;
        })}
        {/* Danh mục tự tạo hoặc ngành đã nhớ từ lần trước, tên chưa về */}
        {!shown.some((g) => g.lists.some((l) => l.id === source)) && <option value={source}>Đang tải…</option>}
      </select>
      <label className={css.search}>
        <ProIcon name="search" className="flex-none" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} onFocus={() => { if (!symbols.length) loadSymbols().then(setSymbols, () => {}); }}
          type="search" autoComplete="off" spellCheck={false} maxLength={40} aria-label="Tìm cổ phiếu" placeholder="Tìm cổ phiếu" />
      </label>
      <div role="group" aria-label="Lọc theo pha" className={css.filters}>
        <button type="button" aria-pressed={active === null} onClick={() => setPhase(null)}>Tất cả</button>
        {phases.map((p) => <button key={p} type="button" aria-pressed={active === p} aria-label={`Pha ${p}`} title={`Pha ${p}`} onClick={() => setPhase(p)}>{phases.length > MAX_NAMED ? p : `Pha ${p}`}</button>)}
      </div>
      <div aria-hidden="true" className={css.labels}><span>Mã / Pha</span><span>Giá / %</span></div>
      <ul ref={listRef} className={css.list}>
        {list.error ? (
          <li className={css.listNote}><span className="text-neg">{list.error}</span> <button type="button" onClick={list.retry} className={css.link}>Thử lại</button></li>
        ) : !list.data ? (
          Array.from({ length: 9 }, (_, i) => (
            <li key={i} className={css.stock} aria-hidden="true"><span className={css.code}><Skeleton className="h-4 w-10" /><Skeleton className="h-4 w-12" /></span><span><Skeleton className="ml-auto h-3.5 w-12" /><Skeleton className="mt-1.5 ml-auto h-3 w-10" /></span></li>
          ))
        ) : (
          <>
            {rows.map((r) => <Row key={r.symbol} r={r} live={priceOf(r)} current={r.symbol === symbol} tf={tf} onOpen={onOpen} />)}
            {!rows.length && !others.length && (
              <li className={cx(css.listNote, css.emptyList)}>
                {items.length ? (
                  <><span role="status">Không có mã phù hợp{q ? ` với "${query.trim()}"` : ""}.</span><button type="button" onClick={() => { setPhase(null); setQuery(""); }} className={css.outline}>Xóa bộ lọc</button></>
                ) : (
                  <>
                    <span><Empty source={source} />{source !== WATCH && list.data.as_of === null && source !== "held" && source !== "paper" && " Máy chủ chưa có lượt quét nào."}</span>
                    {source === WATCH && <AddCurrent symbol={symbol} />}
                    <button type="button" onClick={switchList} className={css.outline}>{source === VN30 ? "Đổi danh sách" : "Xem VN30"}</button>
                  </>
                )}
              </li>
            )}
            {others.length > 0 && <li className={css.others}>Mã khác</li>}
            {others.map((s) => (
              <li key={s.symbol}>
                <Link href={symbolHref(s.symbol, tf)} scroll={false} onClick={() => { setQuery(""); onOpen?.(); }} className={css.stock} style={{ gridTemplateColumns: "64px minmax(0,1fr)" }}>
                  <b>{s.symbol}</b><small>{s.alias ?? s.name ?? s.exchange}</small>
                </Link>
              </li>
            ))}
            {items.length > 0 && !q && (
              <li className={css.listNote}>
                {anyLive && (
                  <span className="mb-1 block">
                    {feed.stale ? <span role="status" className="text-notice-warn">Mất kết nối giá trực tiếp, đang thử lại.</span> : `Giá trong phiên${board?.updated ? ` lúc ${fmtTime(board.updated)}` : ""}.`}
                    {items.some((r) => isOk(r) && !priceOf(r)) && " Mã chưa có giá trực tiếp giữ giá đóng cửa."}
                  </span>
                )}
                {source === WATCH ? <>{anyLive ? "Pha theo phiên" : "Giá đóng cửa, mới nhất"} {fmtDate(list.data.as_of)}. <Link href={WATCHLIST_HREF} className="text-pro hover:text-fg">Quản lý</Link></>
                  : list.data.as_of ? `Pha theo lượt quét ${fmtDate(list.data.as_of)}.` : "Chưa có lượt quét nào nên chưa có pha."}
                {mismatch && <span className="mt-1 block">{mismatch}</span>}
                {list.staleError && <span role="status" className="mt-1 block text-notice-warn">Chưa làm mới được. <button type="button" onClick={list.retry} className="underline">Thử lại</button></span>}
              </li>
            )}
          </>
        )}
      </ul>
      <div className={css.bottom}>
        <button type="button" onClick={onScan} className={cx(css.outline, css.goldLine)}><ProIcon name="scan" />Quét tín hiệu</button>
      </div>
    </aside>
  );
}
