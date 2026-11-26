"use client";

// Form đặt lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#quy-tắc-đặt-lệnh-oms). Dùng lại ô nhập, cách đọc giá
// và hộp thoại của form lệnh DNSE (#20). Server kiểm tra lô 100, bước giá, trần sàn, sức mua; form chỉ hiển thị.
// Không điền sẵn giá hay khối lượng từ tín hiệu Wyckoff, không gợi ý mua bán.
import { useEffect, useId, useState } from "react";
import { Modal, errMessage, inputCls, parsePrice } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { checkPaperOrder, getPaperQuote, placePaperOrder } from "@/lib/api";
import { boardPriceInput, fmtBoardPrice, fmtDate, fmtDec2, fmtInt, fmtMoney, fmtTime } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import type { PaperCheck, PaperKind, PaperOrderInput, PaperOverview, PaperQuote, PaperSide } from "@/lib/types";
import { estimateOrder, stepQty } from "./estimate";
import { Term } from "./glossary";
import { usePaperAccount } from "./PaperAccount";
import { PaperRules } from "./PaperRules";

const KIND_LABEL: Record<PaperKind, string> = { LO: "LO (giới hạn)", ATO: "ATO (mở cửa)", ATC: "ATC (đóng cửa)" };

const priceInput = boardPriceInput;

export function PaperTicket({ symbol, onSymbol, account, onPlaced, pick }: {
  symbol: string;
  onSymbol: (s: string) => void;
  account: PaperOverview;
  onPlaced: () => void;
  /** Giá bấm ở khung Bước giá (#89); `n` tăng mỗi lần bấm để bấm lại cùng giá vẫn điền */
  pick?: { price: number; n: number } | null;
}) {
  const paperAccount = usePaperAccount();
  const [raw, setRaw] = useState(symbol);
  const [side, setSide] = useState<PaperSide>("buy");
  const [kind, setKind] = useState<PaperKind>("LO");
  // nhãn gắn ô nhập bằng htmlFor: dấu (?) là <button>, đặt trong <label> thì nhãn gắn vào nút thay vì ô nhập
  const fieldId = useId();
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  // Báo giá và kết quả kiểm tra gắn với đầu vào lúc lấy; đầu vào đổi thì coi như chưa có (không reset trong effect)
  const [quoted, setQuoted] = useState<{ key: string; quote: PaperQuote | null; error: string | null } | null>(null);
  const [checked, setChecked] = useState<{ key: string; check: PaperCheck } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [tag, setTag] = useState<string | null>(null);

  // Đổi chiều lệnh thì bỏ lý do đã chọn (mỗi chiều một danh sách)
  const [prevSide, setPrevSide] = useState(side);
  if (side !== prevSide) {
    setPrevSide(side);
    setTag(null);
  }

  // Mã đổi từ ngoài (bấm dòng danh mục): cập nhật ô nhập ngay trong lúc render
  const [prevSymbol, setPrevSymbol] = useState(symbol);
  if (symbol !== prevSymbol) {
    setPrevSymbol(symbol);
    setRaw(symbol);
  }

  // Bấm giá ở khung Bước giá: điền vào ô Giá, chuyển về lệnh LO
  const [prevPick, setPrevPick] = useState(pick?.n ?? 0);
  if (pick && pick.n !== prevPick) {
    setPrevPick(pick.n);
    setKind("LO");
    setPrice(priceInput(pick.price));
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
    return { symbol, side, kind, price: p, quantity: q, tag };
  };

  // Tổng tiền dự kiến phía trên nút Kiểm tra lệnh: cùng công thức phí, thuế của server (estimate.ts); tiền phong tỏa thật
  // do server tính khi kiểm tra. Mua ATO, ATC tính theo giá trần như tiền phong tỏa, bán ATO, ATC theo tham chiếu.
  const priceK = kind === "LO" ? parsePrice(price) : null;
  const qtyN = Number(qty.replace(/\./g, ""));
  const qtyOk = Number.isInteger(qtyN) && qtyN > 0;
  const valueK = kind === "LO" ? priceK : side === "buy" ? quote?.ceiling ?? null : quote?.ref ?? null;
  const est = valueK != null && qtyOk
    ? estimateOrder(side, valueK, qtyN, account.config.fee_pct, account.config.sell_tax_pct) : null;
  // Gợi ý trong ô giá: đóng cửa phiên mới nhất, nằm ngoài biên độ phiên áp dụng thì lấy giá tham chiếu
  const suggest = quote
    ? (quote.last_close != null && quote.last_close >= quote.floor && quote.last_close <= quote.ceiling ? quote.last_close : quote.ref)
    : null;
  const band = priceK != null && quote
    ? priceK > quote.ceiling ? { label: "trần", to: quote.ceiling, dir: "Cao hơn" }
      : priceK < quote.floor ? { label: "sàn", to: quote.floor, dir: "Thấp hơn" } : null
    : null;
  const tags = account.config.reason_tags?.[side] ?? [];
  const tagLabel = tags.find((t) => t.id === tag)?.label;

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
      setTag(null);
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
        <div role="group" aria-label="Chiều lệnh" className="grid grid-cols-2 gap-3">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={cx("h-11 cursor-pointer rounded-lg text-sm font-semibold transition-opacity",
                s === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg",
                side === s ? "opacity-100 ring-2 ring-fg/60 ring-offset-2 ring-offset-surface" : "opacity-45 hover:opacity-75")}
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
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span className="flex items-center gap-1"><label htmlFor={`${fieldId}-kind`}>Loại lệnh</label> <Term k="kind" /></span>
            <select id={`${fieldId}-kind`} className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as PaperKind)}>
              {(["LO", "ATO", "ATC"] as const).map((k) => (
                <option key={k} value={k} disabled={!kinds.includes(k)}>{KIND_LABEL[k]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span className="flex items-center gap-1"><label htmlFor={`${fieldId}-price`}>Giá (nghìn đồng)</label> <Term k="price" /></span>
            <input id={`${fieldId}-price`} className={cx(inputCls, band && "border-neg focus:border-neg")} inputMode="decimal"
              value={kind === "LO" ? price : ""} disabled={kind !== "LO"} aria-invalid={band ? true : undefined}
              aria-describedby="paper-price-hint"
              placeholder={kind !== "LO" ? kind : suggest != null ? fmtBoardPrice(suggest) : ""} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span className="flex items-center gap-1"><label htmlFor={`${fieldId}-qty`}>Khối lượng (cổ phiếu)</label> <Term k="lot" /></span>
            <div className="flex">
              <button type="button" aria-label="Giảm 100 cổ phiếu" onClick={() => setQty(stepQty(qty, -1))}
                className="w-9 flex-none cursor-pointer rounded-l-lg border border-r-0 border-line-strong bg-sunken text-base text-fg hover:bg-raised">−</button>
              <input id={`${fieldId}-qty`} className={cx(inputCls, "min-w-0 rounded-none text-center")} inputMode="numeric" value={qty}
                placeholder="100" aria-describedby={`${fieldId}-qty-hint`} onChange={(e) => setQty(e.target.value)} />
              <button type="button" aria-label="Tăng 100 cổ phiếu" onClick={() => setQty(stepQty(qty, 1))}
                className="w-9 flex-none cursor-pointer rounded-r-lg border border-l-0 border-line-strong bg-sunken text-base text-fg hover:bg-raised">+</button>
            </div>
            <span id={`${fieldId}-qty-hint`} className="text-faint">Bội số của 100 (tối thiểu 100)</span>
          </div>
          <div id="paper-price-hint" aria-live="polite" className="col-span-2 -mt-1 flex flex-col gap-1 text-xs">
            {band ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 text-neg">
                {band.dir} giá {band.label} {fmtBoardPrice(band.to)}.
                <button type="button" onClick={() => setPrice(priceInput(band.to))}
                  className="cursor-pointer rounded border border-neg px-1.5 py-0.5 text-neg hover:bg-neg-soft">
                  Đặt bằng giá {band.label}
                </button>
              </p>
            ) : null}
          </div>
        </div>
        {quote && (
          <dl className="m-0 grid grid-cols-3 gap-2 text-xs">
            <div><dt className="flex items-center gap-1 text-muted">Tham chiếu <Term k="ref" /></dt><dd className="m-0 font-mono text-flat tabular-nums">{fmtBoardPrice(quote.ref)}</dd></div>
            <div><dt className="flex items-center gap-1 text-muted">Trần <Term k="ceiling" /></dt><dd className="m-0 font-mono text-ceiling tabular-nums">{fmtBoardPrice(quote.ceiling)}</dd></div>
            <div><dt className="flex items-center gap-1 text-muted">Sàn <Term k="floor" /></dt><dd className="m-0 font-mono text-floor tabular-nums">{fmtBoardPrice(quote.floor)}</dd></div>
            <p className="col-span-3 m-0 text-muted">
              {quote.exchange} · phiên {fmtDate(quote.session_day)}, khớp với giá từ {fmtTime(quote.not_before).slice(0, 5)}
            </p>
          </dl>
        )}
        {quoteError && <p role="alert" className="m-0 text-xs text-neg">{quoteError}</p>}
        <p className="m-0 text-xs text-muted">
          {side === "buy"
            ? <span className="inline-flex flex-wrap items-center gap-1">Sức mua <Term k="buyingPower" /> <span className="font-mono text-fg tabular-nums">{fmtMoney(account.available_cash)}</span></span>
            : <span className="inline-flex flex-wrap items-center gap-1">Khả dụng <Term k="available" /> <span className="font-mono text-fg tabular-nums">{fmtInt(pos?.available ?? 0)}</span> cp
              {pos?.pending ? <>, chờ về <Term k="pending" /> <span className="font-mono tabular-nums">{fmtInt(pos.pending)}</span> cp</> : null}</span>}
        </p>
        {tags.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span id="paper-reason-h" className="flex items-center gap-1 text-xs text-muted">
              Lý do vào lệnh (không bắt buộc) <Term k="reason" />
            </span>
            <div role="group" aria-labelledby="paper-reason-h" className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <button key={t.id} type="button" aria-pressed={tag === t.id} onClick={() => setTag(tag === t.id ? null : t.id)}
                  className={cx("min-h-8 cursor-pointer rounded-full border px-3 text-xs transition-colors",
                    tag === t.id ? "border-event bg-event-soft text-event" : "border-line-strong text-fg-2 hover:border-muted")}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}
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
        {est && !band && (
          <dl aria-label="Tổng tiền dự kiến" className="m-0 flex flex-col gap-1 rounded-lg border border-line bg-sunken px-3 py-2 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Giá trị lệnh</dt>
              <dd className="m-0 text-right font-mono text-fg tabular-nums">
                {fmtMoney(est.value)} <span className="text-muted">({fmtInt(Math.round(est.priceK * 1000))} × {fmtInt(qtyN)}{kind !== "LO" && (side === "buy" ? ", giá trần" : ", tham chiếu")})</span>
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Phí tạm tính ({fmtDec2(account.config.fee_pct)}%)</dt>
              <dd className="m-0 font-mono text-fg tabular-nums">{fmtMoney(est.fee)}</dd>
            </div>
            {side === "sell" && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Thuế bán ({fmtDec2(account.config.sell_tax_pct)}%)</dt>
                <dd className="m-0 font-mono text-fg tabular-nums">{fmtMoney(est.tax)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-line pt-1">
              <dt className="font-semibold text-fg">{side === "buy" ? "Tổng tiền cần có" : "Tiền nhận về dự kiến"}</dt>
              <dd className="m-0 font-mono font-semibold text-fg tabular-nums">{fmtMoney(est.total)}</dd>
            </div>
          </dl>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="ghost" disabled={busy}>Kiểm tra lệnh</Button>
          <Button disabled={busy || !check?.ok || !!band} onClick={() => setConfirming(true)}>Đặt lệnh</Button>
        </div>
        {confirming && check && (
          <Modal label="Xác nhận lệnh giả lập" onClose={() => setConfirming(false)}>
            <p className="m-0">
              {side === "buy" ? "Mua" : "Bán"} {fmtInt(Number(qty.replace(/\./g, "")))} {symbol} · {kind === "LO" ? `giá ${price}` : kind} · phiên {fmtDate(check.quote.session_day)}
            </p>
            <p className="m-0 text-muted">Lý do: {tagLabel ?? "Không ghi"}</p>
            <p className="m-0 text-muted">
              {side === "buy" ? `Phong tỏa ${fmtMoney(check.lock_vnd)} (gồm phí) tới khi khớp sau phiên.` : `Phong tỏa ${fmtInt(check.lock_shares)} cổ phiếu tới khi khớp sau phiên.`} Tiền ảo, không phải lệnh thật.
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
