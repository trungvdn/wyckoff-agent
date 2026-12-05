"use client";

// Tab Bảng giá của Đầu tư giả lập (#85, docs/paper-trading.md#bảng-giá): bảng điện 2 tầng tiêu đề từ /api/paper/board
// (wyckoff/paper/board.py), lọc nhóm ở server, tìm mã / tên công ty ở trình duyệt.
// Nhóm cột: Cơ bản (CK, Trần, Sàn, TC) | Bên mua (3 mức) | Khớp lệnh | Bên bán (3 mức) | Thống kê & ĐTNN.
// Trên cùng là 4 thẻ chỉ số (IndexCards), bấm tên chỉ số đặt nhóm lọc của bảng.
// Giá theo bảng điện (`25.45`, money.md), màu theo `state` / `price_state` do server trả: tím trần, xanh lơ sàn, vàng
// tham chiếu, xanh tăng, đỏ giảm. Bước giá và nước ngoài chỉ có khi server đã nghe mã đó trong phiên (rổ VN30, mã đang
// giữ): ô trống hiện `-` mờ. Bấm một dòng chuyển sang Đặt lệnh với mã chọn sẵn; bấm ô giá bên mua / bán thì điền luôn giá.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Plus, Star } from "lucide-react";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { PaperGuideButton } from "./PaperGuide";
import { BoardLists } from "./BoardLists";
import { FlashCell, useFlash } from "./BoardFlash";
import { IndexCards } from "./IndexCards";
import { addWatch, getPaperBoard, getWatchedSymbols, removeWatch } from "@/lib/api";
import { fmtBoardPrice, fmtCompactShares, fmtDate, fmtDec1, fmtInt, fmtPct2 } from "@/lib/format";
import { rememberPaperTab } from "@/lib/paperTabCache";
import { fold } from "@/lib/symbolSearch";
import type { PaperBoard, PaperBoardGroup, PaperBoardLevel, PaperBoardRow, PaperPriceState, PaperSide } from "@/lib/types";
import { PRICE_STATE_CLS } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTabActivated, useSendToOrder } from "./PaperTabShell";
import { SearchInput } from "./ui/Filters";

/** `watch` là nhóm ở trình duyệt: lấy cả bảng (`all`) rồi giữ các mã trong Danh sách theo dõi (#43) của tài khoản. */
type BoardTab = PaperBoardGroup | "watch";

const GROUPS: { id: BoardTab; label: string }[] = [
  { id: "vn30", label: "VN30" },
  { id: "hose", label: "HOSE" },
  { id: "hnx", label: "HNX" },
  { id: "upcom", label: "UPCOM" },
  { id: "watch", label: "Theo dõi" },
];

type SortKey = "symbol" | "price" | "change_pct" | "volume";
type Send = (symbol: string, side?: PaperSide, price?: number) => void;

/** Giá thay đổi kiểu bảng điện, có dấu: 1.85 -> "+1.85"; 0 -> "0.00". */
const fmtChange = (x: number | null) => (x == null ? "—" : `${x > 0 ? "+" : ""}${fmtBoardPrice(x)}`);
const tone = (s: PaperPriceState | null | undefined) => (s ? PRICE_STATE_CLS[s] : "text-fg");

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

/** Ô thiếu số liệu bước giá / nước ngoài (ngoài giờ, mã server chưa nghe). */
const DASH = <span className="text-faint">-</span>;

/** Giải thích vì sao HNX, UPCOM không đủ mọi mã niêm yết (ngưỡng do server trả, scripts/sync_liquid.py). */
function liquidityNote(d: PaperBoard): ReactNode {
  const l = d.liquidity;
  if (!l) return null;
  return <>Bảng chỉ có các mã đủ thanh khoản: trung vị giá trị khớp {fmtInt(l.sessions)} phiên gần nhất từ {fmtDec1(l.min_value_bn)} tỷ
    đồng mỗi phiên. Mã thưa giao dịch (nhất là UPCOM) không có trong bảng nên không đặt lệnh giả lập được; danh sách xét lại định kỳ.</>;
}

function emptyText(group: BoardTab, query: string, listId?: string | null): string {
  if (query) return "Không có mã nào khớp với từ khóa.";
  if (group === "list") return listId === "held" ? "Tài khoản chưa nắm giữ cổ phiếu nào." : "Danh mục chưa có mã nào.";
  if (group === "watch") return "Chưa theo dõi mã nào. Bấm ngôi sao cạnh mã ở bất kỳ nhóm nào để thêm vào đây.";
  if (group === "held") return "Tài khoản chưa nắm giữ cổ phiếu nào.";
  if (group === "hnx" || group === "upcom") return "Chưa có mã nào đủ thanh khoản của sàn này.";
  return "Chưa có dữ liệu giá.";
}

// Ô số gọn để 26 cột vừa màn hình desktop (khung chung của trang tràn hết chiều ngang, app/layout.tsx); mép trái mỗi nhóm có vạch ngăn
const CELL = "px-1.5 py-2 text-right whitespace-nowrap";
const GROUP_EDGE = "border-l border-line";
const MATCH_BG = "bg-board-match";

export function PaperBoardView({ initial, latest = null }: { initial: PaperBoard; latest?: PaperBoard | null }) {
  const account = usePaperAccount();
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
  useEffect(() => {
    const ctl = new AbortController();
    getWatchedSymbols(ctl.signal)
      .then((r) => setWatched(new Set(r.symbols)))
      .catch(() => { /* chưa đăng nhập đầy đủ (chơi thử): ngôi sao báo lỗi khi bấm */ });
    return () => ctl.abort();
  }, []);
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
  // Mã vừa bấm: tô nổi dòng đó để biết form Đặt lệnh đang mở mã nào khi quay lại Bảng giá
  const [selected, setSelected] = useState<string | null>(null);
  const send = useCallback<Send>((symbol, side, price) => { setSelected(symbol); latestFns.current.send(symbol, side, price); }, []);
  const onWatch = useCallback((symbol: string) => latestFns.current.toggleWatch(symbol), []);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "symbol", desc: false });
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
  const rows = useMemo(() => {
    const q = fold(query.trim());
    const base = group === "watch" ? d.rows.filter((r) => watched.has(r.symbol)) : d.rows;
    const hit = q ? base.filter((r) => fold(r.symbol).startsWith(q) || (r.name != null && fold(r.name).includes(q))) : base;
    const dir = sort.desc ? -1 : 1;
    return [...hit].sort((a, b) => {
      if (sort.key === "symbol") return a.symbol.localeCompare(b.symbol) * dir;
      const x = a[sort.key] ?? -Infinity;
      const y = b[sort.key] ?? -Infinity;
      return (x === y ? a.symbol.localeCompare(b.symbol) : x < y ? -1 : 1) * dir;
    });
  }, [d.rows, query, sort, group, watched]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "symbol" }));
  const sortHead = (key: SortKey, label: string, className?: string, rowSpan?: number) => (
    <th scope="col" rowSpan={rowSpan} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}
      className={cx("py-2 whitespace-nowrap font-medium", key === "symbol" ? "text-left" : "px-1.5 text-right", className)}>
      {/* Mũi tên nằm ngoài dòng chữ (absolute) để mép tiêu đề khớp mép số bên dưới */}
      <button type="button" onClick={() => toggleSort(key)}
        className={cx("relative inline-flex cursor-pointer items-center hover:text-fg", sort.key === key && "text-fg")}>
        {label}
        <span aria-hidden="true" className={cx("absolute left-full ml-0.5 text-[9px]", sort.key !== key && "invisible")}>{sort.desc ? "▼" : "▲"}</span>
      </button>
    </th>
  );
  const head = (label: string, className?: string) => <th scope="col" className={cx(CELL, "font-medium", className)}>{label}</th>;
  const levelHeads = (side: "mua" | "bán", order: number[]) =>
    order.flatMap((k, i) => [
      <th key={`p${k}`} scope="col" className={cx(CELL, "font-medium", i === 0 && GROUP_EDGE)}>
        <span className="sr-only">Giá {side} {k}</span><span aria-hidden="true">Giá {k}</span>
      </th>,
      <th key={`q${k}`} scope="col" className={cx(CELL, "font-medium")}>
        <span className="sr-only">Khối lượng {side} {k}</span><span aria-hidden="true">KL {k}</span>
      </th>,
    ]);

  return (
    <main className="flex flex-col gap-4 sm:gap-5" aria-busy={loading || undefined}>
      <IndexCards group={fetchGroup} onPick={setGroup} />
      <Card labelledBy="paper-board-h" className="sm:px-4">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex items-center gap-1.5">
              <Eyebrow id="paper-board-h">Bảng giá</Eyebrow>
              <HelpTip term="Bảng giá" icon>
                {d.session_day
                  ? <>{live ? "Trực tiếp phiên" : "Giá cuối phiên"} {fmtDate(d.session_day)}. Bấm một mã để đặt lệnh, bấm ô giá mua / bán để điền sẵn giá, bấm ngôi sao cạnh mã để thêm vào Theo dõi. </>
                  : <>Chưa có dữ liệu giá. </>}
                Bốn thẻ chỉ số phía trên trong phiên lấy số từ luồng trực tiếp của DNSE (điểm, tổng khối lượng, giá trị, số mã tăng,
                đứng, giảm); khi chưa có luồng thì là nến theo phút của DNSE (có thể trễ, đầu phiên hiện phiên trước), tăng, đứng,
                giảm đếm trên giá cuối phiên các mã của bảng và giá trị là ước tính (≈); bấm tên chỉ số để lọc bảng. Giá nghìn đồng, đã điều chỉnh; KL, NN, Room tính bằng cổ phiếu (Room rút gọn theo triệu cổ phiếu, &ldquo;tr&rdquo;).
                TC là giá đóng cửa phiên trước, Trần và Sàn theo biên độ của sàn. 3 bước giá mua bán và giao dịch nước ngoài
                có cho rổ VN30 và các mã đang được giữ trong tài khoản giả lập, là ảnh chụp lúc đóng cửa phiên; ô &ldquo;-&rdquo; là
                chưa có số liệu. Chỉ để tham khảo khi đặt lệnh giả lập, không phải khuyến nghị.
              </HelpTip>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <div role="group" aria-label="Lọc theo nhóm" className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-line bg-sunken p-0.5">
                {GROUPS.map((g) => (
                  <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}
                    className={cx("inline-flex h-9 cursor-pointer items-center gap-1 rounded-md px-3 text-[13px] whitespace-nowrap transition-colors sm:h-8",
                      group === g.id ? "bg-raised font-semibold text-fg shadow-sm" : "text-muted hover:text-fg")}>
                    {g.id === "watch" && <Star aria-hidden="true" className={cx("size-3.5", group === g.id && "fill-current text-ref")} />}
                    {g.label}
                  </button>
                ))}
              </div>
              <BoardLists account={account} activeId={group === "list" ? (activeList?.id ?? null) : null}
                openFor={addFor}
                onSelect={(l) => { setActiveList(l); setGroup("list"); }}
                onChanged={(id, l) => {
                  if (!l) { setActiveList(null); setGroup("all"); return; }
                  setActiveList({ id, name: l.name });
                  setTick((t) => t + 1);
                }} />
              {d.liquidity && (
                <span className={cx("flex h-10 items-center sm:h-8", !d.liquidity.groups.includes(fetchGroup) && "invisible")}>
                  <HelpTip term="Mã đủ thanh khoản" icon>{liquidityNote(d)}</HelpTip>
                </span>
              )}
            </div>
          </div>
          <div className="flex w-full items-center gap-3 sm:w-auto">
            <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted md:inline-flex" aria-live="polite">
              <span aria-hidden="true" className={cx("size-1.5 rounded-full", live ? "bg-pos motion-safe:animate-pulse" : "bg-faint")} />
              {live ? "Trực tiếp" : d.session_day ? `Cuối phiên ${fmtDate(d.session_day)}` : "Chưa có giá"}
              <span className="text-faint">·</span>
              <span className="font-mono tabular-nums">{fmtInt(rows.length)}</span> mã
            </span>
            <SearchInput label="Tìm mã hoặc tên công ty" placeholder="Tìm mã, tên công ty" value={query} onChange={setQuery}
              className="w-full sm:w-64" />
            {/* Hướng dẫn Đầu tư giả lập chỉ ở Bảng giá (05/12/2026); lần đầu vào tự mở (PaperGuide) */}
            <PaperGuideButton />
          </div>
        </div>
        <div className={cx("relative max-h-[70vh] min-h-[320px] overflow-auto rounded-lg border border-line [scrollbar-width:thin] transition-opacity", loading && "opacity-60")}>
          {/* Lỗi nổi phía trên bảng (không chiếm chỗ trong luồng nên không đẩy bảng) */}
          <p role="alert" className={cx("pointer-events-none absolute inset-x-2 top-1 z-40 m-0 truncate rounded bg-surface/95 px-2 py-0.5 text-xs text-neg", !(error ?? watchError) && "hidden")}>{error ?? watchError}</p>
          <table className="w-full border-collapse font-mono text-xs tabular-nums">
            <thead className="sticky top-0 z-20 bg-raised text-muted">
              <tr className="font-sans">
                {/* CK gộp hai tầng để chỉ một ô tiêu đề cố định khi cuộn ngang */}
                {sortHead("symbol", "CK", "sticky left-0 z-30 min-w-[115px] bg-raised px-2.5 align-bottom", 2)}
                <th scope="colgroup" colSpan={3} className="px-1.5 py-1.5 text-center font-semibold">Cơ bản</th>
                <th scope="colgroup" colSpan={6} className={cx("px-1.5 py-1.5 text-center font-semibold", GROUP_EDGE)}>Bên mua</th>
                <th scope="colgroup" colSpan={4} className={cx("px-1.5 py-1.5 text-center font-semibold text-fg-2", GROUP_EDGE, MATCH_BG)}>Khớp lệnh</th>
                <th scope="colgroup" colSpan={6} className={cx("px-1.5 py-1.5 text-center font-semibold", GROUP_EDGE)}>Bên bán</th>
                <th scope="colgroup" colSpan={6} className={cx("px-1.5 py-1.5 text-center font-semibold", GROUP_EDGE)}>Thống kê &amp; ĐTNN</th>
              </tr>
              <tr className="border-t border-line font-sans">
                {head("Trần")}
                {head("Sàn")}
                {head("TC")}
                {levelHeads("mua", [3, 2, 1])}
                {sortHead("price", "Giá", cx(GROUP_EDGE, MATCH_BG))}
                {head("KL", MATCH_BG)}
                {head("+/-", MATCH_BG)}
                {sortHead("change_pct", "+/- (%)", MATCH_BG)}
                {levelHeads("bán", [1, 2, 3])}
                {sortHead("volume", "Tổng KL", GROUP_EDGE)}
                {head("Cao")}
                {head("Thấp")}
                {head("NN mua")}
                {head("NN bán")}
                {head("Room", "pr-2.5")}
              </tr>
            </thead>
            {/* Dựng lại khi đổi tài khoản, nhóm, danh mục để ô không nháy vì số của nhóm khác */}
            <tbody key={`${account ?? ""}:${fetchGroup}:${listKey ?? ""}`}>
              {rows.map((r) => <BoardRow key={r.symbol} r={r} onSend={send} watched={watched.has(r.symbol)} onWatch={onWatch} selected={selected === r.symbol} />)}
            </tbody>
          </table>
          {rows.length === 0 && (
            <div className="flex flex-col items-center gap-3 px-3 py-6 text-center">
              <p className="m-0 text-sm text-muted">{emptyText(group, query.trim(), activeList?.id)}</p>
              {group === "list" && activeList && activeList.id !== "held" && !query.trim() && !loading && (
                <button type="button" onClick={() => setAddFor((a) => ({ id: activeList.id, n: (a?.n ?? 0) + 1 }))}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-pos bg-pos-soft px-3 text-[13px] font-semibold text-pos-hover">
                  <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
                  Thêm cổ phiếu
                </button>
              )}
            </div>
          )}
        </div>
      </Card>
    </main>
  );
}

/** Một mức giá mua / bán (Giá k, KL k). Nhận số nguyên thủy để `memo` bỏ qua mức không đổi; ô giá nháy theo hướng giá,
 * ô KL nháy vàng khi khối lượng ở mức đó đổi. */
const Level = memo(function Level({ x, symbol, onSend, refPrice, edge = false }: {
  x: PaperBoardLevel | undefined; symbol: string; onSend: Send; refPrice: number | null; edge?: boolean;
}) {
  return <LevelCells price={x?.price ?? null} qty={x?.qty ?? null} state={x?.state ?? null} symbol={symbol}
    onSend={onSend} refPrice={refPrice} edge={edge} />;
}, (a, b) => a.x?.price === b.x?.price && a.x?.qty === b.x?.qty && a.x?.state === b.x?.state && a.symbol === b.symbol
  && a.onSend === b.onSend && a.refPrice === b.refPrice && a.edge === b.edge);

function LevelCells({ price, qty, state, symbol, onSend, refPrice, edge }: {
  price: number | null; qty: number | null; state: PaperPriceState | null; symbol: string; onSend: Send;
  refPrice: number | null; edge: boolean;
}) {
  const priceEl = useFlash<HTMLTableCellElement>(price, "price", refPrice);
  const cls = tone(state);
  return (
    <>
      <td ref={priceEl} className={cx(price == null ? CELL : "p-0 text-right whitespace-nowrap", edge && GROUP_EDGE)}>
        {price == null ? DASH : (
          <button type="button" onClick={(e) => { e.stopPropagation(); onSend(symbol, undefined, price); }}
            aria-label={`Đặt lệnh ${symbol} giá ${fmtBoardPrice(price)}`} title="Điền giá này vào form đặt lệnh"
            className={cx("w-full cursor-pointer px-1.5 py-2 text-right font-semibold hover:bg-raised hover:underline", cls)}>
            {fmtBoardPrice(price)}
          </button>
        )}
      </td>
      <FlashCell value={qty} text={qty == null ? null : fmtInt(qty)} mode="volume" className={cx(CELL, cls)} />
    </>
  );
}

/** Chữ ký của dòng để `memo` bỏ qua dòng không đổi giữa hai lần tải (rẻ: vài trăm dòng, 10 giây một lần). */
const rowSig = (r: PaperBoardRow) => JSON.stringify(r);

const BoardRow = memo(function BoardRow({ r, onSend, watched, onWatch, selected }: {
  r: PaperBoardRow; onSend: Send; watched: boolean; onWatch: (symbol: string) => void; selected: boolean;
}) {
  const cls = tone(r.price_state);
  const matchEl = useFlash<HTMLTableCellElement>(r.price, "price", r.ref);
  return (
    <tr onClick={() => onSend(r.symbol)} aria-selected={selected || undefined}
      className={cx("group cursor-pointer border-t border-line transition-colors hover:bg-raised/60", selected && "bg-pos-soft/40", r.stale && "opacity-60")}>
      {/* Cột CK cố định khi cuộn ngang: nền đặc để số bên dưới không nhìn xuyên */}
      <th scope="row" className={cx("sticky left-0 z-10 px-2.5 py-2 text-left font-normal whitespace-nowrap group-hover:bg-raised",
        selected ? "bg-pos-soft shadow-[inset_3px_0_0_var(--color-pos)]" : "bg-surface")}>
        <button type="button" onClick={(e) => { e.stopPropagation(); onWatch(r.symbol); }} aria-pressed={watched}
          aria-label={`${watched ? "Bỏ theo dõi" : "Theo dõi"} ${r.symbol}`} title={watched ? "Bỏ theo dõi" : "Thêm vào Theo dõi"}
          className="relative mr-1 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center align-middle text-faint before:absolute before:-inset-2 before:content-[''] hover:text-ref">
          <Star aria-hidden="true" className={cx("size-3.5", watched && "fill-current text-ref")} />
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); onSend(r.symbol); }}
          title={r.stale ? `${r.name ?? r.symbol} · giá phiên ${fmtDate(r.session)}` : (r.name ?? undefined)}
          className={cx("cursor-pointer font-semibold hover:underline", cls)}>
          {r.symbol}
        </button>
        {r.held && <span className="ml-1.5 rounded bg-pos-soft px-1 py-px font-sans text-[10px] font-medium text-pos-hover">Đang giữ</span>}
      </th>
      <td className={cx(CELL, "text-ceiling")}>{fmtBoardPrice(r.ceiling)}</td>
      <td className={cx(CELL, "text-floor")}>{fmtBoardPrice(r.floor)}</td>
      <td className={cx(CELL, "text-ref")}>{fmtBoardPrice(r.ref)}</td>
      <Level x={r.bid[2]} symbol={r.symbol} onSend={onSend} refPrice={r.ref} edge />
      <Level x={r.bid[1]} symbol={r.symbol} onSend={onSend} refPrice={r.ref} />
      <Level x={r.bid[0]} symbol={r.symbol} onSend={onSend} refPrice={r.ref} />
      <td ref={matchEl} className={cx(CELL, GROUP_EDGE, MATCH_BG, "font-semibold", cls)}>{fmtBoardPrice(r.price)}</td>
      <FlashCell value={r.last_qty} text={r.last_qty == null ? null : fmtInt(r.last_qty)} mode="volume" className={cx(CELL, MATCH_BG, cls)} />
      <td className={cx(CELL, MATCH_BG, cls)}>{fmtChange(r.change)}</td>
      <td className={cx(CELL, MATCH_BG, cls)}>{fmtPct2(r.change_pct)}</td>
      <Level x={r.offer[0]} symbol={r.symbol} onSend={onSend} refPrice={r.ref} edge />
      <Level x={r.offer[1]} symbol={r.symbol} onSend={onSend} refPrice={r.ref} />
      <Level x={r.offer[2]} symbol={r.symbol} onSend={onSend} refPrice={r.ref} />
      <FlashCell value={r.volume} text={fmtInt(r.volume)} mode="volume" className={cx(CELL, GROUP_EDGE, "text-fg-2")} />
      <FlashCell value={r.high} text={fmtBoardPrice(r.high)} mode="price" refPrice={r.ref} className={cx(CELL, tone(r.high_state))} />
      <FlashCell value={r.low} text={fmtBoardPrice(r.low)} mode="price" refPrice={r.ref} className={cx(CELL, tone(r.low_state))} />
      <FlashCell value={r.foreign?.buy} text={r.foreign?.buy == null ? null : fmtInt(r.foreign.buy)} mode="volume" className={cx(CELL, "text-fg-2")} />
      <FlashCell value={r.foreign?.sell} text={r.foreign?.sell == null ? null : fmtInt(r.foreign.sell)} mode="volume" className={cx(CELL, "text-fg-2")} />
      <td className={cx(CELL, "pr-2.5 text-fg-2")}>{r.foreign?.room == null ? DASH : fmtCompactShares(r.foreign.room)}</td>
    </tr>
  );
}, (a, b) => a.watched === b.watched && a.selected === b.selected && a.onSend === b.onSend && a.onWatch === b.onWatch && rowSig(a.r) === rowSig(b.r));
