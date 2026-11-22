"use client";

// Sổ lệnh DNSE (#20, docs/broker-dnse.md#đặt-lệnh-20): đặt, sửa, hủy lệnh LO cổ phiếu. Chỉ admin; máy chủ phải bật
// WYCKOFF_DNSE_TRADING. Mỗi lệnh qua hai bước: Kiểm tra lệnh (server kiểm tra lô 100, bước giá, trần/sàn, sức mua) rồi
// hộp xác nhận mới gửi. Hệ thống không tự đặt lệnh, không gợi ý mua bán: trang chỉ nhận lệnh người dùng nhập.
// Form, hộp xác nhận và OTP nằm ở OrderTicket.tsx, dùng chung với nút Mua, Bán ở trang Cổ phiếu (#72).
// Lệnh có phần khớp chưa đồng bộ (#74, `unsynced` do server tính) thì hiện lời nhắc và nút mở hộp xem trước của #19 ngay
// trên trang; không tự ghi vào Nắm giữ.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { cancelDnseOrder, getDnseOrders, replaceDnseOrder } from "@/lib/api";
import { fmtDateTime, fmtInt, fmtPrice } from "@/lib/format";
import { ACCOUNT_BROKER_HREF, PORTFOLIO_HREF } from "@/lib/market";
import type { BrokerOrder, OrderBook, OrderCheck, OrderLogEntry, TradingStatus } from "@/lib/types";
import { BrokerSyncDialog } from "./BrokerSync";
import { TradingLimitsCard } from "./TradingLimits";
import { ConfirmOrder, Modal, OrderForm, OtpDialog, SIDE_LABEL, errMessage, inputCls, parsePrice } from "./OrderTicket";

const ACTION_LABEL: Record<OrderLogEntry["action"], string> = { place: "Đặt", replace: "Sửa", cancel: "Hủy" };

// ------------------------------------------------------------------ sửa, hủy

function ReplaceDialog({ order, onClose, onDone, onNeedOtp }: {
  order: BrokerOrder; onClose: () => void; onDone: (b: Partial<OrderBook>) => void; onNeedOtp: () => void;
}) {
  const [price, setPrice] = useState(order.price != null ? String(order.price).replace(".", ",") : "");
  const [quantity, setQuantity] = useState(String(order.quantity));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = parsePrice(price);
    const q = Number(quantity);
    if (p == null || !Number.isInteger(q) || q <= 0) return setError("Nhập giá (nghìn đồng) và khối lượng hợp lệ.");
    setBusy(true);
    setError(null);
    try {
      const res = await replaceDnseOrder(order.id, p, q);
      onDone({ log: res.log, status: res.status });
    } catch (err) {
      const m = errMessage(err, "Không sửa được lệnh.");
      if (m.code === "dnse_otp_required") onNeedOtp();
      setError(m.message);
      setBusy(false);
    }
  }

  return (
    <Modal label={`Sửa lệnh ${SIDE_LABEL[order.side] ?? ""} ${order.symbol}`} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Giá mới (nghìn đồng)</span>
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className={cx(inputCls, "font-mono")} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Khối lượng mới</span>
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} type="number" min={100} step={100}
              className={cx(inputCls, "font-mono")} />
          </label>
        </div>
        <p className="m-0 text-xs text-faint">Đã khớp {fmtInt(order.filled)} cổ phiếu. Bấm Gửi sửa lệnh là gửi ngay tới DNSE.</p>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>Đóng</Button>
          <Button type="submit" disabled={busy}>{busy ? "Đang gửi…" : "Gửi sửa lệnh"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function CancelDialog({ order, onClose, onDone, onNeedOtp }: {
  order: BrokerOrder; onClose: () => void; onDone: (b: Partial<OrderBook>) => void; onNeedOtp: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await cancelDnseOrder(order.id);
      onDone({ log: res.log, status: res.status });
    } catch (err) {
      const m = errMessage(err, "Không hủy được lệnh.");
      if (m.code === "dnse_otp_required") onNeedOtp();
      setError(m.message);
      setBusy(false);
    }
  }

  return (
    <Modal label="Hủy lệnh" onClose={onClose}>
      <p className="m-0">
        Hủy lệnh {SIDE_LABEL[order.side] ?? order.side} <span className="font-mono font-semibold">{order.symbol}</span>{" "}
        {fmtInt(order.remaining || order.quantity)} cổ phiếu giá <span className="font-mono">{fmtPrice(order.price)}</span>?
      </p>
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>Không hủy</Button>
        <Button disabled={busy} onClick={() => void cancel()}>{busy ? "Đang gửi…" : "Hủy lệnh"}</Button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ bảng

function OrdersTable({ orders, onReplace, onCancel }: {
  orders: BrokerOrder[]; onReplace: (o: BrokerOrder) => void; onCancel: (o: BrokerOrder) => void;
}) {
  if (orders.length === 0) return <p className="m-0 text-muted">Hôm nay chưa có lệnh nào trên tiểu khoản này.</p>;
  return (
    <div className="overflow-x-auto">
      <table aria-label="Sổ lệnh hôm nay" className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="px-2 py-2 font-medium">Giờ</th>
            <th className="px-2 py-2 font-medium">Mã</th>
            <th className="px-2 py-2 font-medium">Lệnh</th>
            <th className="px-2 py-2 text-right font-medium">Giá</th>
            <th className="px-2 py-2 text-right font-medium">KL</th>
            <th className="px-2 py-2 text-right font-medium">Đã khớp</th>
            <th className="px-2 py-2 font-medium">Trạng thái</th>
            <th className="px-2 py-2 font-medium"><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id} className="border-t border-line">
              <td className="px-2 py-2 font-mono text-muted">{o.created.slice(11, 16) || "—"}</td>
              <td className="px-2 py-2 font-mono font-semibold">{o.symbol}</td>
              <td className={cx("px-2 py-2", o.side === "buy" ? "text-pos" : "text-neg")}>{SIDE_LABEL[o.side] ?? o.side}</td>
              <td className="px-2 py-2 text-right font-mono">{fmtPrice(o.price)}</td>
              <td className="px-2 py-2 text-right font-mono">{fmtInt(o.quantity)}</td>
              <td className="px-2 py-2 text-right font-mono">
                {fmtInt(o.filled)}
                {o.unsynced > 0 && <span className="block font-sans text-xs text-event">Chưa đồng bộ</span>}
              </td>
              <td className="px-2 py-2">{o.status_label}</td>
              <td className="px-2 py-2 whitespace-nowrap">
                {o.open && (
                  <span className="flex gap-2">
                    <button type="button" className="cursor-pointer text-pos underline" onClick={() => onReplace(o)}>Sửa</button>
                    <button type="button" className="cursor-pointer text-neg underline" onClick={() => onCancel(o)}>Hủy</button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Lời nhắc #74: các lệnh đã khớp mà phần khớp chưa vào Nắm giữ. */
function SyncReminder({ orders, onSync }: { orders: BrokerOrder[]; onSync: () => void }) {
  const pending = orders.filter((o) => o.unsynced > 0);
  if (pending.length === 0) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-event px-3 py-2 text-[13px]">
      <p className="m-0 min-w-0 flex-1">
        {fmtInt(pending.length)} lệnh đã khớp chưa đồng bộ vào Nắm giữ:{" "}
        {pending.map((o) => `${o.symbol} ${SIDE_LABEL[o.side] ?? o.side} ${fmtInt(o.unsynced)}`).join(", ")}.
      </p>
      <Button onClick={onSync}>Đồng bộ Nắm giữ</Button>
    </div>
  );
}

function LogList({ log }: { log: OrderLogEntry[] }) {
  if (log.length === 0) return <p className="m-0 text-muted">Chưa có thao tác nào.</p>;
  return (
    <ul aria-label="Nhật ký lệnh" className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
      {log.map((e) => (
        <li key={e.id} className="flex flex-wrap gap-x-2">
          <span className="font-mono text-muted">{fmtDateTime(e.at)}</span>
          <span>{ACTION_LABEL[e.action]} {e.side ? SIDE_LABEL[e.side] : ""}</span>
          <span className="font-mono font-semibold">{e.symbol}</span>
          {e.quantity != null && <span className="font-mono">{fmtInt(e.quantity)} × {fmtPrice(e.price)}</span>}
          <span className={e.result === "ok" ? "text-pos" : "text-neg"}>{e.result === "ok" ? "Đã gửi" : "Lỗi"}</span>
          {e.message && <span className="text-fg-2">· {e.message}</span>}
          {e.sandbox && <span className="text-event">· Sandbox</span>}
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ trang

type Open =
  | { kind: "otp"; then?: () => void }
  | { kind: "confirm"; check: OrderCheck }
  | { kind: "replace"; order: BrokerOrder }
  | { kind: "cancel"; order: BrokerOrder }
  | { kind: "sync" }
  | null;

export function OrderBookView({ initial }: { initial: TradingStatus }) {
  const [status, setStatus] = useState<TradingStatus>(initial);
  const [book, setBook] = useState<OrderBook | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [version, setVersion] = useState(0);   // tăng sau mỗi lệnh để thẻ Giới hạn an toàn tính lại giá trị đã dùng

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const b = await getDnseOrders();
      setBook(b);
      setStatus(b.status);
      setError(null);
    } catch (err) {
      setError(errMessage(err, "Không tải được sổ lệnh."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initial.connected) getDnseOrders().then((b) => { setBook(b); setStatus(b.status); }, (err) => setError(errMessage(err, "Không tải được sổ lệnh.")));
  }, [initial.connected]);

  function after(partial: Partial<OrderBook>) {
    if (partial.status) setStatus(partial.status);
    setOpen(null);
    setVersion((v) => v + 1);
    void reload();
  }

  const needOtp = (then?: () => void) => setOpen({ kind: "otp", then });

  return (
    <>
      <SetStatus kind="ok" text={status.sandbox ? "DNSE Sandbox" : "DNSE"} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="m-0 w-full text-lg font-semibold sm:w-auto">Sổ lệnh</h1>
        {status.sandbox && (
          <span className="rounded-full border border-event px-2 py-0.5 text-xs font-semibold text-event">Sandbox</span>
        )}
        {status.account_no && <span className="text-[13px] text-muted">Tiểu khoản <span className="font-mono">{status.account_no}</span></span>}
        <span className="text-[13px] text-muted max-sm:w-full sm:ml-auto">
          {status.token_expires ? <>Phiên đặt lệnh đến {fmtDateTime(status.token_expires)}</> : "Chưa nhập OTP"}
        </span>
        {!status.token_expires && status.connected && <Button variant="ghost" onClick={() => needOtp()}>Nhập OTP</Button>}
      </div>

      {!status.connected ? (
        <Card className="gap-2">
          <p className="m-0">Chưa kết nối DNSE.</p>
          <Link href={ACCOUNT_BROKER_HREF} className="text-pos underline">Mở trang Kết nối DNSE</Link>
        </Card>
      ) : (
        <main className="flex flex-col gap-4 sm:gap-5">
          <OrderForm onCheck={(check) => setOpen({ kind: "confirm", check })} />
          <TradingLimitsCard version={version} />
          <Card className="gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-[15px] font-semibold">Lệnh hôm nay</h2>
              <Button variant="ghost" className="ml-auto" disabled={loading} onClick={() => void reload()}>
                {loading ? "Đang tải…" : "Tải lại"}
              </Button>
            </div>
            {error && <p role="alert" className="m-0 text-neg">{error.message}</p>}
            {book && <SyncReminder orders={book.orders} onSync={() => setOpen({ kind: "sync" })} />}
            {book ? (
              <OrdersTable
                orders={book.orders}
                onReplace={(order) => setOpen({ kind: "replace", order })}
                onCancel={(order) => setOpen({ kind: "cancel", order })}
              />
            ) : !error && <p role="status" className="m-0 text-muted">Đang tải sổ lệnh…</p>}
            {book?.unsynced_count === 0 && <p className="m-0 text-xs text-faint">
              Lệnh khớp thì vào <Link href={PORTFOLIO_HREF} className="text-pos underline">Nắm giữ</Link> và bấm Đồng bộ DNSE
              để cập nhật mã, số lượng, giá vốn.
            </p>}
          </Card>
          <Card className="gap-3">
            <h2 className="m-0 text-[15px] font-semibold">Nhật ký</h2>
            <LogList log={book?.log ?? []} />
          </Card>
        </main>
      )}

      {open?.kind === "otp" && (
        <OtpDialog
          sandbox={status.sandbox}
          onClose={() => setOpen(null)}
          onDone={(s) => {
            setStatus(s);
            const then = open.then;
            setOpen(null);
            then?.();
          }}
        />
      )}
      {open?.kind === "confirm" && (
        <ConfirmOrder
          check={open.check}
          onClose={() => setOpen(null)}
          onSent={after}
          onNeedOtp={() => { const check = open.check; needOtp(() => setOpen({ kind: "confirm", check })); }}
        />
      )}
      {open?.kind === "replace" && (
        <ReplaceDialog
          order={open.order}
          onClose={() => setOpen(null)}
          onDone={after}
          onNeedOtp={() => { const order = open.order; needOtp(() => setOpen({ kind: "replace", order })); }}
        />
      )}
      {open?.kind === "sync" && <BrokerSyncDialog fresh onClose={() => setOpen(null)} onDone={() => void reload()} />}
      {open?.kind === "cancel" && (
        <CancelDialog
          order={open.order}
          onClose={() => setOpen(null)}
          onDone={after}
          onNeedOtp={() => { const order = open.order; needOtp(() => setOpen({ kind: "cancel", order })); }}
        />
      )}
    </>
  );
}
