"use client";

// Tab Tổng quan của Đầu tư giả lập (#85): thẻ tài sản, danh mục, biểu đồ của mã đang chọn, form lệnh, lệnh trong ngày.
// Mọi con số do server tính (/api/paper); bấm một dòng danh mục hay lệnh thì đổi mã của biểu đồ và form.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SessionWarning } from "@/components/contests/contestUi";
import { Modal, errMessage } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { rememberPaperTab } from "@/lib/paperTabCache";
import { cancelPaperOrder, getPaper, resetPaper, sharedPaperAccounts } from "@/lib/api";
import { fmtDate, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { smoothScrollTo } from "@/lib/scroll";
import { idleQueue, whenIdle } from "@/lib/whenIdle";
import type { PaperOrder, PaperOverview } from "@/lib/types";
import { Term } from "./glossary";
import { pnlTone as tone, sessionNote } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { usePaperHeader, usePaperMetricsSlot } from "./PaperHeader";
import { usePaperSymbolRequest, usePaperTabActivated, usePaperTabActive } from "./PaperTabShell";
import { PaperChartPane } from "./PaperChartPane";
import { PaperTradeCard } from "./PaperDepth";
import { MarginStatus, marginHelp } from "./MarginGauge";
import { HelpTip } from "@/components/ui/HelpTip";
import { PaperRuleDialog, preloadPaperDialogs } from "./lazyDialogs";
import { OrderRows } from "./OrderRows";
import { PositionsTable } from "./PositionsTable";
import { usePickPaperAccount } from "./PaperAccount";
import { PaperTicket, type TicketAccount } from "./PaperTicket";
import { useLiveFills } from "./useLiveFills";

const DEFAULT_SYMBOL = "HPG";

/** Một số liệu ở hàng cạnh tiêu đề (như Net Liquidity, Buying Power của IBKR): nhãn nhỏ, số lớn, một dòng phụ cách số
 *  4px, chữ sáng hơn nhãn để dễ đọc. Cao cố định 64px (khớp chỗ giữ sẵn ở PaperTabs) để không nhảy bố cục. Từ lg các
 *  cụm cách nhau bằng vạch dọc mờ (divide-x ở hàng chứa) và lề ngang 20px. */
function Stat({ label, value, sub, tone, subTone, help }: {
  label: string; value: string; sub?: React.ReactNode; tone?: string; subTone?: string; help?: React.ReactNode;
}) {
  return (
    <div className="flex h-16 min-w-0 flex-col justify-center lg:px-5 lg:first:pl-0 lg:last:pr-0">
      <span className="flex items-center gap-1 text-xs whitespace-nowrap text-muted">{label}{help}</span>
      <span className={cx("mt-0.5 font-mono text-lg leading-tight font-semibold tabular-nums whitespace-nowrap sm:text-xl", tone ?? "text-fg")}>{value}</span>
      <span className={cx("mt-1 block truncate text-xs leading-4", subTone ?? "text-fg-2")}>{sub}</span>
    </div>
  );
}

/** Số lượng nhỏ cạnh nhãn tab. */
function Count({ n }: { n: number }) {
  return <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-sunken px-1 font-mono text-xs text-muted tabular-nums"><span className="sr-only">(</span>{n}<span className="sr-only">)</span></span>;
}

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
  const [symbol, setSymbol] = useState(boardReq?.symbol ?? initialSymbol ?? initial.positions[0]?.symbol ?? initial.orders[0]?.symbol ?? DEFAULT_SYMBOL);
  const [sideReq, setSideReq] = useState(boardReq?.side ? { side: boardReq.side, n: boardReq.n } : null);
  // Giá bấm ở khung Bước giá (#89) hoặc ô giá bên mua / bán của Bảng giá: điền vào ô Giá của form
  const [pick, setPick] = useState<{ price: number; n: number } | null>(() => {
    const price = boardReq ? boardReq.price : initialPrice;
    return price != null ? { price, n: 1 } : null;
  });
  const [prevBoardReq, setPrevBoardReq] = useState(boardReq?.n ?? 0);
  if (boardReq && boardReq.n !== prevBoardReq) {
    setPrevBoardReq(boardReq.n);
    setSymbol(boardReq.symbol);
    if (boardReq.side) setSideReq({ side: boardReq.side, n: boardReq.n });
    const price = boardReq.price;
    if (price != null) setPick((p) => ({ price, n: (p?.n ?? 0) + 1 }));
  }
  // Bấm nhãn Chốt lãi / Chốt lỗ ở Danh mục: chọn mã, form lệnh chiều Bán, mở khối Quy tắc bán; `n` tăng mỗi lần bấm
  const [sellReq, setSellReq] = useState(0);
  const openSell = useCallback((s: string) => {
    setSymbol(s);
    setSellReq((n) => n + 1);
  }, []);
  // Hàm giao cho thẻ Đặt lệnh giữ nguyên giữa các lần tải lại tài khoản, để form và các tab (`memo`) không vẽ lại theo giá
  const pickPrice = useCallback((price: number) => setPick((p) => ({ price, n: (p?.n ?? 0) + 1 })), []);
  const sellFromRules = useCallback((s: string) => { setSymbol(s); setSideReq({ side: "sell", n: Date.now() }); }, []);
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
  // Hàng đầu trang (PaperHeader): tiêu đề, lời giải thích cách khớp ở (?), nút Đặt lại vốn (không có với tài khoản giải)
  const openReset = useCallback(() => setResetting(true), []);
  // Tab giữ sống (PaperTabShell): quay lại Tổng quan thì tải lại tài khoản và biểu đồ. Nút Đặt lại vốn ở tab khác do
  // PaperHeader giữ chỗ và ẩn
  // (qua `check` để lệnh khớp trong lúc ở tab khác vẫn được báo; đang đổi tài khoản thì không so lệnh hai tài khoản)
  usePaperTabActivated("overview", () => {
    if (switching) { reload(); return; }
    // Có lệnh khớp thêm thì `applyLive` đã tăng `tick`: không tăng lần nữa để biểu đồ chỉ tải một lần
    check().then((filled) => { if (!filled) setTick((t) => t + 1); }).catch((err: unknown) => {
      setError(errMessage(err, "Không tải lại được tài khoản.").message);
      setTick((t) => t + 1);
    });
  });
  usePaperHeader(
    data.contest ? data.contest.name : null,
    `${data.live_matching
      ? "Tiền ảo, lệnh LO khớp ngay trong phiên theo từng lệnh khớp thật từ lúc đặt; ATO, ATC khớp sau phiên."
      : "Tiền ảo, khớp sau phiên theo giá khớp thật từng phút từ lúc đặt lệnh."} Cổ phiếu và tiền bán về lúc ${data.config.settle_time} ngày T+${data.config.settle_days}.`,
    data.contest ? null : openReset,
  );

  // Hộp sửa lệnh, thêm quy tắc bán: tải gói JS lúc trang rảnh để bấm là mở ngay
  useEffect(() => whenIdle(() => { preloadPaperDialogs().catch(() => undefined); }), []);

  const held = data.positions.map((p) => p.symbol).join(",");

  // Bấm dòng Danh mục: đổi mã; chỉ cuộn mượt tới khung Biểu đồ khi mép trên của nó đã khuất phía trên màn hình,
  // biểu đồ đang trong tầm nhìn thì giữ nguyên vị trí cuộn (không nhích trang mỗi lần đổi mã)
  const chartBox = useRef<HTMLDivElement>(null);
  const selectFromPortfolio = useCallback((s: string) => {
    setSymbol(s);
    const el = chartBox.current;
    if (el && el.getBoundingClientRect().top < 0) smoothScrollTo(el);
  }, []);

  // Trả về thông báo lỗi (null khi đã hủy) để hộp xác nhận của danh sách hiện ngay tại chỗ
  async function cancel(o: PaperOrder): Promise<string | null> {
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
  }

  async function cancelAll(list: PaperOrder[]): Promise<string | null> {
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
  }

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
    available_cash: d.available_cash, config: d.config, margin: { allowed: d.margin.allowed, power_marginable: d.margin.power_marginable },
    positions: d.positions.map((p) => ({ symbol: p.symbol, available: p.available, pending: p.pending })),
  } satisfies TicketAccount);
  const ticketAccount = useMemo(() => JSON.parse(ticketSig) as TicketAccount, [ticketSig]);
  const metricsSlot = usePaperMetricsSlot();
  // Bán hết (KL = 0) thì mã rời khỏi danh mục; lãi lỗ đã chốt vẫn xem ở tab Lịch sử và Tài sản
  const held_positions = d.positions.filter((p) => p.quantity > 0);
  const margin = d.margin.allowed;
  const [bottomTab, setBottomTab] = useState<"positions" | "pending" | "filled">("positions");
  const pendingOrders = d.orders.filter((o) => o.status === "pending" && !o.canceled_at);
  const filledOrders = d.orders.filter((o) => o.filled > 0);
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
      <div role="status" aria-live="polite" className={cx("flex flex-col gap-1.5", notices.length === 0 && "hidden")}>
        {notices.map((n) => {
          const noRules = n.side === "buy" && d.positions.some((p) => p.symbol === n.symbol && p.quantity > 0 && p.rule_count === 0);
          return (
            <p key={n.key} className="m-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md bg-pos-soft px-3 py-2 text-sm text-pos">
              <span className="min-w-0">{n.text}</span>
              {noRules && (
                <button type="button" onClick={() => setRuleFor(n.symbol)}
                  className="flex-none cursor-pointer rounded border border-pos px-2 py-0.5 text-xs font-semibold text-pos hover:bg-pos hover:text-bg">
                  Đặt quy tắc bán {n.symbol}
                </button>
              )}
            </p>
          );
        })}
      </div>
      {/* Tài khoản giải chưa tới ngày thi đấu: server chưa nhận lệnh trước phiên đầu, báo ngay trên hàng KPI */}
      {d.contest && !d.contest.closed && d.contest.status === "upcoming" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-ref/30 bg-ref/10 px-4 py-2.5 text-sm">
          <p className="m-0 min-w-0 text-fg-2">
            <span className="font-semibold text-ref">{d.contest.name}</span> chưa bắt đầu — cổng đặt lệnh sẽ mở từ phiên{" "}
            <span className="font-mono text-fg tabular-nums">{fmtDate(d.contest.start_day)}</span> (vốn cấp:{" "}
            <span className="font-mono text-fg tabular-nums">{fmtMoney(d.contest.capital)}</span>).
          </p>
          <button type="button" onClick={() => pickAccount(null)}
            className="flex-none cursor-pointer rounded-md border border-ref/40 px-3 py-1 text-xs font-semibold text-ref transition-colors hover:bg-ref/15">
            Chuyển về Tập luyện
          </button>
        </div>
      )}
      {/* Tài khoản giải sắp hết phiên mà chưa đủ phiên có lệnh khớp: nhắc ngay trên hàng KPI; đủ rồi thì không có gì */}
      {d.contest && !d.contest.closed && <SessionWarning w={d.contest.warning} />}
      {/* 4 số liệu vận hành nhanh, đưa lên cạnh tiêu đề tab (PaperTabs) như hàng Net Liquidity của IBKR: Tài sản ròng
          (kèm lãi lỗ so với vốn), Lãi lỗ trong phiên, Sức mua (kèm chờ về), Giá trị cổ phiếu (kèm dư nợ và trạng thái ký
          quỹ; tài khoản giải không dùng Margin). Chỉ gửi lên khi tab này đang mở (các tab cùng sống) */}
      {metricsSlot && active && createPortal(
      <div aria-busy={switching} className={cx("grid grid-cols-2 gap-x-6 gap-y-3 transition-opacity duration-150 lg:flex lg:gap-x-0 lg:divide-x lg:divide-line",
        switching && "opacity-60")}>
        <Stat label="Tài sản ròng" value={fmtMoney(d.total)}
          sub={<>So với vốn <span className={cx("font-mono tabular-nums whitespace-nowrap", tone(d.pnl_vnd))}>{fmtMoney(d.pnl_vnd, true)} · {fmtPct2(d.pnl_pct)}</span></>}
          help={<HelpTip icon term="Tài sản ròng" className="[&_svg]:size-3.5">Tiền mặt + giá trị cổ phiếu theo giá mới nhất − dư nợ Margin. Lãi/lỗ so với vốn ban đầu {fmtMoney(d.capital)}.</HelpTip>} />
        <Stat label="Lãi lỗ trong phiên" value={fmtMoney(d.day_pnl_vnd, true)} tone={tone(d.day_pnl_vnd)} subTone={tone(d.day_pnl_vnd)}
          sub={d.day_session ? [d.day_pnl_pct == null ? null : fmtPct2(d.day_pnl_pct), sessionNote(d.day_session, d.as_of)].filter(Boolean).join(" · ") : undefined}
          help={<Term k="dayPnl" />} />
        <Stat label="Sức mua" value={fmtMoney(d.available_cash)}
          sub={<span title="Chờ về đã tính vào sức mua">Chờ về <span className="font-mono text-fg tabular-nums">{fmtMoney(d.pending_cash)}</span> · Rút được <span className="font-mono text-fg tabular-nums">{fmtMoney(d.withdrawable_cash)}</span></span>}
          help={<Term k="lock" />} />
        <Stat label="Giá trị cổ phiếu" value={fmtMoney(d.stock_value)}
          sub={margin ? <MarginStatus m={d.margin} /> : "Tài khoản giải không dùng Margin"}
          help={margin ? <HelpTip icon term="Ký quỹ (Margin)" align="right" className="[&_svg]:size-3.5">{marginHelp(d.margin)}</HelpTip> : undefined} />
      </div>, metricsSlot)}
      {/* Bố cục hai cột và hàng tab Giao dịch / Khớp lệnh / Thông tin ở PaperTradeCard: cột trái (tab Giao dịch) là biểu
          đồ và danh mục, cột phải là khung Mua / Bán */}
      <PaperTradeCard symbol={symbol} account={account} onSymbol={setSymbol} live={!d.account.closed_at} focusOrder={sellReq + prevBoardReq}
        rulesVersion={rulesTick + tick} onRulesChanged={rulesChanged} onSell={sellFromRules} onPick={pickPrice} active={active}
        main={<>
          <div ref={chartBox} className="scroll-mt-4">
            <PaperChartPane symbol={symbol} account={account} held={held} switching={switching} refresh={tick} active={active} onSelect={setSymbol} />
          </div>
          {/* Danh mục và lệnh trong ngày: ba tab trong một thẻ (UnderlineTabs kiểu nút); số lượng ngay trên nhãn tab */}
          <Card aria-label="Danh mục và lệnh trong ngày" className={cx("gap-0 transition-opacity duration-150", switching && "opacity-60")}>
            <UnderlineTabs label="Danh mục và lệnh" tabs={[
              { key: "positions", label: <><span>Danh mục<span className="max-sm:hidden"> đang nắm giữ</span></span> <Count n={held_positions.length} /></>, active: bottomTab === "positions", id: "paper-tab-positions", controls: "paper-panel", onClick: () => setBottomTab("positions") },
              { key: "pending", label: <><span><span className="sm:hidden">Chờ khớp</span><span className="max-sm:hidden">Lệnh chờ khớp</span></span> <Count n={pendingOrders.length} /></>, active: bottomTab === "pending", id: "paper-tab-pending", controls: "paper-panel", onClick: () => setBottomTab("pending") },
              { key: "filled", label: <><span><span className="sm:hidden">Đã khớp</span><span className="max-sm:hidden">Lệnh đã khớp trong ngày</span></span> <Count n={filledOrders.length} /></>, active: bottomTab === "filled", id: "paper-tab-filled", controls: "paper-panel", onClick: () => setBottomTab("filled") },
            ]} />
            <div id="paper-panel" role="tabpanel" aria-labelledby={`paper-tab-${bottomTab}`} className="flex min-h-[220px] flex-col gap-3 pt-3">
              {bottomTab === "positions" && (
                <>
                  {held_positions.length === 0 ? (
                    <p className="m-0 text-sm text-muted">Chưa có cổ phiếu. Đặt lệnh mua ở form bên cạnh.</p>
                  ) : (
                    <PositionsTable positions={held_positions} symbol={symbol} onSelect={selectFromPortfolio} onSell={openSell} onRule={setRuleFor} />
                  )}
                  {held_positions.length > 0 && (
                    <p className="m-0 text-xs text-muted">Bấm + Đặt quy tắc bán hoặc đặt ở tab Bán; hệ thống không tự bán.</p>
                  )}
                </>
              )}
              {bottomTab === "pending" && (
                <>
                  <OrderRows orders={pendingOrders} onPick={setSymbol} onCancel={cancel} onModified={reload} account={account} busy={busy}
                    cancelLabel="Hủy lệnh" emptyText="Không có lệnh nào đang chờ khớp." onCancelAll={cancelAll} />
                  <p className="m-0 text-xs text-muted">
                    Hủy trước giờ áp dụng hoặc trong phiên thì mở phong tỏa ngay; phần đã khớp trước lúc hủy vẫn được giữ.
                  </p>
                </>
              )}
              {bottomTab === "filled" && (
                <OrderRows orders={filledOrders} onPick={setSymbol} onCancel={cancel} onModified={reload} account={account} busy={busy}
                  emptyText="Chưa có lệnh nào khớp trong ngày." />
              )}
            </div>
          </Card>
        </>}>
            {(ladder, dayStats) => d.account.closed_at ? (
              <p className="m-0 text-sm text-muted">Giải đã kết thúc, tài khoản giải chỉ còn xem. Cổ phiếu chưa bán tính theo giá đóng cửa phiên cuối.</p>
            ) : (
              <PaperTicket symbol={symbol} onSymbol={setSymbol} account={ticketAccount} onPlaced={reload} pick={pick} sellRequest={sellReq} sideRequest={sideReq} rulesVersion={rulesTick} ladder={ladder} dayStats={dayStats} />
            )}
      </PaperTradeCard>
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
