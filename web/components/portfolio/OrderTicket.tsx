"use client";

// Phần đặt lệnh dùng chung (#20, docs/broker-dnse.md#đặt-lệnh-20): form, hộp xác nhận, OTP. Sổ lệnh dùng form đầy đủ;
// trang Cổ phiếu (#72) mở OrderTicketDialog với mã điền sẵn. Mọi lệnh qua Kiểm tra lệnh (server kiểm tra lô 100, bước giá,
// trần/sàn, sức mua) rồi hộp xác nhận mới gửi. Không điền giá hay khối lượng từ tín hiệu Wyckoff, không gợi ý mua bán.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { ApiError, checkDnseOrder, placeDnseOrder, sendDnseOtp, verifyDnseOtp } from "@/lib/api";
import { fmtDateTime, fmtInt, fmtMillion, fmtPrice } from "@/lib/format";
import { ORDER_BOOK_HREF, SYMBOL_RE } from "@/lib/market";
import type { OrderBook, OrderCheck, OrderInput, OrderSide, TradingStatus } from "@/lib/types";
import { SellRules } from "./SellRules";

export const SIDE_LABEL: Record<string, string> = { buy: "Mua", sell: "Bán" };
const CHECK_MARK: Record<OrderCheck["checks"][number]["status"], { text: string; cls: string }> = {
  ok: { text: "Đạt", cls: "text-pos" },
  fail: { text: "Không đạt", cls: "text-neg" },
  unknown: { text: "Chưa kiểm tra được", cls: "text-event" },
};

export const inputCls =
  "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg outline-none focus:border-muted";

/** "27,05" hoặc "27.05" -> 27.05; không hợp lệ -> null. */
export function parsePrice(raw: string): number | null {
  const v = Number(raw.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function errMessage(err: unknown, fallback: string): { message: string; code?: string } {
  return err instanceof ApiError ? { message: err.message, code: err.code } : { message: fallback };
}

/** Hộp thoại gốc `<dialog>` mở bằng showModal như các hộp khác của Danh mục. */
export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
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

export function OtpDialog({ sandbox, onClose, onDone }: { sandbox: boolean; onClose: () => void; onDone: (s: TradingStatus) => void }) {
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

export function CheckList({ check }: { check: OrderCheck }) {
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

export function ConfirmOrder({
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

/** Form đặt lệnh của Sổ lệnh. Trang Cổ phiếu (#72) truyền `initialSymbol` (khóa lại bằng `lockSymbol`) và chiều lệnh
 *  theo nút đã bấm; giá luôn để trống, khối lượng mặc định 100: không điền gì từ tín hiệu Wyckoff. `bare`: không bọc Card. */
export function OrderForm({ onCheck, initialSymbol = "", initialSide = "buy", lockSymbol = false, bare = false, onClose }: {
  onCheck: (c: OrderCheck) => void;
  initialSymbol?: string;
  initialSide?: OrderSide;
  lockSymbol?: boolean;
  bare?: boolean;
  /** Có thì hiện nút Đóng cạnh Kiểm tra lệnh (hộp đặt lệnh ở trang Cổ phiếu) */
  onClose?: () => void;
}) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [side, setSide] = useState<OrderSide>(initialSide);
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

  const form = (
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
            readOnly={lockSymbol} autoComplete="off"
            className={cx(inputCls, "font-mono uppercase", lockSymbol && "border-line text-fg-2 focus:border-line")} />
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
      {side === "sell" && <SellRules symbol={symbol.trim().toUpperCase()} immediate={lockSymbol} />}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-faint">Chỉ lệnh LO, lô 100. Lệnh được kiểm tra rồi mới hiện hộp xác nhận.</span>
        <span className="flex gap-2 max-sm:w-full max-sm:justify-end">
          {onClose && <Button variant="ghost" onClick={onClose}>Đóng</Button>}
          <Button type="submit" disabled={busy}>{busy ? "Đang kiểm tra…" : "Kiểm tra lệnh"}</Button>
        </span>
      </div>
    </form>
  );
  return bare ? form : <Card>{form}</Card>;
}

// ------------------------------------------------------------------ hộp đặt lệnh ở trang Cổ phiếu (#72)

type Step = { kind: "otp"; then?: () => void } | { kind: "confirm"; check: OrderCheck } | null;

/** Hộp "Đặt lệnh <mã>": form của Sổ lệnh với mã khóa sẵn, rồi Kiểm tra lệnh → Xác nhận → (OTP nếu cần) → Gửi.
 *  Hộp xác nhận và OTP mở chồng lên hộp này nên đóng chúng thì giá, khối lượng vừa nhập vẫn còn. */
export function OrderTicketDialog({ symbol, side, status, onClose, onStatus }: {
  symbol: string;
  side: OrderSide;
  status: TradingStatus;
  onClose: () => void;
  onStatus: (s: TradingStatus) => void;
}) {
  const [step, setStep] = useState<Step>(null);
  const [sent, setSent] = useState<OrderCheck | null>(null);
  const [round, setRound] = useState(0); // Đặt lệnh khác: dựng lại form trống
  const needOtp = (then?: () => void) => setStep({ kind: "otp", then });

  return (
    <>
      <Modal label={`Đặt lệnh ${symbol}`} onClose={onClose}>
        <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {status.sandbox && <span className="rounded-full border border-event px-2 py-0.5 font-semibold text-event">Sandbox</span>}
          {status.account_no && <span>Tiểu khoản <span className="font-mono">{status.account_no}</span></span>}
          <span>{status.token_expires ? <>Phiên đặt lệnh đến {fmtDateTime(status.token_expires)}</> : "Chưa nhập OTP: hệ thống hỏi OTP khi gửi lệnh"}</span>
        </p>
        {sent ? (
          <div role="status" className="flex flex-col gap-2">
            <p className="m-0">
              Đã gửi lệnh <span className={sent.side === "buy" ? "text-pos" : "text-neg"}>{SIDE_LABEL[sent.side]}</span> LO{" "}
              <span className="font-mono font-semibold">{sent.symbol}</span> {fmtInt(sent.quantity)} cổ phiếu giá{" "}
              <span className="font-mono">{fmtPrice(sent.price)}</span> tới DNSE.
            </p>
            <p className="m-0 text-xs text-muted">
              Xem trạng thái khớp, sửa hoặc hủy lệnh ở <Link href={ORDER_BOOK_HREF} className="text-pos underline">Sổ lệnh</Link>.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { setSent(null); setRound((r) => r + 1); }}>Đặt lệnh khác</Button>
              <Button onClick={onClose}>Đóng</Button>
            </div>
          </div>
        ) : (
          <>
            <OrderForm key={round} bare lockSymbol initialSymbol={symbol} initialSide={side} onClose={onClose}
              onCheck={(check) => setStep({ kind: "confirm", check })} />
          </>
        )}
      </Modal>
      {step?.kind === "confirm" && (
        <ConfirmOrder
          check={step.check}
          onClose={() => setStep(null)}
          onSent={(partial) => {
            if (partial.status) onStatus(partial.status);
            setSent(step.check);
            setStep(null);
          }}
          onNeedOtp={() => { const check = step.check; needOtp(() => setStep({ kind: "confirm", check })); }}
        />
      )}
      {step?.kind === "otp" && (
        <OtpDialog
          sandbox={status.sandbox}
          onClose={() => setStep(null)}
          onDone={(s) => {
            onStatus(s);
            const then = step.then;
            setStep(null);
            then?.();
          }}
        />
      )}
    </>
  );
}

