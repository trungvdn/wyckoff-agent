"use client";

// Sổ lệnh DNSE (#20, docs/broker-dnse.md#đặt-lệnh-20): đặt, sửa, hủy lệnh LO cổ phiếu. Chỉ admin; máy chủ phải bật
// WYCKOFF_DNSE_TRADING. Mỗi lệnh qua hai bước: Kiểm tra lệnh (server kiểm tra lô 100, bước giá, trần/sàn, sức mua) rồi
// hộp xác nhận mới gửi. Hệ thống không tự đặt lệnh, không gợi ý mua bán: trang chỉ nhận lệnh người dùng nhập.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import {
  ApiError, cancelDnseOrder, checkDnseOrder, getDnseOrders, placeDnseOrder, replaceDnseOrder, sendDnseOtp, verifyDnseOtp,
} from "@/lib/api";
import { fmtDateTime, fmtInt, fmtMillion, fmtPrice } from "@/lib/format";
import { ACCOUNT_BROKER_HREF, PORTFOLIO_HREF, SYMBOL_RE } from "@/lib/market";
import type { BrokerOrder, OrderBook, OrderCheck, OrderInput, OrderLogEntry, OrderSide, TradingStatus } from "@/lib/types";

const SIDE_LABEL: Record<string, string> = { buy: "Mua", sell: "Bán" };
const ACTION_LABEL: Record<OrderLogEntry["action"], string> = { place: "Đặt", replace: "Sửa", cancel: "Hủy" };
const CHECK_MARK: Record<OrderCheck["checks"][number]["status"], { text: string; cls: string }> = {
  ok: { text: "Đạt", cls: "text-pos" },
  fail: { text: "Không đạt", cls: "text-neg" },
  unknown: { text: "Chưa kiểm tra được", cls: "text-event" },
};

const inputCls =
  "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg outline-none focus:border-muted";

/** "27,05" hoặc "27.05" -> 27.05; không hợp lệ -> null. */
function parsePrice(raw: string): number | null {
  const v = Number(raw.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

function errMessage(err: unknown, fallback: string): { message: string; code?: string } {
  return err instanceof ApiError ? { message: err.message, code: err.code } : { message: fallback };
}

/** Hộp thoại gốc `<dialog>` mở bằng showModal như các hộp khác của Danh mục. */
function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      className="m-auto w-[520px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] font-semibold">{label}</p>
        {children}
      </div>
    </dialog>
  );
}

// ------------------------------------------------------------------ OTP

function OtpDialog({ sandbox, onClose, onDone }: { sandbox: boolean; onClose: () => void; onDone: (s: TradingStatus) => void }) {
  const [type, setType] = useState<"email" | "smart">("email");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await sendDnseOtp();
      setNote(sandbox ? "Sandbox không gửi email thật: nhập mã 666666." : "DNSE đã gửi mã OTP tới email đăng ký tài khoản DNSE.");
    } catch (err) {
      setError(errMessage(err, "Không gửi được OTP.").message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await verifyDnseOtp(type, code.trim()));
    } catch (err) {
      setError(errMessage(err, "Không xác thực được OTP.").message);
      setBusy(false);
    }
  }

  return (
    <Modal label="Nhập OTP để đặt lệnh" onClose={onClose}>
      <p className="m-0 text-xs text-muted">
        Phiên đặt lệnh của DNSE hiệu lực 8 giờ. Mã OTP chỉ dùng một lần, hệ thống không lưu mã này.
      </p>
      {sandbox && (
        <p className="m-0 text-xs text-event">
          Sandbox: DNSE không gửi OTP thật qua email hay app. Dùng mã cố định 666666 cho cả Email OTP và Smart OTP.
        </p>
      )}
      <form onSubmit={(e) => void verify(e)} className="flex flex-col gap-3">
        <fieldset className="m-0 flex flex-wrap gap-4 border-0 p-0">
          <legend className="sr-only">Phương thức OTP</legend>
          {(["email", "smart"] as const).map((t) => (
            <label key={t} className="inline-flex items-center gap-2">
              <input type="radio" name="otp-type" checked={type === t} onChange={() => setType(t)} className="accent-pos" />
              {t === "email" ? "Email OTP" : "Smart OTP (app DNSE)"}
            </label>
          ))}
        </fieldset>
        {type === "email" && (
          <div>
            <Button variant="ghost" disabled={busy} onClick={() => void send()}>Gửi mã qua email</Button>
          </div>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Mã OTP</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            className={cx(inputCls, "font-mono")}
          />
        </label>
        {note && <p role="status" className="m-0 text-muted">{note}</p>}
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={busy || code.trim().length < 4}>{busy ? "Đang xác thực…" : "Xác nhận OTP"}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ xác nhận lệnh

function CheckList({ check }: { check: OrderCheck }) {
  return (
    <ul aria-label="Kiểm tra trước khi gửi" className="m-0 flex list-none flex-col gap-1 p-0">
      {check.checks.map((c) => (
        <li key={c.name} className="flex flex-wrap gap-x-2">
          <span className="min-w-24 text-muted">{c.label}</span>
          <span className={CHECK_MARK[c.status].cls}>{CHECK_MARK[c.status].text}</span>
          <span className="text-fg-2">· {c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

function ConfirmOrder({
  check, onClose, onSent, onNeedOtp,
}: { check: OrderCheck; onClose: () => void; onSent: (book: Partial<OrderBook>) => void; onNeedOtp: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const res = await placeDnseOrder({ symbol: check.symbol, side: check.side, price: check.price, quantity: check.quantity });
      onSent({ log: res.log, status: res.status });
    } catch (err) {
      const e = errMessage(err, "Không gửi được lệnh.");
      if (e.code === "dnse_otp_required") onNeedOtp();
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Modal label="Xác nhận lệnh" onClose={onClose}>
      {check.sandbox && <p className="m-0 text-xs text-event">Sandbox: lệnh và tiền là giả lập của DNSE.</p>}
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">Lệnh</dt>
        <dd className={cx("m-0 font-semibold", check.side === "buy" ? "text-pos" : "text-neg")}>
          {SIDE_LABEL[check.side]} LO <span className="font-mono">{check.symbol}</span>
        </dd>
        <dt className="text-muted">Giá</dt>
        <dd className="m-0 font-mono">{fmtPrice(check.price)}</dd>
        <dt className="text-muted">Khối lượng</dt>
        <dd className="m-0 font-mono">{fmtInt(check.quantity)} cổ phiếu</dd>
        <dt className="text-muted">Giá trị</dt>
        <dd className="m-0 font-mono">{fmtMillion(check.value * 1000)} (chưa gồm phí, thuế)</dd>
        <dt className="text-muted">Tiểu khoản</dt>
        <dd className="m-0 font-mono">{check.account_no} · {check.loan_package.name}</dd>
        {check.reference != null && (
          <>
            <dt className="text-muted">TC / trần / sàn</dt>
            <dd className="m-0 font-mono">{fmtPrice(check.reference)} / {fmtPrice(check.ceiling)} / {fmtPrice(check.floor)}</dd>
          </>
        )}
      </dl>
      <CheckList check={check} />
      {check.blocked && <p role="alert" className="m-0 text-neg">Lệnh có mục không đạt nên chưa gửi được. Sửa lệnh rồi kiểm tra lại.</p>}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>Hủy</Button>
        <Button disabled={busy || check.blocked} onClick={() => void send()}>
          {busy ? "Đang gửi…" : `Gửi lệnh ${SIDE_LABEL[check.side].toLowerCase()}`}
        </Button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ form đặt lệnh

function OrderForm({ onCheck }: { onCheck: (c: OrderCheck) => void }) {
  const [symbol, setSymbol] = useState("");
  const [side, setSide] = useState<OrderSide>("buy");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("100");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const s = symbol.trim().toUpperCase();
    const p = parsePrice(price);
    const q = Number(quantity);
    if (!SYMBOL_RE.test(s)) return setError("Mã cổ phiếu gồm 3–10 ký tự chữ hoặc số, ví dụ HPG.");
    if (p == null) return setError("Nhập giá theo nghìn đồng, ví dụ 27,05.");
    if (!Number.isInteger(q) || q <= 0) return setError("Khối lượng là số nguyên dương.");
    setBusy(true);
    setError(null);
    try {
      const order: OrderInput = { symbol: s, side, price: p, quantity: q };
      onCheck(await checkDnseOrder(order));
    } catch (err) {
      setError(errMessage(err, "Không kiểm tra được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={(e) => void submit(e)} aria-label="Đặt lệnh" className="flex flex-col gap-3">
        <div className="flex gap-1" role="group" aria-label="Chiều lệnh">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={cx(
                "h-11 flex-1 cursor-pointer rounded-lg border text-sm font-semibold",
                side === s
                  ? s === "buy" ? "border-pos bg-pos-soft text-pos" : "border-neg bg-neg-soft text-neg"
                  : "border-line-strong bg-transparent text-muted",
              )}
            >
              {SIDE_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Mã</span>
            <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} maxLength={10}
              autoComplete="off" className={cx(inputCls, "font-mono uppercase")} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Giá (nghìn đồng)</span>
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="27,05"
              className={cx(inputCls, "font-mono")} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Khối lượng</span>
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} type="number" min={100} step={100}
              className={cx(inputCls, "font-mono")} />
          </label>
        </div>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-faint">Chỉ lệnh LO, lô 100. Lệnh được kiểm tra rồi mới hiện hộp xác nhận.</span>
          <Button type="submit" disabled={busy}>{busy ? "Đang kiểm tra…" : "Kiểm tra lệnh"}</Button>
        </div>
      </form>
    </Card>
  );
}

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
              <td className="px-2 py-2 text-right font-mono">{fmtInt(o.filled)}</td>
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
  | null;

export function OrderBookView({ initial }: { initial: TradingStatus }) {
  const [status, setStatus] = useState<TradingStatus>(initial);
  const [book, setBook] = useState<OrderBook | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<Open>(null);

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
          <Card className="gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-[15px] font-semibold">Lệnh hôm nay</h2>
              <Button variant="ghost" className="ml-auto" disabled={loading} onClick={() => void reload()}>
                {loading ? "Đang tải…" : "Tải lại"}
              </Button>
            </div>
            {error && <p role="alert" className="m-0 text-neg">{error.message}</p>}
            {book ? (
              <OrdersTable
                orders={book.orders}
                onReplace={(order) => setOpen({ kind: "replace", order })}
                onCancel={(order) => setOpen({ kind: "cancel", order })}
              />
            ) : !error && <p role="status" className="m-0 text-muted">Đang tải sổ lệnh…</p>}
            <p className="m-0 text-xs text-faint">
              Lệnh khớp thì vào <Link href={PORTFOLIO_HREF} className="text-pos underline">Nắm giữ</Link> và bấm Đồng bộ DNSE
              để cập nhật mã, số lượng, giá vốn.
            </p>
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
