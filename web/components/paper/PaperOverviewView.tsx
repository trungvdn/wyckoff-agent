"use client";

// Tab Tổng quan của Đầu tư giả lập (#85): thẻ tài sản, danh mục, biểu đồ của mã đang chọn, form lệnh, lệnh trong ngày.
// Mọi con số do server tính (/api/paper); bấm một dòng danh mục hay lệnh thì đổi mã của biểu đồ và form.
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { SessionWarning } from "@/components/contests/contestUi";
import { LiveBadge } from "@/components/dashboard/LiveQuote";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { SymbolSearch, loadSymbols } from "@/components/search/SymbolSearch";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { rememberPaperTab } from "@/lib/paperTabCache";
import { cancelPaperOrder, getPaper, getPaperAccounts, getPaperChart, resetPaper } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPct2, fmtTime } from "@/lib/format";
import { smoothScrollTo } from "@/lib/scroll";
import { useFlash } from "@/lib/useFlash";
import { useRealtime } from "@/lib/useRealtime";
import type { PaperChartData, PaperOrder, PaperOverview, RealtimeBar, SymbolItem } from "@/lib/types";
import { Term } from "./glossary";
import { PRICE_STATE_CLS, SIDE, STATUS_PILL, pnlTone as tone, sessionNote, statusParts } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { usePaperHeader, usePaperMetricsSlot } from "./PaperHeader";
import { paperTabOf, usePaperSymbolRequest, usePaperTabActivated } from "./PaperTabShell";
import { CancelAllDialog, CancelOrderDialog } from "./CancelOrder";
import { ModifyOrderDialog } from "./ModifyOrder";
import { PaperChart } from "./PaperChart";
import { PaperTradeCard, usePaperSnapshot } from "./PaperDepth";
import { ExitBadge } from "./ExitBadge";
import { MarginStatus, marginHelp } from "./MarginGauge";
import { HelpTip } from "@/components/ui/HelpTip";
import { PaperRuleDialog } from "./PaperRuleDialog";
import { usePickPaperAccount } from "./PaperAccount";
import { PaperTicket } from "./PaperTicket";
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

/** Chi tiết khớp của một lệnh: giá khớp bình quân, giá trị, phí, thuế, tiền thật trả hoặc nhận (giải thích giá vốn). */
export function FillDetail({ o }: { o: PaperOrder }) {
  const value = o.fill_value ?? 0;
  const fee = o.fill_fee ?? 0;
  const tax = o.fill_tax ?? 0;
  const buy = o.side === "buy";
  const total = buy ? value + fee : value - fee - tax;
  const row = (label: string, v: string, strong = false) => (
    <div className="flex justify-between gap-3 sm:flex-col sm:justify-start sm:gap-0.5">
      <dt className="text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono tabular-nums", strong ? "font-semibold text-fg" : "text-fg-2")}>{v}</dd>
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <dl className="m-0 grid gap-x-6 gap-y-1 sm:grid-cols-[repeat(auto-fit,minmax(120px,max-content))]">
        {row("Giá khớp bình quân", fmtBoardPrice(o.avg_fill_price))}
        {row(`Giá trị khớp (${fmtInt(o.filled)} cp)`, fmtMoney(value))}
        {row("Phí giao dịch", fmtMoney(fee))}
        {!buy && row("Thuế bán", fmtMoney(tax))}
        {row(buy ? "Tổng tiền đã trả" : "Tiền nhận về", fmtMoney(total), true)}
        {buy && row("Giá vốn mỗi cổ phiếu", fmtBoardPrice(total / o.filled / 1000), true)}
      </dl>
      <p className="m-0 text-muted">
        {buy
          ? "Phí mua cộng vào giá vốn, nên giá vốn trong Danh mục cao hơn giá khớp."
          : "Phí bán và thuế bán trừ vào tiền nhận về, về tài khoản ngày T+2."}
      </p>
    </div>
  );
}

/** Trạng thái lệnh dạng pill nền mờ; lệnh có phần khớp thì pill là nút mở phí, thuế từng lần khớp. Lý do ghi nhỏ bên dưới. */
function StatusPill({ o, open, onToggle }: { o: PaperOrder; open: boolean; onToggle: () => void }) {
  const { label, note, tone } = statusParts(o);
  const pill = cx("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", STATUS_PILL[tone]);
  return (
    <>
      {o.filled > 0 ? (
        <button type="button" aria-expanded={open} aria-controls={`paper-fill-${o.id}`} onClick={onToggle}
          className={cx(pill, "cursor-pointer hover:brightness-125")}>
          {label} <span aria-hidden="true" className="opacity-70">{open ? "▴" : "▾"}</span>
          <span className="sr-only">, xem phí và thuế</span>
        </button>
      ) : <span className={pill}>{label}</span>}
      {note && <span className="mt-0.5 block text-xs text-muted">{note}</span>}
      {o.replaces != null && <span className="mt-0.5 block text-xs text-muted">Sửa từ lệnh #{o.replaces}</span>}
    </>
  );
}

/** Ô Thị giá: giá hiện tại của mã kèm chênh lệch so với giá đặt, không lặp chữ "Thị giá". Vàng (`text-ref`) khi lệnh
 *  chưa tới giá khớp (mua mà thị giá cao hơn giá đặt, bán mà thị giá thấp hơn). Chỉ cho lệnh LO còn chờ có thị giá. */
function MarketPrice({ o }: { o: PaperOrder }) {
  if (o.status !== "pending" || o.market_price == null) return <>—</>;
  if (o.price == null) return <>{fmtBoardPrice(o.market_price)}</>;
  const gap = Math.round((o.market_price - o.price) * 100) / 100;
  const away = o.side === "buy" ? gap > 0 : gap < 0;
  const sign = gap > 0 ? "+" : gap < 0 ? "-" : "";
  return (
    <>
      {fmtBoardPrice(o.market_price)}
      <span className={cx("mt-0.5 block text-xs", away ? "text-ref" : "text-muted")}>{sign}{fmtBoardPrice(Math.abs(gap))}</span>
    </>
  );
}

export function OrderRows({ orders, onPick, onCancel, onModified, account, busy, cancelLabel = "Hủy", emptyText = "Chưa có lệnh.", onCancelAll }: {
  orders: PaperOrder[];
  onPick?: (s: string) => void;
  /** Trả về lỗi (null khi đã hủy); hộp xác nhận đóng khi không có lỗi */
  onCancel: (o: PaperOrder) => Promise<string | null>;
  /** Sau khi sửa lệnh: tải lại danh sách */
  onModified: () => void;
  account?: string | null;
  busy: number | null;
  /** Chữ nút hủy (tab Lệnh chờ khớp dùng "Hủy lệnh") */
  cancelLabel?: string;
  emptyText?: string;
  /** Hủy cùng lúc nhiều lệnh (tab Lệnh chờ khớp); trả về lỗi hoặc null. Có thì hiện nút Hủy tất cả khi từ 2 lệnh chờ trở lên */
  onCancelAll?: (orders: PaperOrder[]) => Promise<string | null>;
}) {
  const [editing, setEditing] = useState<PaperOrder | null>(null);
  const [confirming, setConfirming] = useState<PaperOrder | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [allBusy, setAllBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const showMarket = orders.some((o) => o.market_price !== undefined);   // chỉ /api/paper trả thị giá cho lệnh chờ
  const cancelable = orders.filter((o) => o.status === "pending" && !o.canceled_at);
  const toggle = (o: PaperOrder) => setOpen((x) => (x === o.id ? null : o.id));
  async function confirmCancel(o: PaperOrder) {
    setCancelError(null);
    const err = await onCancel(o);
    if (err) setCancelError(err);
    else setConfirming(null);
  }
  async function runCancelAll() {
    if (!onCancelAll) return;
    setAllBusy(true);
    setCancelError(null);
    const err = await onCancelAll(cancelable);
    setAllBusy(false);
    if (err) setCancelError(err);
    else setConfirmAll(false);
  }
  if (orders.length === 0) return <p className="m-0 text-sm text-muted">{emptyText}</p>;
  return (
    <div className="relative overflow-x-auto">
      {confirmAll && cancelable.length > 0 && (
        <CancelAllDialog orders={cancelable} busy={allBusy} error={cancelError}
          onConfirm={() => void runCancelAll()} onClose={() => { setConfirmAll(false); setCancelError(null); }} />
      )}
      {confirming && (
        <CancelOrderDialog order={confirming} busy={busy === confirming.id} error={cancelError}
          onConfirm={() => void confirmCancel(confirming)}
          onClose={() => { setConfirming(null); setCancelError(null); }} />
      )}
      {editing && (
        <ModifyOrderDialog order={editing} account={account} onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); onModified(); }} />
      )}
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="py-2 pr-3 font-medium">Mã</th>
            <th className="py-2 pr-3 font-medium">Lệnh</th>
            <th className="py-2 pr-3 text-right font-medium">Giá đặt</th>
            {showMarket && <th className="py-2 pr-3 text-right font-medium">Thị giá</th>}
            <th className="py-2 pr-8 text-right font-medium">KL / khớp</th>
            <th className="py-2 pr-3 font-medium">Thời gian đặt</th>
            <th className="py-2 pr-3 font-medium">Trạng thái</th>
            <th className="py-2 text-right font-medium">
              <span className="sr-only">Thao tác</span>
              {onCancelAll && cancelable.length >= 2 && (
                <button type="button" onClick={() => { setCancelError(null); setConfirmAll(true); }}
                  className="cursor-pointer rounded-md border border-neg-dim bg-transparent px-2.5 py-1 text-xs font-medium whitespace-nowrap text-neg hover:bg-neg-soft">
                  Hủy tất cả
                </button>
              )}
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <Fragment key={o.id}>
            <tr className={cx("border-t border-line", o.filled > 0 && "cursor-pointer hover:bg-raised")}
              onClick={(e) => { if (o.filled > 0 && !(e.target as HTMLElement).closest("button")) toggle(o); }}>
              <td className="py-2 pr-3 font-semibold">
                {onPick ? <button type="button" className="cursor-pointer text-fg hover:text-pos" onClick={() => onPick(o.symbol)}>{o.symbol}</button> : o.symbol}
              </td>
              <td className={cx("py-2 pr-3", o.side === "buy" ? "text-pos" : "text-neg")}>
                {SIDE[o.side]} {o.kind}
                {o.tag_label && <span className="block text-xs text-muted">{o.tag_label}</span>}
              </td>
              <td className="py-2 pr-3 text-right font-mono tabular-nums">
                {o.price == null ? o.kind : fmtBoardPrice(o.price)}
              </td>
              {showMarket && <td className="py-2 pr-3 text-right font-mono tabular-nums"><MarketPrice o={o} /></td>}
              <td className="py-2 pr-8 text-right font-mono tabular-nums">
                {fmtInt(o.quantity)} / {fmtInt(o.filled)}
                <span aria-hidden="true" className="mt-1.5 ml-auto block h-1 w-20 overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full bg-pos" style={{ width: `${o.quantity > 0 ? Math.min(100, (o.filled / o.quantity) * 100) : 0}%` }} />
                </span>
              </td>
              {/* Giờ đặt trên, ngày đặt mờ dưới; phiên áp dụng ở tooltip */}
              <td className="py-2 pr-3 font-mono whitespace-nowrap tabular-nums" title={`Phiên áp dụng ${fmtDate(o.session_date)}`}>
                <span className="block text-[13px] text-fg">{fmtTime(o.placed_at)}</span>
                <span className="block text-xs text-muted">{fmtDate(o.placed_at)}</span>
              </td>
              <td className="py-2 pr-3"><StatusPill o={o} open={open === o.id} onToggle={() => toggle(o)} /></td>
              <td className="py-2 text-right whitespace-nowrap">
                {o.status === "pending" && !o.canceled_at && (
                  <span className="inline-flex gap-1">
                    {o.edit_session_closed ? (
                      <span className="self-center px-1 text-xs text-muted" title="Phiên áp dụng đã đóng, không thể sửa lệnh.">Đã khóa sửa</span>
                    ) : o.kind === "LO" && (
                      <button type="button" disabled={busy === o.id} onClick={() => setEditing(o)}
                        className="h-9 cursor-pointer rounded-md border border-line bg-raised px-3 text-xs font-medium text-fg hover:enabled:bg-sunken disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Sửa</button>
                    )}
                    <button type="button" disabled={busy === o.id} onClick={() => { setCancelError(null); setConfirming(o); }}
                      className="h-9 cursor-pointer rounded-md border border-neg-dim bg-neg-soft px-3 text-xs font-medium text-neg hover:enabled:brightness-125 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={`${cancelLabel} ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>{cancelLabel}</button>
                  </span>
                )}
              </td>
            </tr>
            {open === o.id && o.filled > 0 && (
              <tr id={`paper-fill-${o.id}`} className="bg-sunken">
                <td colSpan={showMarket ? 8 : 7} className="px-3 py-2"><FillDetail o={o} /></td>
              </tr>
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Số lượng nhỏ cạnh nhãn tab. */
function Count({ n }: { n: number }) {
  return <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-sunken px-1 font-mono text-xs text-muted tabular-nums"><span className="sr-only">(</span>{n}<span className="sr-only">)</span></span>;
}

/** Tên công ty theo mã (danh sách tải một lần, dùng chung với ô tìm mã); chưa có thì null. */
function useCompanyName(symbol: string): string | null {
  const [items, setItems] = useState<SymbolItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadSymbols().then((x) => { if (alive) setItems(x); }).catch(() => { /* không có tên: chỉ hiện mã */ });
    return () => { alive = false; };
  }, []);
  const it = items?.find((x) => x.symbol === symbol);
  return it ? (it.alias ?? it.name) : null;
}

/** Header biểu đồ kiểu thanh mã của TradingView / IBKR: hàng trên là mã đậm kèm tên công ty, hàng dưới là giá lớn và
 *  thay đổi (số, %), bên phải là Cao, Thấp trong phiên. Có giá trực tiếp thì lấy theo giá khớp, không thì theo nến cuối.
 *  Cao 64px cố định để đổi mã, tải giá không làm nhảy bố cục. */
function ChartHead({ symbol, chart, rt, dim, onSelect, badge }: {
  symbol: string; chart: PaperChartData | null; rt: RealtimeBar | null; dim: boolean; onSelect: (s: string) => void; badge: React.ReactNode;
}) {
  const name = useCompanyName(symbol);
  const q = rt?.quote ?? null;
  const bars = chart?.bars ?? [];
  const last = bars[bars.length - 1];
  const depth = usePaperSnapshot(symbol);
  const snapshot = depth?.session_day && (!last || depth.session_day >= last.t) ? depth : null;
  const trade = !q && snapshot?.trade;
  const behind = last && snapshot?.session_day && snapshot.session_day > last.t;
  const prev = bars.length > 1 ? bars[bars.length - 2].c : null;
  let price: number | null = null, change: number | null = null, pct: number | null = null, high: number | null = null, low: number | null = null;
  if (q) {
    price = q.price; change = q.change; pct = q.change_pct;
    high = rt?.bar?.h ?? last?.h ?? null; low = rt?.bar?.l ?? last?.l ?? null;
  } else if (trade) {
    price = trade.price;
    high = trade.high;
    low = trade.low;
    if (snapshot.ref != null && snapshot.ref > 0) {
      change = price - snapshot.ref;
      pct = change / snapshot.ref * 100;
    }
  } else if (last) {
    price = last.c; high = last.h; low = last.l;
    if (prev != null) { change = last.c - prev; pct = prev ? (change / prev) * 100 : null; }
  }
  const cls = change == null ? "text-fg" : Math.abs(change) < 1e-9 ? "text-ref" : change > 0 ? "text-pos" : "text-neg";
  const flash = useFlash(price);
  // Giá tham chiếu của phiên đang hiện: luồng trực tiếp, không có thì giá đóng cửa phiên trước nến cuối (không dùng
  // tham chiếu của phiên kế tiếp trong `chart.quote`, đó là giá đóng cửa của chính nến cuối)
  const ref = q?.ref ?? (trade ? snapshot.ref : prev);
  const vsRef = (x: number | null) => (x == null || ref == null ? "text-fg" : Math.abs(x - ref) < 1e-9 ? "text-ref" : x > ref ? "text-pos" : "text-neg");
  return (
    <div className="paper-quote flex h-16 items-center justify-between gap-4">
      <SymbolSearch compact placeholder="Tìm mã..." onSelect={onSelect} className="shrink-0" />
      <div className={cx("flex min-w-0 flex-1 items-center gap-x-8 transition-opacity duration-150", dim && "opacity-50")} aria-label={`Giá ${symbol}`} role="group">
        <div className="flex min-w-0 flex-col justify-center">
          <h3 id="paper-chart-h" className="m-0 flex min-w-0 items-baseline gap-2 whitespace-nowrap">
            <span className="text-[17px] leading-6 font-bold text-fg">{symbol}</span>
            {!q && (trade || last) && (
              <span className={cx("truncate text-xs font-medium", behind ? "text-ref" : "text-muted")}>
                {trade ? fmtDate(snapshot.session_day) : fmtDate(last.t)}
                {behind && (trade ? ` · Nến đến ${fmtDate(last.t)}` : " · Giá nến cũ")}
              </span>
            )}
            <span className="min-w-0 truncate text-[13px] text-muted">{name ?? ""}</span>
          </h3>
          <div className="flex min-w-0 items-baseline gap-x-3 font-mono whitespace-nowrap tabular-nums">
            <span key={flash.key} className={cx("rounded px-0.5 text-[26px] leading-8 font-semibold", cls, flash.cls)}>{price == null ? "—" : fmtBoardPrice(price)}</span>
            {change != null && (
              <span className={cx("text-[13px]", cls)}>{change > 0 ? "+" : ""}{fmtBoardPrice(change)} ({fmtPct2(pct)})</span>
            )}
          </div>
        </div>
        {/* Cao, Thấp ngay cạnh khối mã: màu so với giá tham chiếu (trên xanh, dưới đỏ, bằng vàng) */}
        <dl className="m-0 grid shrink-0 grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-0.5 font-mono text-[13px] tabular-nums max-sm:hidden">
          <dt className="font-sans text-muted">Cao</dt><dd className={cx("m-0 text-right", vsRef(high))}>{high == null ? "—" : fmtBoardPrice(high)}</dd>
          <dt className="font-sans text-muted">Thấp</dt><dd className={cx("m-0 text-right", vsRef(low))}>{low == null ? "—" : fmtBoardPrice(low)}</dd>
        </dl>
      </div>
      {badge}
    </div>
  );
}

/** Lãi lỗ hai dòng trong bảng hẹp: số tiền có dấu, dưới là % nhỏ hơn (cùng số với `fmtPnl`, chỉ xếp lại để cột hẹp). */
function PnlCell({ vnd, pct }: { vnd: number | null | undefined; pct: number | null | undefined }) {
  if (vnd == null) return <>—</>;
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span>{fmtMoney(vnd, true)}</span>
      {pct != null && <span className="text-xs opacity-80">{fmtPct2(pct)}</span>}
    </span>
  );
}

/** Vạch và bóng mờ ở mép phải ô cột ghim khi bảng đã cuộn ngang: thấy rõ cột Mã đang đứng yên, các cột khác trượt dưới nó. */
const STICKY_EDGE = "after:pointer-events-none after:absolute after:inset-y-0 after:-right-2 after:w-2 after:border-l after:border-line-strong after:bg-linear-to-r after:from-line-strong/60 after:to-transparent";

/**
 * Khung cuộn ngang của bảng có dấu hiệu dễ thấy: còn cột khuất bên phải thì có dải mờ ở mép phải kèm nút mũi tên cuộn
 * sang (không thêm dòng, không đổi chiều cao); `children` nhận `scrolled` (đã cuộn khỏi mép trái) để vẽ vạch cột ghim.
 */
function ScrollX({ label, children }: { label: string; children: (scrolled: boolean) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", sync); ro.disconnect(); };
  }, []);
  return (
    <div className="relative">
      {/* Vùng cuộn nhận focus bàn phím (mũi tên trái phải) khi bảng rộng hơn khung */}
      <div ref={ref} role="region" aria-label={label} tabIndex={edges.left || edges.right ? 0 : undefined}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-pos">
        {children(edges.left)}
      </div>
      {edges.right && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-end bg-linear-to-l from-surface to-transparent">
          <button type="button" tabIndex={-1} title="Còn cột bên phải: cuộn sang"
            onClick={() => ref.current?.scrollBy({ left: ref.current.clientWidth * 0.6, behavior: "smooth" })}
            className="pointer-events-auto inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-raised text-xs text-fg-2 shadow-sm hover:text-fg">
            →
          </button>
        </div>
      )}
    </div>
  );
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
    const ctrl = new AbortController();
    getPaperAccounts(ctrl.signal).then((r) => {
      for (const a of [null, ...r.accounts.map((o) => o.code)]) {
        if (!cache.has(accKey(a))) fetchAccount(a).catch(() => undefined);
      }
    }).catch(() => undefined);
    return () => ctrl.abort();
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
  const openSell = (s: string) => {
    setSymbol(s);
    setSellReq((n) => n + 1);
  };
  const [busy, setBusy] = useState<number | null>(null);
  const [resetting, setResetting] = useState(false);
  // Hộp thêm quy tắc bán mở từ Danh mục hoặc dòng báo khớp Mua; `rulesTick` tăng sau khi lưu để thanh Quy tắc bán tải lại
  const [ruleFor, setRuleFor] = useState<string | null>(initialRule ? initialSymbol : null);
  const [rulesTick, setRulesTick] = useState(0);
  const [tick, setTick] = useState(0);
  const realtime = useRealtime(symbol, "1D");   // dòng giá trực tiếp (#89), chỉ admin trên máy chủ đã bật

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
  const notices = useLiveFills(data, applyLive, account, switching);
  const pickAccount = usePickPaperAccount();
  // Hàng đầu trang (PaperHeader): tiêu đề, lời giải thích cách khớp ở (?), nút Đặt lại vốn (không có với tài khoản giải)
  const openReset = useCallback(() => setResetting(true), []);
  // Tab giữ sống (PaperTabShell): quay lại Tổng quan thì tải lại tài khoản và biểu đồ. Nút Đặt lại vốn ở tab khác do
  // PaperHeader giữ chỗ và ẩn
  usePaperTabActivated("overview", reload);
  usePaperHeader(
    data.contest ? data.contest.name : null,
    `${data.live_matching
      ? "Tiền ảo, lệnh LO khớp ngay trong phiên theo từng lệnh khớp thật từ lúc đặt; ATO, ATC khớp sau phiên."
      : "Tiền ảo, khớp sau phiên theo giá khớp thật từng phút từ lúc đặt lệnh."} Cổ phiếu và tiền bán về lúc ${data.config.settle_time} ngày T+${data.config.settle_days}.`,
    data.contest ? null : openReset,
  );

  // Biểu đồ theo (tài khoản, mã): cache trong trang, mã đang giữ được tải trước nên bấm dòng Danh mục đổi ngay. Đang tải
  // mã mới thì giữ biểu đồ cũ, làm mờ (không xóa trắng, không nháy); có số liệu mới thì sáng lại.
  const chartKey = `${accKey(account)}|${symbol}`;
  const [chartCache] = useState(() => new Map<string, PaperChartData>());
  const chartInflight = useRef(new Map<string, Promise<PaperChartData>>());
  const fetchChart = useCallback((a: string | null, s: string) => {
    const k = `${accKey(a)}|${s}`;
    let p = chartInflight.current.get(k);
    if (!p) {
      p = getPaperChart(s, undefined, a).then((c) => { chartCache.set(k, c); return c; })
        .finally(() => chartInflight.current.delete(k));
      chartInflight.current.set(k, p);
    }
    return p;
  }, [chartCache]);
  const [chartView, setChartView] = useState<{ key: string; chart: PaperChartData | null; error: string | null } | null>(null);
  const [prevChartKey, setPrevChartKey] = useState(chartKey);
  if (chartKey !== prevChartKey) {
    setPrevChartKey(chartKey);
    const hit = chartCache.get(chartKey);
    if (hit) setChartView({ key: chartKey, chart: hit, error: null });
  }
  // Luôn tải lại mã đang xem (cả khi có cache, `tick` tăng sau đặt lệnh, khớp): cache chỉ để hiện ngay
  useEffect(() => {
    let alive = true;
    const key = `${accKey(account)}|${symbol}`;
    fetchChart(account, symbol).then((c) => { if (alive) setChartView({ key, chart: c, error: null }); }).catch((err: unknown) => {
      if (alive) setChartView({ key, chart: null, error: errMessage(err, "Không tải được biểu đồ.").message });
    });
    return () => { alive = false; };
  }, [symbol, tick, account, fetchChart]);
  // Tải trước biểu đồ các mã đang giữ của tài khoản đang xem
  const held = data.positions.map((p) => p.symbol).join(",");
  useEffect(() => {
    if (switching) return;
    for (const s of held ? held.split(",") : []) {
      if (!chartCache.has(`${accKey(account)}|${s}`)) fetchChart(account, s).catch(() => undefined);
    }
  }, [held, account, switching, chartCache, fetchChart]);
  const chart = chartView?.chart ?? null;
  const chartLoading = chartView?.key !== chartKey;
  const chartError = chartLoading ? null : chartView?.error ?? null;

  // Đổi mã: nến (có thể có sẵn trong cache) và giá trực tiếp của mã mới về lệch nhau vài trăm ms. Giữ nguyên khung cũ
  // (nến, dòng giá, badge, dòng OHLC; làm mờ) tới khi cả hai đã về, rồi đổi một lần: không có lúc dòng giá, nến đang
  // hình thành biến mất rồi hiện lại.
  const liveBar = realtime.on ? realtime.data : null;
  const ready = !chartLoading && !realtime.pending;
  const [shown, setShown] = useState<{ chart: PaperChartData | null; rt: RealtimeBar | null }>({ chart: null, rt: null });
  if (ready && (shown.chart !== chart || shown.rt !== liveBar)) setShown({ chart, rt: liveBar });
  const pane = ready ? { chart, rt: liveBar } : shown.chart ? shown : { chart, rt: null };
  const headSymbol = chartError ? symbol : pane.chart?.symbol ?? symbol;
  // Số realtime đang hiện là của mã đang chọn mà lần hỏi gần nhất lỗi hoặc quá lâu chưa có số mới
  const rtStale = ready && realtime.stale;

  // Bấm dòng Danh mục: đổi mã; chỉ cuộn mượt tới khung Biểu đồ khi mép trên của nó đã khuất phía trên màn hình,
  // biểu đồ đang trong tầm nhìn thì giữ nguyên vị trí cuộn (không nhích trang mỗi lần đổi mã)
  const chartBox = useRef<HTMLDivElement>(null);
  const selectFromPortfolio = (s: string) => {
    setSymbol(s);
    const el = chartBox.current;
    if (el && el.getBoundingClientRect().top < 0) smoothScrollTo(el);
  };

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
  const metricsSlot = usePaperMetricsSlot();
  const onTab = paperTabOf(usePathname()) === "overview";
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
      {metricsSlot && onTab && createPortal(
      <div aria-busy={switching} className={cx("grid grid-cols-2 gap-x-6 gap-y-3 transition-opacity duration-150 lg:flex lg:gap-x-0 lg:divide-x lg:divide-line",
        switching && "opacity-60")}>
        <Stat label="Tài sản ròng" value={fmtMoney(d.total)}
          sub={<>So với vốn <span className={cx("font-mono tabular-nums whitespace-nowrap", tone(d.pnl_vnd))}>{fmtMoney(d.pnl_vnd, true)} · {fmtPct2(d.pnl_pct)}</span></>}
          help={<HelpTip icon term="Tài sản ròng" className="[&_svg]:size-3.5">Tiền mặt + giá trị cổ phiếu theo giá mới nhất − dư nợ Margin. Lãi/lỗ so với vốn ban đầu {fmtMoney(d.capital)}.</HelpTip>} />
        <Stat label="Lãi lỗ trong phiên" value={fmtMoney(d.day_pnl_vnd, true)} tone={tone(d.day_pnl_vnd)} subTone={tone(d.day_pnl_vnd)}
          sub={d.day_session ? [d.day_pnl_pct == null ? null : fmtPct2(d.day_pnl_pct), sessionNote(d.day_session, d.as_of)].filter(Boolean).join(" · ") : undefined}
          help={<Term k="dayPnl" />} />
        <Stat label="Sức mua" tone="text-pos" value={fmtMoney(d.available_cash)}
          sub={<span title="Chờ về đã tính vào sức mua">Chờ về <span className="font-mono text-fg tabular-nums">{fmtMoney(d.pending_cash)}</span> · Rút được <span className="font-mono text-fg tabular-nums">{fmtMoney(d.withdrawable_cash)}</span></span>}
          help={<Term k="lock" />} />
        <Stat label="Giá trị cổ phiếu" value={fmtMoney(d.stock_value)}
          sub={margin ? <MarginStatus m={d.margin} /> : "Tài khoản giải không dùng Margin"}
          help={margin ? <HelpTip icon term="Ký quỹ (Margin)" align="right" className="[&_svg]:size-3.5">{marginHelp(d.margin)}</HelpTip> : undefined} />
      </div>, metricsSlot)}
      {/* Bố cục hai cột và hàng tab Giao dịch / Khớp lệnh / Thông tin ở PaperTradeCard: cột trái (tab Giao dịch) là biểu
          đồ và danh mục, cột phải là khung Mua / Bán */}
      <PaperTradeCard symbol={symbol} account={account} onSymbol={setSymbol} live={!d.account.closed_at} focusOrder={sellReq + prevBoardReq}
        rulesVersion={rulesTick + tick} onRulesChanged={() => { setRulesTick((n) => n + 1); reload(); }}
        onSell={(s) => { setSymbol(s); setSideReq({ side: "sell", n: Date.now() }); }}
        onPick={(price) => setPick((p) => ({ price, n: (p?.n ?? 0) + 1 }))}
        main={<>
          <div ref={chartBox} className="paper-chart scroll-mt-4">
          <Card labelledBy="paper-chart-h" className="gap-2">
            {/* Header biểu đồ: ô tìm mã, mã + tên công ty, giá và thay đổi, Cao / Thấp. Mất kết nối realtime thì giữ giá cuối
                nhưng làm mờ, badge bên phải ghi rõ giờ của số. Hàng 2 (dòng OHLC, khung thời gian) ở PaperChart. */}
            <ChartHead symbol={headSymbol} chart={pane.chart && !chartError ? pane.chart : null} rt={realtime.on ? pane.rt : null}
              dim={!(ready && !rtStale)} onSelect={setSymbol}
              badge={realtime.on ? <LiveBadge rt={pane.rt} stale={rtStale} className="max-w-56 shrink-0" /> : null} />
            {/* Vùng biểu đồ cao cố định (hàng OHLC và khung thời gian 32px + khung nến 412px + chân 24px, khoảng cách 8px) cả
                lúc đang tải, lỗi: đổi mã không làm trang co lại rồi giãn ra. Màn hình hẹp khung nến 352px. Đang tải mã mới thì
                giữ nến mã cũ, làm mờ. */}
            <div className="paper-plot h-[424px] sm:h-[484px]">
              {pane.chart && !chartError ? (
                <div aria-busy={!ready} className={cx("transition-opacity duration-150", ready ? "opacity-100" : "opacity-50")}>
                  <PaperChart data={pane.chart} realtime={pane.rt} />
                </div>
              ) : <p className="m-0 text-sm text-muted">{chartError ?? "Đang tải biểu đồ…"}</p>}
            </div>
          </Card>
          </div>
          {/* Danh mục và lệnh trong ngày: ba tab trong một thẻ (UnderlineTabs kiểu nút); số lượng ngay trên nhãn tab */}
          <Card aria-label="Danh mục và lệnh trong ngày" className={cx("paper-activity gap-0 transition-opacity duration-150", switching && "opacity-60")}>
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
                      // Cột Mã ghim bên trái khi cuộn ngang; Lãi lỗ, Trong phiên đứng ngay sau giá (Giá trị xuống cuối), số
                      // tiền và % xếp hai dòng cho hẹp. Còn cột khuất bên phải thì có dải mờ ở mép phải và dòng nhắc cuộn.
                      <ScrollX label="Danh mục đang nắm giữ">
                        {(scrolled) => (
                        <table className="w-full min-w-[600px] border-collapse text-sm whitespace-nowrap">
                          <thead>
                            <tr className="text-left text-xs text-muted">
                              <th className={cx("sticky left-0 z-[1] bg-surface py-2 pr-3 pl-2 font-medium", scrolled && STICKY_EDGE)}>Mã</th>
                              <th className="py-2 pr-3 text-right font-medium leading-tight">KL<span className="block text-xs font-normal">khả dụng</span></th>
                              <th className="py-2 pr-3 text-right font-medium"><span className="inline-flex items-center gap-1">Giá vốn <Term k="avgCost" /></span></th>
                              <th className="py-2 pr-3 text-right font-medium"><span className="inline-flex items-center gap-1">Giá thị trường <Term k="marketPrice" /></span></th>
                              <th className="py-2 pr-3 text-right font-medium">Lãi lỗ</th>
                              <th className="py-2 pr-3 text-right font-medium">Trong phiên</th>
                              <th className="py-2 pr-2 text-right font-medium">Giá trị</th>
                            </tr>
                          </thead>
                          <tbody>
                            {held_positions.map((p) => (
                              // Bấm bất kỳ đâu trên dòng: chọn mã lên biểu đồ và form Đặt lệnh (nút mã giữ cho bàn phím, trình đọc màn hình)
                              <tr key={p.symbol} onClick={() => selectFromPortfolio(p.symbol)}
                                className={cx("group cursor-pointer border-t border-line transition-colors hover:bg-raised", p.symbol === symbol && "bg-raised")}>
                                {/* Ô ghim cần nền đặc để chữ các cột cuộn qua không lộ phía dưới; nền theo trạng thái của dòng */}
                                <td className={cx("sticky left-0 z-[1] py-2 pr-3 font-semibold transition-colors group-hover:bg-raised",
                                  p.symbol === symbol ? "bg-raised shadow-[inset_2px_0_0_var(--color-pos)]" : "bg-surface", scrolled && STICKY_EDGE)}>
                                  <span className="flex flex-wrap items-center gap-1.5 pl-2">
                                    <button type="button" aria-pressed={p.symbol === symbol} aria-label={`Chọn ${p.symbol} lên biểu đồ và form đặt lệnh`}
                                      className="cursor-pointer text-fg hover:text-pos">{p.symbol}</button>
                                    {p.exit && <ExitBadge symbol={p.symbol} exit={p.exit} rules={p.exit_rules ?? []} onOpen={() => openSell(p.symbol)} />}
                                  </span>
                                  {/* Dư nợ Margin gắn với mã (giải ngân khi lệnh mua dùng Margin khớp); bán mã này trả nợ của nó trước */}
                                  {p.margin_debt > 0 && (
                                    <span className="mt-0.5 ml-2 inline-block rounded bg-ref/15 px-1.5 py-px text-xs font-medium whitespace-nowrap text-ref">
                                      Vay Margin: <span className="font-mono tabular-nums">{fmtMoney(p.margin_debt)}</span>
                                    </span>
                                  )}
                                  {/* Đang giữ mà chưa có quy tắc bán: lối tắt mở thẳng hộp thêm quy tắc, không chọn dòng */}
                                  {p.quantity > 0 && p.rule_count === 0 && (
                                    <button type="button" onClick={(e) => { e.stopPropagation(); setRuleFor(p.symbol); }}
                                      aria-label={`Đặt quy tắc bán cho ${p.symbol}`}
                                      className="mt-0.5 ml-2 block cursor-pointer text-xs font-normal text-muted hover:text-fg">
                                      + Đặt quy tắc bán
                                    </button>
                                  )}
                                </td>
                                {/* KL trên, khả dụng nhỏ bên dưới: cột hẹp lại để Lãi lỗ, Trong phiên vừa khung laptop */}
                                <td className="py-2 pr-3 text-right font-mono tabular-nums">
                                  <span className="inline-flex flex-col items-end leading-tight">
                                    <span>{fmtInt(p.quantity)}</span>
                                    <span className="text-xs text-muted" title="Khả dụng để bán">{fmtInt(p.available)}</span>
                                  </span>
                                </td>
                                <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtBoardPrice(p.avg_cost)}</td>
                                <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", p.price_state ? PRICE_STATE_CLS[p.price_state] : undefined)}
                                  title={p.ref != null ? `Tham chiếu ${fmtBoardPrice(p.ref)}${p.ceiling != null ? ` · trần ${fmtBoardPrice(p.ceiling)} · sàn ${fmtBoardPrice(p.floor)}` : ""}` : undefined}>
                                  {p.price_source !== "close" && (
                                    <span className="mr-1.5 inline-block size-1.5 rounded-full bg-live align-middle" title={`Giá khớp lúc ${fmtTime(p.price_at)}`}>
                                      <span className="sr-only">Giá khớp trong phiên</span>
                                    </span>
                                  )}
                                  {fmtBoardPrice(p.price)}
                                </td>
                                <td className={cx("py-2 pr-3 text-right font-mono tabular-nums whitespace-nowrap", tone(p.unrealized_vnd))}>
                                  <PnlCell vnd={p.unrealized_vnd} pct={p.unrealized_pct} />
                                </td>
                                <td className={cx("py-2 pr-3 text-right font-mono tabular-nums whitespace-nowrap", tone(p.day_pnl_vnd))}
                                  title={p.day_session ? `Phiên ${fmtDate(p.day_session)}` : undefined}>
                                  <PnlCell vnd={p.day_pnl_vnd} pct={p.day_pnl_pct} />
                                </td>
                                <td className="py-2 pr-2 text-right font-mono tabular-nums">{fmtMoney(p.market_value)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        )}
                      </ScrollX>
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
              <PaperTicket switching={switching} symbol={symbol} onSymbol={setSymbol} account={d} onPlaced={reload} pick={pick} sellRequest={sellReq} sideRequest={sideReq} rulesVersion={rulesTick} ladder={ladder} dayStats={dayStats} />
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
