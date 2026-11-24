"use client";

// Form đặt lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#quy-tắc-đặt-lệnh-oms). Dùng lại ô nhập, cách đọc giá
// và hộp thoại của form lệnh DNSE (#20). Server kiểm tra lô 100, bước giá, trần sàn, sức mua; form chỉ hiển thị.
// Không điền sẵn giá hay khối lượng từ tín hiệu Wyckoff, không gợi ý mua bán.
import { useEffect, useState } from "react";
import { Modal, errMessage, inputCls, parsePrice } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { checkPaperOrder, getPaperQuote, placePaperOrder } from "@/lib/api";
import { fmtDate, fmtInt, fmtPrice, fmtTime, fmtVnd } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import type { PaperCheck, PaperKind, PaperOrderInput, PaperOverview, PaperQuote, PaperSide } from "@/lib/types";
import { usePaperAccount } from "./PaperAccount";
import { PaperRules } from "./PaperRules";

const KIND_LABEL: Record<PaperKind, string> = { LO: "LO (giới hạn)", ATO: "ATO (mở cửa)", ATC: "ATC (đóng cửa)" };

export function PaperTicket({ symbol, onSymbol, account, onPlaced }: {
  symbol: string;
  onSymbol: (s: string) => void;
  account: PaperOverview;
  onPlaced: () => void;
}) {
  const paperAccount = usePaperAccount();
  const [raw, setRaw] = useState(symbol);
  const [side, setSide] = useState<PaperSide>("buy");
  const [kind, setKind] = useState<PaperKind>("LO");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  // Báo giá và kết quả kiểm tra gắn với đầu vào lúc lấy; đầu vào đổi thì coi như chưa có (không reset trong effect)
  const [quoted, setQuoted] = useState<{ key: string; quote: PaperQuote | null; error: string | null } | null>(null);
  const [checked, setChecked] = useState<{ key: string; check: PaperCheck } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Mã đổi từ ngoài (bấm dòng danh mục): cập nhật ô nhập ngay trong lúc render
  const [prevSymbol, setPrevSymbol] = useState(symbol);
  if (symbol !== prevSymbol) {
    setPrevSymbol(symbol);
    setRaw(symbol);
  }

  const quoteKey = `${symbol}|${kind}`;
  useEffect(() => {
    if (!SYMBOL_RE.test(symbol)) return;
    const ctrl = new AbortController();
    getPaperQuote(symbol, kind, ctrl.signal)
      .then((q) => {
        setQuoted({ key: `${symbol}|${kind}`, quote: q, error: null });
        if (!q.kinds.includes(kind)) setKind("LO");
      })
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.name === "AbortError")) {
          setQuoted({ key: `${symbol}|${kind}`, quote: null, error: errMessage(err, "Không lấy được giá tham chiếu.").message });
        }
      });
    return () => ctrl.abort();
  }, [symbol, kind]);
  const quote = quoted?.key === quoteKey ? quoted.quote : null;
  const quoteError = quoted?.key === quoteKey ? quoted.error : null;

  // Đổi bất kỳ ô nào thì kết quả kiểm tra cũ không còn đúng
  const checkKey = JSON.stringify([symbol, side, kind, price, qty]);
  const check = checked?.key === checkKey ? checked.check : null;
  const setCheck = (c: PaperCheck | null) => setChecked(c ? { key: checkKey, check: c } : null);

  const pos = account.positions.find((p) => p.symbol === symbol);
  const input = (): PaperOrderInput | null => {
    const q = Number(qty.replace(/\./g, ""));
    const p = kind === "LO" ? parsePrice(price) : null;
    if (!SYMBOL_RE.test(symbol) || !Number.isInteger(q) || q <= 0 || (kind === "LO" && p == null)) return null;
    return { symbol, side, kind, price: p, quantity: q };
  };

  function commitSymbol() {
    const s = raw.trim().toUpperCase();
    if (SYMBOL_RE.test(s) && s !== symbol) onSymbol(s);
  }

  async function runCheck(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNote(null);
    const body = input();
    if (!body) {
      setError(kind === "LO" ? "Nhập mã, giá và khối lượng." : "Nhập mã và khối lượng.");
      return;
    }
    setBusy(true);
    try {
      setCheck(await checkPaperOrder(body, paperAccount));
    } catch (err) {
      setError(errMessage(err, "Không kiểm tra được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  async function place() {
    const body = input();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      const o = await placePaperOrder(body, paperAccount);
      setConfirming(false);
      setCheck(null);
      setQty("");
      setNote(`Đã nhận lệnh ${side === "buy" ? "mua" : "bán"} ${fmtInt(o.quantity)} ${o.symbol}, khớp sau phiên ${fmtDate(o.session_date)}.`);
      onPlaced();
    } catch (err) {
      setConfirming(false);
      setError(errMessage(err, "Không đặt được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  const kinds = quote?.kinds ?? ["LO"];
  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={runCheck} className="flex flex-col gap-3" aria-label="Đặt lệnh giả lập">
        <div role="group" aria-label="Chiều lệnh" className="grid grid-cols-2 gap-1">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={cx("h-11 cursor-pointer rounded-lg border text-sm font-semibold transition-colors",
                side === s ? (s === "buy" ? "border-pos bg-pos-soft text-pos-hover" : "border-neg bg-neg-soft text-neg") : "border-line-strong text-fg-2 hover:border-muted")}
            >
              {s === "buy" ? "Mua" : "Bán"}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Mã
            <input className={cx(inputCls, "uppercase")} value={raw} maxLength={10} autoComplete="off"
              onChange={(e) => setRaw(e.target.value)} onBlur={commitSymbol}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitSymbol(); } }} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Loại lệnh
            <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as PaperKind)}>
              {(["LO", "ATO", "ATC"] as const).map((k) => (
                <option key={k} value={k} disabled={!kinds.includes(k)}>{KIND_LABEL[k]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Giá (nghìn đồng)
            <input className={inputCls} inputMode="decimal" value={kind === "LO" ? price : ""} disabled={kind !== "LO"}
              placeholder={kind === "LO" ? "27,05" : kind} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Khối lượng (lô 100)
            <input className={inputCls} inputMode="numeric" value={qty} placeholder="100" onChange={(e) => setQty(e.target.value)} />
          </label>
        </div>
        {quote && (
          <dl className="m-0 grid grid-cols-3 gap-2 text-xs">
            <div><dt className="text-muted">Tham chiếu</dt><dd className="m-0 font-mono text-event tabular-nums">{fmtPrice(quote.ref)}</dd></div>
            <div><dt className="text-muted">Trần</dt><dd className="m-0 font-mono text-fg tabular-nums">{fmtPrice(quote.ceiling)}</dd></div>
            <div><dt className="text-muted">Sàn</dt><dd className="m-0 font-mono text-fg tabular-nums">{fmtPrice(quote.floor)}</dd></div>
            <p className="col-span-3 m-0 text-muted">
              {quote.exchange} · phiên {fmtDate(quote.session_day)}, khớp với giá từ {fmtTime(quote.not_before).slice(0, 5)}
            </p>
          </dl>
        )}
        {quoteError && <p role="alert" className="m-0 text-xs text-neg">{quoteError}</p>}
        <p className="m-0 text-xs text-muted">
          {side === "buy"
            ? <>Sức mua <span className="font-mono text-fg tabular-nums">{fmtVnd(account.available_cash)}</span></>
            : <>Khả dụng <span className="font-mono text-fg tabular-nums">{fmtInt(pos?.available ?? 0)}</span> cp{pos?.pending ? `, chờ về ${fmtInt(pos.pending)} cp` : ""}</>}
        </p>
        {check && (
          <ul aria-label="Kết quả kiểm tra lệnh" className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
            {check.checks.map((c) => (
              <li key={c.name} className="flex gap-2">
                <span className={cx("w-20 flex-none font-semibold", c.status === "ok" ? "text-pos" : "text-neg")}>{c.status === "ok" ? "Đạt" : "Không đạt"}</span>
                <span className="text-fg-2">{c.label}: {c.detail}</span>
              </li>
            ))}
          </ul>
        )}
        {error && <p role="alert" className="m-0 text-xs text-neg">{error}</p>}
        {note && <p role="status" className="m-0 text-xs text-pos">{note}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="ghost" disabled={busy}>Kiểm tra lệnh</Button>
          <Button disabled={busy || !check?.ok} onClick={() => setConfirming(true)}>Đặt lệnh</Button>
        </div>
        {confirming && check && (
          <Modal label="Xác nhận lệnh giả lập" onClose={() => setConfirming(false)}>
            <p className="m-0">
              {side === "buy" ? "Mua" : "Bán"} {fmtInt(Number(qty.replace(/\./g, "")))} {symbol} · {kind === "LO" ? `giá ${price}` : kind} · phiên {fmtDate(check.quote.session_day)}
            </p>
            <p className="m-0 text-muted">
              {side === "buy" ? `Phong tỏa ${fmtVnd(check.lock_vnd)} (gồm phí) tới khi khớp sau phiên.` : `Phong tỏa ${fmtInt(check.lock_shares)} cổ phiếu tới khi khớp sau phiên.`} Tiền ảo, không phải lệnh thật.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirming(false)}>Quay lại</Button>
              <Button disabled={busy} onClick={place}>Xác nhận đặt lệnh</Button>
            </div>
          </Modal>
        )}
      </form>
      {/* Ngoài form lệnh: hộp thoại thêm quy tắc có form riêng, form lồng nhau sẽ gửi cả form ngoài */}
      {side === "sell" && <PaperRules symbol={symbol} onChanged={onPlaced} />}
    </div>
  );
}
