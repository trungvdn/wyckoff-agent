"use client";

// Trang Đặt lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#bố-cục): bàn giao dịch vừa một màn hình gồm dải tài khoản, cột
// mã, biểu đồ, bước giá, phiếu lệnh và khay Nắm giữ / Lệnh / Quy tắc bán / Thông tin. Dưới 1081px xếp dọc, phiếu lệnh trượt lên từ
// đáy. Mọi con số do server tính (/api/paper); chọn một mã ở bất kỳ vùng nào thì các vùng khác đổi theo.
import { PanelLeft, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SessionWarning } from "@/components/contests/contestUi";
import { Modal, errMessage } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { rememberPaperTab } from "@/lib/paperTabCache";
import { cancelPaperOrder, getPaper, resetPaper, sharedPaperAccounts } from "@/lib/api";
import { fmtDate, fmtInt, fmtMoney } from "@/lib/format";
import { idleQueue, whenIdle } from "@/lib/whenIdle";
import type { PaperOrder, PaperOverview, PaperSide } from "@/lib/types";
import { usePaperAccount, usePickPaperAccount } from "./PaperAccount";
import { PaperAccountStrip } from "./PaperAccountStrip";
import { usePaperHeader, usePaperTrial } from "./PaperHeader";
import { usePaperSymbolRequest, usePaperTabActivated, usePaperTabActive } from "./PaperTabShell";
import { PaperChartPane } from "./PaperChartPane";
import { DepthColumn, DepthProvider, useDepthStatus } from "./PaperDepth";
import { PaperDock, type DockSize, type DockTab } from "./PaperDock";
import { PaperRuleDialog, preloadPaperDialogs } from "./lazyDialogs";
import { createDraftStore } from "./orderDraft";
import { PaperTicket, type TicketAccount } from "./PaperTicket";
import { PaperWatchPanel } from "./PaperWatchPanel";
import { createQuoteStore } from "./shownQuote";
import { useLiveFills } from "./useLiveFills";

const DEFAULT_SYMBOL = "HPG";

/** Dưới mốc `wide` (1081px): bố cục điện thoại, phiếu lệnh là bảng trượt. */
const PHONE = "(width < 1081px)";
function subscribePhone(f: () => void) {
  const q = window.matchMedia(PHONE);
  q.addEventListener("change", f);
  return () => q.removeEventListener("change", f);
}
const phoneSnapshot = () => window.matchMedia(PHONE).matches;

type PhoneTab = "chart" | "depth" | "tray";
const PHONE_TABS: [PhoneTab, string][] = [["chart", "Biểu đồ"], ["depth", "Bước giá"], ["tray", "Danh mục"]];

/** Khóa cache của tài khoản: "" là tập luyện. */
const accKey = (a: string | null) => a ?? "";

/** `latest`: số mới cho tài khoản đang xem do PaperTabShell tải sau khi đã hiện bản cache (không dựng lại trang). */
export function PaperOverviewView({ initial, latest = null, initialSymbol = null, initialPrice = null, initialRule = false }: {
  initial: PaperOverview; latest?: PaperOverview | null;
  /** Mã chọn sẵn từ `?ma=` (mở từ Bảng giá rồi tải lại trang) */
  initialSymbol?: string | null;
  initialPrice?: number | null;
  /** `&quy-tac=1` (nút + Thiết lập ở trang Hôm nay): mở sẵn hộp thêm quy tắc bán cho `initialSymbol` */
  initialRule?: boolean;
}) {
  const account = usePaperAccount();
  // Đổi tài khoản (#86) không dựng lại trang: giữ số liệu đang hiện (`shown` là tài khoản của nó), làm mờ KPI và Danh mục
  // tới khi tài khoản mới về. Cache theo tài khoản sống cùng trang; có trong cache thì đổi ngay rồi tải lại ngầm.
  // Bản dùng khi quay lại tab nằm ở module lib/paperTabCache.ts (đăng nhập, đăng xuất tải lại toàn trang nên không lẫn người).
  const [view, setView] = useState({ data: initial, shown: account });
  const data = view.data;
  const switching = view.shown !== account;
  const [error, setError] = useState<string | null>(null);
  const [cache] = useState(() => new Map<string, PaperOverview>([[accKey(account), initial]]));
  // Bản cho loading.tsx khi quay lại tab này (lib/paperTabCache.ts); chỉ ghi khi số đang hiện đúng tài khoản trên URL
  useEffect(() => { if (!switching) rememberPaperTab("overview", view.shown, view.data); }, [view, switching]);
  const inflight = useRef(new Map<string, Promise<PaperOverview>>());
  const fetchAccount = useCallback((a: string | null) => {
    const k = accKey(a);
    let p = inflight.current.get(k);
    if (!p) {
      p = getPaper(undefined, a).then((d) => { cache.set(k, d); return d; })
        .finally(() => inflight.current.delete(k));
      inflight.current.set(k, p);
    }
    return p;
  }, [cache]);
  // Số liệu về muộn của tài khoản đã rời (tải lại, hỏi lại khi khớp) chỉ vào cache, không đè tài khoản đang xem
  const current = useRef(account);
  useEffect(() => { current.current = account; }, [account]);
  const show = useCallback((a: string | null, d: PaperOverview) => {
    cache.set(accKey(a), d);
    if (current.current === a) setView({ data: d, shown: a });
  }, [cache]);
  const setData = useCallback((d: PaperOverview) => show(account, d), [show, account]);
  useEffect(() => { if (latest) show(current.current, latest); }, [latest, show]);
  // Đổi tài khoản: có cache thì hiện ngay (cùng lượt vẽ, không nháy)
  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {
    setPrevAccount(account);
    const hit = cache.get(accKey(account));
    if (hit) setView({ data: hit, shown: account });
  }
  // Tải tài khoản đang chọn (lần đầu đã có `initial` từ server); cache cũ cũng tải lại cho mới
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    let alive = true;
    fetchAccount(account).then((d) => { if (alive) show(account, d); })
      .catch((err: unknown) => { if (alive) setError(errMessage(err, "Không tải được tài khoản.").message); });
    return () => { alive = false; };
  }, [account, fetchAccount, show]);
  // Tải trước các tài khoản còn lại trong ô chọn để lần đổi sau tức thì
  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    sharedPaperAccounts().then((r) => {
      if (alive) stop = idleQueue([null, ...r.accounts.map((o) => o.code)].map((a) => () => (cache.has(accKey(a)) ? undefined : fetchAccount(a))));
    }).catch(() => undefined);
    return () => { alive = false; stop?.(); };
  }, [cache, fetchAccount]);
  // Mã do Bảng giá gửi sang (bấm dòng hoặc nút Mua / Bán): đổi biểu đồ, form lệnh, chuyển khung về Đặt lệnh, chọn chiều
  const boardReq = usePaperSymbolRequest();
  const [sheet, setSheet] = useState(boardReq?.side != null);   // bấm Mua / Bán ở Bảng giá trên điện thoại: mở luôn phiếu
  const [symbol, setSymbol] = useState(boardReq?.symbol ?? initialSymbol ?? initial.positions[0]?.symbol ?? initial.orders[0]?.symbol ?? DEFAULT_SYMBOL);
  const [sideReq, setSideReq] = useState(boardReq?.side ? { side: boardReq.side, n: boardReq.n } : null);
  // Giá bấm ở khung Bước giá (#89) hoặc ô giá bên mua / bán của Bảng giá: điền vào ô Giá của form
  const [pick, setPick] = useState<{ price: number; quantity?: number | null; n: number } | null>(() => {
    const price = boardReq ? boardReq.price : initialPrice;
    return price != null ? { price, quantity: boardReq?.quantity, n: 1 } : null;
  });
  const [prevBoardReq, setPrevBoardReq] = useState(boardReq?.n ?? 0);
  if (boardReq && boardReq.n !== prevBoardReq) {
    setPrevBoardReq(boardReq.n);
    setSymbol(boardReq.symbol);
    if (boardReq.side) { const side = boardReq.side; setSideReq((q) => ({ side, n: (q?.n ?? 0) + 1 })); setSheet(true); }
    const price = boardReq.price;
    if (price != null) setPick((p) => ({ price, quantity: boardReq.quantity, n: (p?.n ?? 0) + 1 }));
  }
  // Bố cục: cột mã, khay dưới; điện thoại có tab và phiếu trượt (`sheet` chỉ có tác dụng dưới 1081px)
  const phone = useSyncExternalStore(subscribePhone, phoneSnapshot, () => false);
  const trial = usePaperTrial();
  const [draft] = useState(createDraftStore);
  const [quote] = useState(createQuoteStore);
  const [watch, setWatch] = useState(true);
  const [tray, setTray] = useState<DockTab>("positions");
  const [traySize, setTraySize] = useState<DockSize>("mid");
  const [phoneTab, setPhoneTab] = useState<PhoneTab>("chart");
  // Bấm nhãn Chốt lãi / Chốt lỗ ở Danh mục: chọn mã, form lệnh chiều Bán, mở khối Quy tắc bán; `n` tăng mỗi lần bấm
  const [sellReq, setSellReq] = useState(0);
  const openSell = useCallback((s: string) => {
    setSymbol(s);
    setSellReq((n) => n + 1);
    setSheet(true);
  }, []);
  // Hàm giao cho thẻ Đặt lệnh giữ nguyên giữa các lần tải lại tài khoản, để form và các tab (`memo`) không vẽ lại theo giá
  const pickPrice = useCallback((price: number) => { setPick((p) => ({ price, n: (p?.n ?? 0) + 1 })); setSheet(true); }, []);
  const setSide = useCallback((side: PaperSide) => setSideReq((r) => ({ side, n: (r?.n ?? 0) + 1 })), []);
  const sellSide = useCallback((s: string) => { setSymbol(s); setSide("sell"); setSheet(true); }, [setSide]);
  const [busy, setBusy] = useState<number | null>(null);
  const [resetting, setResetting] = useState(false);
  // Hộp thêm quy tắc bán mở từ Danh mục hoặc dòng báo khớp Mua; `rulesTick` tăng sau khi lưu để thanh Quy tắc bán tải lại
  const [ruleFor, setRuleFor] = useState<string | null>(initialRule ? initialSymbol : null);
  const [rulesTick, setRulesTick] = useState(0);
  const [tick, setTick] = useState(0);
  // Tab Đặt lệnh đang hiện: ẩn (đang ở Bảng giá, Tài sản...) thì tạm dừng hỏi giá, bước giá, tài khoản; quay lại hỏi ngay
  const active = usePaperTabActive("overview");

  const reload = useCallback(() => {
    getPaper(undefined, account).then(setData).catch((err: unknown) => setError(errMessage(err, "Không tải lại được tài khoản.").message));
    setTick((t) => t + 1);
  }, [account, setData]);
  // Khớp trong phiên (#85 giai đoạn 2): hỏi lại mỗi 3 giây khi còn lệnh chờ; có lệnh khớp thêm thì vẽ lại dấu khớp
  const applyLive = useCallback((next: PaperOverview, filled: boolean) => {
    setData(next);
    if (filled) setTick((t) => t + 1);
  }, [setData]);
  // Đang đổi tài khoản thì không hỏi lại: so lệnh của tài khoản cũ với tài khoản mới sẽ báo khớp sai
  const { notices, check } = useLiveFills(data, applyLive, account, switching || !active);
  const rulesChanged = useCallback(() => { setRulesTick((n) => n + 1); reload(); }, [reload]);
  const pickAccount = usePickPaperAccount();
  const openReset = useCallback(() => setResetting(true), []);
  // Tab giữ sống (PaperTabShell): quay lại Đặt lệnh thì tải lại tài khoản và biểu đồ
  // (qua `check` để lệnh khớp trong lúc ở tab khác vẫn được báo; đang đổi tài khoản thì không so lệnh hai tài khoản)
  usePaperTabActivated("overview", () => {
    if (switching) { reload(); return; }
    // Có lệnh khớp thêm thì `applyLive` đã tăng `tick`: không tăng lần nữa để biểu đồ chỉ tải một lần
    check().then((filled) => { if (!filled) setTick((t) => t + 1); }).catch((err: unknown) => {
      setError(errMessage(err, "Không tải lại được tài khoản.").message);
      setTick((t) => t + 1);
    });
  });
  usePaperHeader(data.contest ? data.contest.name : null);

  // Hộp sửa lệnh, thêm quy tắc bán: tải gói JS lúc trang rảnh để bấm là mở ngay
  useEffect(() => whenIdle(() => { preloadPaperDialogs().catch(() => undefined); }), []);

  const held = data.positions.map((p) => p.symbol).join(",");

  // Trả về thông báo lỗi (null khi đã hủy) để hộp xác nhận của danh sách hiện ngay tại chỗ
  const cancel = useCallback(async (o: PaperOrder): Promise<string | null> => {
    setBusy(o.id);
    setError(null);
    try {
      await cancelPaperOrder(o.id);
      reload();
      return null;
    } catch (err) {
      return errMessage(err, "Không hủy được lệnh.").message;
    } finally {
      setBusy(null);
    }
  }, [reload]);

  const cancelAll = useCallback(async (list: PaperOrder[]): Promise<string | null> => {
    setError(null);
    let failed = 0;
    let message = "";
    for (const o of list) {
      try {
        await cancelPaperOrder(o.id);
      } catch (err) {
        failed += 1;
        message = errMessage(err, "Không hủy được lệnh.").message;
      }
    }
    reload();
    return failed ? `Còn ${failed}/${list.length} lệnh chưa hủy được: ${message}` : null;
  }, [reload]);

  async function doReset() {
    setError(null);
    try {
      await resetPaper();
      setResetting(false);
      reload();
    } catch (err) {
      setResetting(false);
      setError(errMessage(err, "Không đặt lại được vốn.").message);
    }
  }

  const d = data;
  // Phần tài khoản form Đặt lệnh cần (sức mua, Margin, cổ phiếu khả dụng, phí): giữ nguyên tham chiếu khi nội dung không
  // đổi, nên giá danh mục nhảy 3 giây một lần không vẽ lại form đang nhập. Số do server tính, ở đây chỉ chọn trường
  const ticketSig = JSON.stringify({
    available_cash: d.available_cash, live_matching: d.live_matching, config: d.config, margin: { allowed: d.margin.allowed, power_marginable: d.margin.power_marginable },
    positions: d.positions.map((p) => ({ symbol: p.symbol, available: p.available, pending: p.pending })),
  } satisfies TicketAccount);
  const ticketAccount = useMemo(() => JSON.parse(ticketSig) as TicketAccount, [ticketSig]);
  // Bán hết (KL = 0) thì mã rời khỏi danh mục; lãi lỗ đã chốt vẫn xem ở tab Lịch sử và Tài sản
  const positions = useMemo(() => d.positions.filter((p) => p.quantity > 0), [d.positions]);
  const closed = !!d.account.closed_at;
  const depthStatus = useDepthStatus(!closed);
  const deskRef = useRef<HTMLElement>(null);

  // Trang có gì phía trên (hàng chơi thử, thông báo): đo khoảng cách để bàn giao dịch vẫn vừa phần màn hình còn lại
  useLayoutEffect(() => {
    const el = deskRef.current;
    if (!el || !active || phone) return;
    const measure = () => el.style.setProperty("--desk-top", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active, phone]);

  // Phím tắt: M, B đổi chiều lệnh; / vào ô tìm mã của trang (chặn trước hộp Tìm mã nhanh chung). Không chạy khi đang gõ chữ,
  // đang mở hộp thoại hay ở tab khác
  useEffect(() => {
    if (!active || phone) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || t?.closest("input:not([type=range]), textarea, select, [contenteditable]") || document.querySelector("dialog:modal")) return;
      const k = e.key.toLowerCase();
      if (k === "/") {
        const box = [...document.querySelectorAll<HTMLInputElement>("[data-desk-search] input")].find((x) => x.offsetParent != null);
        if (!box) return;
        e.preventDefault();
        e.stopPropagation();
        box.focus();
      } else if ((k === "m" || k === "b") && !closed) {
        e.preventDefault();
        setSide(k === "m" ? "buy" : "sell");
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, phone, closed, setSide]);

  // Phiếu trượt trên điện thoại: Esc đóng, con trỏ vào phiếu lúc mở và về nút đã bấm lúc đóng, khóa cuộn trang phía sau
  const sheetOpen = phone && sheet && active;
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeSheet = useCallback(() => setSheet(false), []);
  useEffect(() => {
    if (!sheetOpen) return;
    const back = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) setSheet(false); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      back?.focus();
    };
  }, [sheetOpen]);

  const pane = "min-h-0 min-w-0 bg-surface";
  const phoneTabs = (
    <div role="tablist" aria-label="Khu vực" className="flex h-11 flex-none border-b border-line wide:hidden">
      {PHONE_TABS.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={phoneTab === k} onClick={() => setPhoneTab(k)}
          className={cx("flex-1 cursor-pointer border-b-2 text-sm transition-colors", phoneTab === k ? "border-pos font-semibold text-fg" : "border-transparent font-medium text-muted")}>
          {label}
        </button>
      ))}
    </div>
  );
  const watchToggle = (
    <button type="button" aria-pressed={watch} aria-label={watch ? "Ẩn cột mã" : "Hiện cột mã"} title={watch ? "Ẩn cột mã" : "Hiện cột mã"} onClick={() => setWatch((x) => !x)}
      className="mr-1 hidden size-7 flex-none cursor-pointer place-items-center rounded text-muted transition-colors hover:bg-raised hover:text-fg min-[1360px]:grid">
      <PanelLeft aria-hidden="true" className="size-4" />
    </button>
  );
  return (
    <main ref={deskRef} className="desk" data-flush={!trial}>
      {/* Thông báo của trang: hàng riêng phía trên lưới, có thì lưới thấp bớt chứ không đẩy nút Đặt lệnh khỏi màn hình */}
      {(error || d.contest) && (
        <div className="flex flex-none flex-col bg-bg [&>*]:rounded-none [&>*]:border-x-0">
          {error && (
            <p role="alert" className="m-0 flex items-center justify-between gap-3 border-b border-neg/40 bg-neg-soft px-4 py-1.5 text-[13px] text-neg">
              {error}
              <button type="button" aria-label="Đóng thông báo lỗi" onClick={() => setError(null)} className="grid size-7 flex-none cursor-pointer place-items-center rounded hover:bg-neg/15"><X aria-hidden="true" className="size-4" /></button>
            </p>
          )}
          {/* Tài khoản giải chưa tới ngày thi đấu: server chưa nhận lệnh trước phiên đầu */}
          {d.contest && !d.contest.closed && d.contest.status === "upcoming" && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-ref/30 bg-ref/10 px-4 py-1.5 text-[13px]">
              <p className="m-0 min-w-0 text-fg-2">
                <span className="font-semibold text-ref">{d.contest.name}</span> chưa bắt đầu, nhận lệnh từ phiên{" "}
                <span className="font-mono text-fg tabular-nums">{fmtDate(d.contest.start_day)}</span>. Vốn cấp{" "}
                <span className="font-mono text-fg tabular-nums">{fmtMoney(d.contest.capital)}</span>.
              </p>
              <button type="button" onClick={() => pickAccount(null)}
                className="h-7 flex-none cursor-pointer rounded-md border border-ref/40 px-3 text-xs font-semibold text-ref transition-colors hover:bg-ref/15">
                Chuyển về Tập luyện
              </button>
            </div>
          )}
          {/* Tài khoản giải sắp hết phiên mà chưa đủ phiên có lệnh khớp */}
          {d.contest && !d.contest.closed && <SessionWarning w={d.contest.warning} />}
        </div>
      )}
      <DepthProvider symbol={symbol} on={!closed} status={depthStatus} paused={!active}>
        <div className="desk-grid" data-watch={watch ? "on" : "off"} data-tray={traySize}>
          <div className={pane} style={{ gridArea: "acct" }} inert={sheetOpen}>
            <PaperAccountStrip d={d} account={view.shown} dim={switching} trial={trial} onReset={d.contest ? null : openReset} />
          </div>
          {/* z-10: gợi ý mã rộng hơn cột, xổ đè sang biểu đồ */}
          <div className={cx(pane, "relative z-10 hidden", watch && "min-[1360px]:block")} style={{ gridArea: "watch" }}>
            <PaperWatchPanel account={account} symbol={symbol} onPick={setSymbol} active={active && watch} quote={quote} />
          </div>
          <div className={pane} style={{ gridArea: "chart" }} inert={sheetOpen}>
            <PaperChartPane symbol={symbol} account={account} held={held} switching={switching} refresh={tick} active={active} live={!closed && depthStatus.enabled} draft={draft} quote={quote}
              marginAllowed={d.margin.allowed} tabs={phoneTabs} leading={watchToggle} hiddenOnPhone={phoneTab !== "chart"} onSelect={setSymbol} />
          </div>
          <div className={cx(pane, phoneTab !== "depth" && "max-wide:hidden")} style={{ gridArea: "depth" }} inert={sheetOpen}>
            <DepthColumn symbol={symbol} live={depthStatus.enabled} on={!closed} status={depthStatus} onPick={pickPrice} />
          </div>
          <div className={cx(pane, phoneTab !== "tray" && "max-wide:hidden")} style={{ gridArea: "tray" }} inert={sheetOpen}>
            <PaperDock symbol={symbol} account={account} positions={positions} orders={d.orders} tab={tray} onTab={setTray} size={traySize} onSize={setTraySize}
              dim={switching} busy={busy} rulesVersion={rulesTick + tick} onSymbol={setSymbol} onSelect={setSymbol}
              onSell={openSell} onSellSide={sellSide} onRule={setRuleFor} onCancel={cancel} onCancelAll={cancelAll} onReload={reload} onRulesChanged={rulesChanged} />
          </div>
          {sheetOpen && <div aria-hidden="true" onClick={closeSheet} className="fixed inset-0 z-40 bg-black/60" />}
          <div ref={sheetRef} style={{ gridArea: "ticket" }}
            {...(phone ? { role: "dialog", "aria-modal": sheetOpen, "aria-label": "Phiếu đặt lệnh", tabIndex: -1 } : {})}
            className={cx(pane, "outline-none max-wide:fixed max-wide:inset-x-0 max-wide:bottom-0 max-wide:z-40 max-wide:h-[min(92dvh,820px)] max-wide:overflow-hidden max-wide:rounded-t-2xl max-wide:border-t max-wide:border-line-strong max-wide:shadow-2xl",
              sheetOpen ? "motion-safe:max-wide:animate-sheet-up" : "max-wide:hidden")}>
            {closed ? (
              <p className="m-0 p-4 text-sm text-muted">Giải đã kết thúc, tài khoản giải chỉ còn xem. Cổ phiếu chưa bán tính theo giá đóng cửa phiên cuối.</p>
            ) : (
              <PaperTicket symbol={symbol} onSymbol={setSymbol} account={ticketAccount} onPlaced={reload} draft={draft} pick={pick} sellRequest={sellReq}
                sideRequest={sideReq} rulesVersion={rulesTick} onClose={closeSheet} />
            )}
          </div>
        </div>
      </DepthProvider>
      {/* Điện thoại: hai nút luôn ở đáy màn hình; chỉ có khi tab này đang mở */}
      {active && !closed && (
        <div data-desk-bar="" inert={sheetOpen} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 gap-2.5 border-t border-line bg-surface px-3 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] wide:hidden">
          {(["sell", "buy"] as const).map((s) => (
            <button key={s} type="button" onClick={() => { setSide(s); setSheet(true); }}
              className={cx("h-12 cursor-pointer rounded-lg text-[15px] font-semibold", s === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg")}>
              {s === "buy" ? "Mua" : "Bán"} {symbol}
            </button>
          ))}
        </div>
      )}
      {/* Lệnh vừa khớp: nổi ở góc dưới trái, không đẩy bố cục */}
      <div role="status" aria-live="polite" className={cx("fixed bottom-4 left-4 z-40 flex w-[min(26rem,calc(100vw-2rem))] flex-col gap-1.5 max-wide:bottom-[84px]", notices.length === 0 && "hidden")}>
        {notices.map((n) => {
          const noRules = n.side === "buy" && d.positions.some((p) => p.symbol === n.symbol && p.quantity > 0 && p.rule_count === 0);
          return (
            <p key={n.key} className="m-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg border border-line-strong border-l-[3px] border-l-pos bg-raised px-3 py-2.5 text-sm text-fg shadow-xl">
              <span className="min-w-0">{n.text}</span>
              {noRules && (
                <button type="button" onClick={() => setRuleFor(n.symbol)}
                  className="h-7 flex-none cursor-pointer rounded border border-pos px-2.5 text-xs font-semibold text-pos hover:bg-pos hover:text-on-pos">
                  Đặt quy tắc bán {n.symbol}
                </button>
              )}
            </p>
          );
        })}
      </div>
      {resetting && (
        <Modal label="Đặt lại vốn tài khoản giả lập" onClose={() => setResetting(false)}>
          <p className="m-0">
            Hủy mọi lệnh chờ, bỏ danh mục và cấp lại {fmtMoney(d.config.capital_vnd)} tiền ảo. Lịch sử của tài khoản cũ vẫn được lưu. Đã đặt lại {fmtInt(d.resets)} lần.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setResetting(false)}>Quay lại</Button>
            <Button onClick={doReset}>Đặt lại vốn</Button>
          </div>
        </Modal>
      )}
      {ruleFor && (
        <PaperRuleDialog symbol={ruleFor} onClose={() => setRuleFor(null)}
          onSaved={() => { setRuleFor(null); setRulesTick((n) => n + 1); reload(); }} />
      )}
    </main>
  );
}
