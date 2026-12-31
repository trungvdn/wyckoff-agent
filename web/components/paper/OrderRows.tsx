"use client";

// Bảng lệnh của tab Đặt lệnh (Lệnh chờ khớp, Lệnh đã khớp trong ngày) và chi tiết khớp của một lệnh (dùng cả ở ngăn chi
// tiết của Sổ lệnh). Tách khỏi PaperOverviewView để Sổ lệnh không tải kèm cả màn hình Đặt lệnh.
import { Fragment, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtTime } from "@/lib/format";
import type { PaperOrder } from "@/lib/types";
import { CancelAllDialog, CancelOrderDialog } from "./CancelOrder";
import { isConverted, limitNote, orderLimit, orderPriceText, SIDE, STATUS_PILL, statusParts } from "./labels";
import { ModifyOrderDialog } from "./lazyDialogs";
import { MatchedBar, PriorNote } from "./Matched";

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
        {row(`Giá trị khớp${o.prior_filled > 0 ? " lệnh này" : ""} (${fmtInt(o.filled)} cp)`, fmtMoney(value))}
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
function StatusPill({ o, open, onToggle, detailId }: { o: PaperOrder; open: boolean; onToggle: () => void; detailId: string }) {
  const { label, note, tone } = statusParts(o);
  const pill = cx("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", STATUS_PILL[tone]);
  return (
    <>
      {o.filled > 0 ? (
        <button type="button" aria-expanded={open} aria-controls={detailId} onClick={onToggle}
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
 *  chưa tới giá khớp (mua mà thị giá cao hơn giá đặt, bán mà thị giá thấp hơn). Chỉ cho lệnh còn chờ có giá giới hạn. */
function MarketPrice({ o }: { o: PaperOrder }) {
  if (o.status !== "pending" || o.market_price == null) return <>—</>;
  const limit = orderLimit(o);
  if (limit == null) return <>{fmtBoardPrice(o.market_price)}</>;
  const gap = Math.round((o.market_price - limit) * 100) / 100;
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
  const cancelAllButton = (cls: string) => onCancelAll && cancelable.length >= 2 && (
    <button type="button" onClick={() => { setCancelError(null); setConfirmAll(true); }}
      className={cx("cursor-pointer rounded-md border border-neg-dim bg-transparent font-medium whitespace-nowrap text-neg hover:bg-neg-soft", cls)}>
      Hủy tất cả
    </button>
  );
  const actions = (o: PaperOrder, cls: string) => o.status === "pending" && !o.canceled_at && (
    <span className="inline-flex gap-1 max-sm:gap-2">
      {o.kind === "LO" && (
        <button type="button" disabled={busy === o.id} onClick={() => setEditing(o)}
          className={cx("cursor-pointer rounded-md border border-line bg-raised font-medium text-fg hover:enabled:bg-sunken disabled:cursor-not-allowed disabled:opacity-50", cls)}
          aria-label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Sửa</button>
      )}
      <button type="button" disabled={busy === o.id} onClick={() => { setCancelError(null); setConfirming(o); }}
        className={cx("cursor-pointer rounded-md border border-neg-dim bg-neg-soft font-medium text-neg hover:enabled:brightness-125 disabled:cursor-not-allowed disabled:opacity-50", cls)}
        aria-label={`${cancelLabel} ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>{cancelLabel}</button>
    </span>
  );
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
      {/* Điện thoại: mỗi lệnh một thẻ, nút Sửa, Hủy luôn trong tầm nhìn (bảng 640px đẩy chúng ra ngoài màn hình) */}
      <div className="sm:hidden">
        {onCancelAll && cancelable.length >= 2 && <div className="flex justify-end pb-2">{cancelAllButton("h-10 px-3 text-[13px]")}</div>}
        <ul className="m-0 flex list-none flex-col divide-y divide-line border-t border-line p-0">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-col gap-2.5 py-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {onPick ? <button type="button" className="relative cursor-pointer font-semibold text-fg before:absolute before:-inset-2 before:content-[''] hover:text-pos" onClick={() => onPick(o.symbol)}>{o.symbol}</button>
                    : <span className="font-semibold">{o.symbol}</span>}{" "}
                  <span className={o.side === "buy" ? "text-pos" : "text-neg"}>{SIDE[o.side]} {o.kind}</span>
                  <span className="block text-xs text-muted tabular-nums" title={`Phiên áp dụng ${fmtDate(o.session_date)}`}>
                    {fmtTime(o.placed_at)} {fmtDate(o.placed_at)}{o.tag_label && ` · ${o.tag_label}`}
                  </span>
                </div>
                <div className="shrink-0 text-right"><StatusPill o={o} open={open === o.id} onToggle={() => toggle(o)} detailId={`paper-fill-card-${o.id}`} /></div>
              </div>
              <dl className="m-0 grid grid-cols-3 gap-3 font-mono tabular-nums">
                <div>
                  <dt className="font-sans text-xs text-muted">Giá đặt</dt>
                  <dd className="m-0" title={limitNote(o)}>{orderPriceText(o)}{isConverted(o) && <span className="block font-sans text-xs text-muted">chờ như LO</span>}</dd>
                </div>
                {showMarket && <div className="text-right"><dt className="font-sans text-xs text-muted">Thị giá</dt><dd className="m-0"><MarketPrice o={o} /></dd></div>}
                <div className="col-start-3 text-right">
                  <dt className="font-sans text-xs text-muted">KL / khớp</dt>
                  <dd className="m-0 whitespace-nowrap">{fmtInt(o.quantity)} / {fmtInt(o.done)}<PriorNote o={o} /><MatchedBar o={o} className="mt-1.5 ml-auto w-20 bg-line" /></dd>
                </div>
              </dl>
              {open === o.id && o.filled > 0 && <div id={`paper-fill-card-${o.id}`} className="rounded-md bg-sunken px-3 py-2"><FillDetail o={o} /></div>}
              {o.status === "pending" && !o.canceled_at && <div className="flex justify-end">{actions(o, "h-10 px-4 text-[13px]")}</div>}
            </li>
          ))}
        </ul>
      </div>
      <table className="w-full min-w-[640px] border-collapse text-sm max-sm:hidden">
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
              {cancelAllButton("px-2.5 py-1 text-xs")}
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
              <td className="py-2 pr-3 text-right font-mono tabular-nums" title={limitNote(o)}>
                {orderPriceText(o)}
                {isConverted(o) && <span className="block font-sans text-xs text-muted">chờ như LO</span>}
              </td>
              {showMarket && <td className="py-2 pr-3 text-right font-mono tabular-nums"><MarketPrice o={o} /></td>}
              <td className="py-2 pr-8 text-right font-mono whitespace-nowrap tabular-nums">
                {fmtInt(o.quantity)} / {fmtInt(o.done)}
                <PriorNote o={o} />
                <MatchedBar o={o} className="mt-1.5 w-20 bg-line" />
              </td>
              {/* Giờ đặt trên, ngày đặt mờ dưới; phiên áp dụng ở tooltip */}
              <td className="py-2 pr-3 font-mono whitespace-nowrap tabular-nums" title={`Phiên áp dụng ${fmtDate(o.session_date)}`}>
                <span className="block text-[13px] text-fg">{fmtTime(o.placed_at)}</span>
                <span className="block text-xs text-muted">{fmtDate(o.placed_at)}</span>
              </td>
              <td className="py-2 pr-3"><StatusPill o={o} open={open === o.id} onToggle={() => toggle(o)} detailId={`paper-fill-${o.id}`} /></td>
              <td className="py-2 text-right whitespace-nowrap">
                {actions(o, "h-9 px-3 text-xs")}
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
