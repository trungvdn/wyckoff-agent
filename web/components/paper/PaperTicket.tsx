"use client";

// Form đặt lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#quy-tắc-đặt-lệnh-oms). Dùng lại ô nhập, cách đọc giá
// và hộp thoại của form lệnh DNSE (#20). Server kiểm tra lô 100, bước giá, trần sàn, sức mua; form chỉ hiển thị.
// Không điền sẵn giá hay khối lượng từ tín hiệu Wyckoff, không gợi ý mua bán.
import { Plus, X, XCircle } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useId, useState } from "react";
import { Modal, errMessage, inputCls, parsePrice } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { addPaperRule, checkPaperOrder, getPaperQuote, placePaperOrder } from "@/lib/api";
import { boardPriceInput, fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtRate } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import type { PaperCheck, PaperKind, PaperOrderInput, PaperOverview, PaperQuote, PaperSide } from "@/lib/types";
import { LOT, borrowPart, cashNeeded, estimateOrder, quickQty, roundToTick, stepPrice, stepQty } from "./estimate";
import { ExitPresets, NO_PRESET, presetText, type ExitPreset } from "./ExitPresets";
import { Term } from "./glossary";
import { LoadError } from "./LoadError";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTrial } from "./PaperHeader";
import { PaperRules } from "./PaperRules";

const MAX_BTN = "-mx-1 cursor-pointer rounded px-1 font-mono text-fg tabular-nums underline decoration-dotted decoration-muted underline-offset-2 hover:bg-raised hover:decoration-fg disabled:cursor-default disabled:no-underline disabled:hover:bg-transparent";

const KIND_LABEL: Record<PaperKind, string> = { LO: "LO (giới hạn)", ATO: "ATO (mở cửa)", ATC: "ATC (đóng cửa)" };

const priceInput = boardPriceInput;

/** Nút chọn nhanh dưới ô Khối lượng: phần trăm sức mua (mua) hoặc cổ phiếu khả dụng (bán), làm tròn xuống lô 100 */
const QUICK_PCTS = [25, 50, 75, 100] as const;

/** Nút − / + hai bên ô Giá và ô Khối lượng: cùng kích thước, cùng kiểu ghép liền với ô nhập. */
const STEP_BTN = "w-9 flex-none cursor-pointer border border-line-strong bg-sunken text-base text-fg hover:bg-raised disabled:cursor-default disabled:text-faint disabled:hover:bg-sunken";

/** Chọn chế độ vốn của lệnh mua: Tiền mặt (100%) hoặc Margin (vay đúng tỷ lệ của mã, ví dụ 50%). Mã ngoài rổ thì khóa
 *  Margin; lời giải thích ở title của khung bọc vì nút bị khóa không nhận di chuột ở mọi trình duyệt. Cao cố định h-6. */
function CapitalMode({ margin, ratio, disabled, onChange, title }: {
  margin: boolean; ratio: number; disabled: boolean; onChange: (margin: boolean) => void; title: string;
}) {
  const opt = (on: boolean, isMargin: boolean, label: string, off?: boolean) => (
    <button type="button" role="radio" aria-checked={on} disabled={off} onClick={() => onChange(isMargin)}
      className={cx("h-6 cursor-pointer rounded-full px-2.5 text-xs whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50",
        on ? "bg-pos/15 font-semibold text-pos" : "text-fg-2 hover:text-fg")}>
      {label}
    </button>
  );
  return (
    <span title={title} className={cx("inline-flex", disabled && "cursor-not-allowed")}>
      <span role="radiogroup" aria-label="Nguồn vốn của lệnh mua" className="inline-flex h-6 items-center rounded-full border border-line-strong bg-sunken p-px">
        {opt(!margin, false, "Tiền mặt (100%)")}
        {opt(margin, true, ratio > 0 ? `Margin (${fmtRate(ratio)})` : "Margin", disabled)}
      </span>
    </span>
  );
}

export const PaperTicket = memo(function PaperTicket({ symbol, onSymbol, account, switching, onPlaced, pick, sellRequest = 0, sideRequest = null, rulesVersion = 0, ladder = null, dayStats = null }: {
  /** Hàng Thấp / TB / Cao của phiên (từ PaperTradeCard), hiện ngay dưới Tham chiếu / Trần / Sàn */
  dayStats?: React.ReactNode;
  /** Khối bảng 3 bước giá (từ PaperTradeCard), hiện ngay dưới thanh Mua / Bán */
  ladder?: React.ReactNode;
  symbol: string;
  onSymbol: (s: string) => void;
  account: PaperOverview;
  switching: boolean;
  onPlaced: () => void;
  /** Giá bấm ở khung Bước giá (#89); `n` tăng mỗi lần bấm để bấm lại cùng giá vẫn điền */
  pick?: { price: number; n: number } | null;
  /** Tăng khi bấm nhãn Chốt lãi / Chốt lỗ ở Danh mục: chuyển sang chiều Bán và mở khối Quy tắc bán */
  sellRequest?: number;
  /** Chiều lệnh chọn sẵn khi mở từ Bảng giá (nút Mua / Bán); `n` tăng mỗi lần bấm */
  sideRequest?: { side: PaperSide; n: number } | null;
  /** Tăng khi quy tắc bán được thêm từ ngoài form (Danh mục, dòng báo khớp): thanh Quy tắc bán tải lại */
  rulesVersion?: number;
}) {
  const paperAccount = usePaperAccount();
  const trial = usePaperTrial();
  const [raw, setRaw] = useState(symbol);
  const [side, setSide] = useState<PaperSide>(sideRequest?.side ?? "buy");
  const [kind, setKind] = useState<PaperKind>("LO");
  // nhãn gắn ô nhập bằng htmlFor: dấu (?) là <button>, đặt trong <label> thì nhãn gắn vào nút thay vì ô nhập
  const fieldId = useId();
  const [price, setPrice] = useState(() => (pick ? priceInput(pick.price) : ""));   // mở từ ô giá của Bảng giá
  const [qty, setQty] = useState("");
  // Báo giá và kết quả kiểm tra gắn với đầu vào lúc lấy; đầu vào đổi thì coi như chưa có (không reset trong effect)
  const [quoted, setQuoted] = useState<{ key: string; quote: PaperQuote | null; error: string | null } | null>(null);
  const [quoteAttempt, setQuoteAttempt] = useState(0);   // tăng khi bấm Thử lại ở thông báo lỗi báo giá
  const [checked, setChecked] = useState<{ key: string; check: PaperCheck } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Đặt lệnh thành công: báo bằng thông báo nổi (Toast), không chiếm vùng thông báo phía trên nút
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  // Chế độ vốn Tiền mặt / Margin của lệnh mua (#85): chỉ có hiệu lực khi mã thuộc rổ được cấp margin
  const [useMargin, setUseMargin] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  // Thiết lập sẵn quy tắc bán trong hộp xác nhận lệnh Mua: mặc định đóng, không chọn sẵn
  const [preset, setPreset] = useState<ExitPreset>(NO_PRESET);
  const [presetOpen, setPresetOpen] = useState(false);

  // Đổi chiều lệnh thì bỏ lý do đã chọn (mỗi chiều một danh sách)
  const [prevSide, setPrevSide] = useState(side);
  if (side !== prevSide) {
    setPrevSide(side);
    setError(null);
    setTag(null);
    setReasonOpen(false);
  }

  // Mã đổi (bấm dòng danh mục, ô tìm mã): cập nhật ô nhập ngay trong lúc render; giá, khối lượng của mã cũ bỏ đi
  const [prevSymbol, setPrevSymbol] = useState(symbol);
  if (symbol !== prevSymbol) {
    setPrevSymbol(symbol);
    setQuoted((old) => old && { ...old, key: "" });
    setError(null);
    setConfirming(false);
    setChecked(null);
    setRaw(symbol);
    setPrice("");
    setQty("");
  }

  const [prevSideReq, setPrevSideReq] = useState(sideRequest?.n ?? 0);
  if (sideRequest && sideRequest.n !== prevSideReq) {
    setPrevSideReq(sideRequest.n);
    setSide(sideRequest.side);
  }
  const [prevSell, setPrevSell] = useState(sellRequest);
  if (sellRequest !== prevSell) {
    setPrevSell(sellRequest);
    setSide("sell");
    setRulesOpen(true);
  }

  // Bấm giá ở khung Bước giá: điền vào ô Giá, chuyển về lệnh LO
  const [prevPick, setPrevPick] = useState(pick?.n ?? 0);
  if (pick && pick.n !== prevPick) {
    setPrevPick(pick.n);
    setKind("LO");
    setPrice(priceInput(pick.price));
  }

  const quoteKey = `${symbol}|${kind}`;
  // Báo giá đã lấy theo (mã, loại lệnh), sống cùng form: đổi lại mã đã xem thì sàn, Tham chiếu/Trần/Sàn, badge Margin có
  // ngay (0ms) trong lúc tải lại cho mới. Mã đang giữ trong Danh mục được tải trước nên bấm dòng Danh mục cũng có ngay.
  const [quoteCache] = useState(() => new Map<string, PaperQuote>());
  useEffect(() => {
    if (!SYMBOL_RE.test(symbol)) return;
    const ctrl = new AbortController();
    getPaperQuote(symbol, kind, ctrl.signal)
      .then((q) => {
        if (ctrl.signal.aborted) return;
        quoteCache.set(`${symbol}|${kind}`, q);
        setQuoted({ key: `${symbol}|${kind}`, quote: q, error: null });
        if (!q.kinds.includes(kind)) setKind("LO");
      })
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted && !(err instanceof Error && err.name === "AbortError")) {
          quoteCache.delete(`${symbol}|${kind}`);
          setQuoted({ key: `${symbol}|${kind}`, quote: null, error: errMessage(err, "Không lấy được giá tham chiếu.").message });
        }
      });
    return () => ctrl.abort();
  }, [symbol, kind, quoteCache, quoteAttempt]);
  const held = account.positions.map((p) => p.symbol).join(",");
  useEffect(() => {
    const ctrl = new AbortController();
    for (const s of held ? held.split(",") : []) {
      if (!quoteCache.has(`${s}|LO`)) getPaperQuote(s, "LO", ctrl.signal).then((q) => { quoteCache.set(`${s}|LO`, q); }).catch(() => undefined);
    }
    return () => ctrl.abort();
  }, [held, quoteCache]);
  const quote = quoted?.key === quoteKey ? quoted.quote : quoteCache.get(quoteKey) ?? null;
  const quoteError = quoted?.key === quoteKey ? quoted.error : null;
  // Đang tải giá mã mới: vẫn hiện Tham chiếu / Trần / Sàn, sàn giao dịch của lần trước (mờ, không bấm được) để khung
  // không đổi chiều cao; mọi phép tính, kiểm tra chỉ dùng `quote` của đúng mã đang nhập
  const shownQuote = quote ?? (quoteError ? null : quoted?.quote ?? null);
  const quoteStale = shownQuote != null && quote == null;

  // Đổi bất kỳ ô nào thì kết quả kiểm tra cũ không còn đúng
  const checkKey = JSON.stringify([paperAccount, account.account.id, symbol, side, kind, price, qty, useMargin, tag, quote?.session_day]);
  const check = checked?.key === checkKey ? checked.check : null;
  const setCheck = (c: PaperCheck | null) => setChecked(c ? { key: checkKey, check: c } : null);

  const pos = account.positions.find((p) => p.symbol === symbol);
  // Margin (#85): tài khoản Tập luyện chọn cho từng lệnh mua mã thuộc rổ được cấp margin; mã ngoài rổ, tài khoản giải
  // chỉ dùng tiền mặt. Sức mua khi bật do server tính (2 lần tiền khả dụng).
  const marginAllowed = account.margin.allowed;
  const marginable = (quote?.margin_ratio_pct ?? 0) > 0;
  const marginOn = side === "buy" && marginAllowed && marginable && useMargin;
  // Badge Margin và công tắc chỉ để nhìn: giữ trạng thái của báo giá đang hiện (mã cũ, mờ) tới khi mã mới về, không
  // về "Không Margin" hay tắt công tắc trong lúc tải (.claude/rules/web.md, Order Panel Stability Rules). Lệnh gửi đi
  // vẫn dùng `marginOn` của đúng mã đang nhập.
  const shownMarginable = (shownQuote?.margin_ratio_pct ?? 0) > 0;
  const shownMarginOn = side === "buy" && marginAllowed && shownMarginable && useMargin;
  const input = (): PaperOrderInput | null => {
    const q = Number(qty.replace(/\./g, ""));
    const p = kind === "LO" ? parsePrice(price) : null;
    if (!SYMBOL_RE.test(symbol) || !Number.isInteger(q) || q <= 0 || (kind === "LO" && p == null)) return null;
    return { symbol, side, kind, price: p, quantity: q, tag, margin: marginOn };
  };

  // Tổng tiền dự kiến phía trên nút Kiểm tra lệnh: cùng công thức phí, thuế của server (estimate.ts); tiền phong tỏa thật
  // do server tính khi kiểm tra. Mua ATO, ATC tính theo giá trần như tiền phong tỏa, bán ATO, ATC theo tham chiếu.
  const priceK = kind === "LO" ? parsePrice(price) : null;
  const qtyN = Number(qty.replace(/\./g, ""));
  const qtyOk = Number.isInteger(qtyN) && qtyN > 0;
  const valueK = kind === "LO" ? priceK : side === "buy" ? quote?.ceiling ?? null : quote?.ref ?? null;
  // Bảng tiền chỉ hiện khi đã nhập đủ giá và khối lượng (est khác null)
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
  // Giá lệch lưới bước giá (ví dụ 47.27 ở HOSE, bước 0.05) và khối lượng không phải bội số 100: báo ngay tại ô, khóa nút,
  // kèm nút điền mức hợp lệ gần nhất. Bước giá lấy từ `tick_bands` của API (không chép bảng sang giao diện); server vẫn
  // kiểm tra lại ở hộp xác nhận.
  const tickBands = quote?.tick_bands ?? [];
  const tickOff = priceK != null && priceK > 0 && !band && tickBands.length > 0
    ? (() => {
      const lo = roundToTick(priceK, tickBands, "down");
      return Math.round(lo * 1000) !== Math.round(priceK * 1000) ? { lo, hi: roundToTick(priceK, tickBands, "up") } : null;
    })()
    : null;
  const lotOff = qtyOk && qtyN % LOT !== 0;
  const lotFix = Math.max(LOT, Math.floor(qtyN / LOT) * LOT);
  // Khối lượng tối đa khi bấm Sức mua / Khả dụng: mua theo sức mua với giá tính tiền ở trên, bán theo cổ phiếu khả dụng,
  // làm tròn xuống lô 100 (quickQty). Ô giá LO còn trống thì tính theo giá gợi ý (đang hiện mờ trong ô) và điền luôn giá đó.
  const noShares = side === "sell" && !pos?.available;
  // Sức mua tiền mặt = tiền khả dụng (đã gồm tiền bán chờ về); Sức mua Margin = tiền khả dụng ÷ (1 − tỷ lệ vay), server tính
  const shownPower = shownMarginOn ? account.margin.power_marginable : account.available_cash;
  // Lệnh Margin: vay đúng tỷ lệ của mã trên giá trị lệnh, tiền mặt chỉ trả phần còn lại cộng phí
  const marginPct = marginOn ? quote?.margin_ratio_pct ?? 0 : 0;
  const shownMarginPct = shownMarginOn ? shownQuote?.margin_ratio_pct ?? 0 : 0;
  const borrow = est && side === "buy" ? borrowPart(est.value, marginPct) : 0;
  const cashUse = est && side === "buy" ? cashNeeded(est, marginPct) : 0;
  // Ước tính (estimate.ts) lớn hơn tiền mặt khả dụng: nút Đặt lệnh bị khóa; server vẫn kiểm tra lại khi đặt
  const overBudget = side === "buy" && est != null && cashUse > account.available_cash;
  const overSell = side === "sell" && !noShares && est != null && qtyN > (pos?.available ?? 0);
  const symbolPending = raw.trim().toUpperCase() !== symbol;
  // Không dùng riêng giá từ cache để mở xác nhận khi chuyển mã.
  const awaitingQuote = quoted?.key !== quoteKey || !quote || quote.symbol !== symbol || !quote.kinds.includes(kind);
  const blocked = switching || symbolPending || awaitingQuote || !est || !!band || !!tickOff || lotOff || noShares || overBudget || overSell;
  const maxPriceK = valueK ?? (kind === "LO" && price.trim() === "" ? suggest : null);
  const maxQty = quickQty(side, 100, account.available_cash, maxPriceK, pos?.available ?? 0, account.config.fee_pct, marginPct);
  const maxTitle = maxQty > 0
    ? `Điền khối lượng tối đa: ${fmtInt(maxQty)} cổ phiếu`
    : side === "buy"
      ? maxPriceK == null ? "Điền khối lượng tối đa: nhập giá trước" : "Điền khối lượng tối đa: sức mua chưa đủ 100 cổ phiếu"
      : `Điền khối lượng tối đa: chưa có cổ phiếu ${symbol} khả dụng`;
  // Điền khối lượng tính sẵn (Sức mua / Khả dụng, nút 25–100%); mua mà ô giá LO trống thì điền luôn giá đã dùng để tính
  const fillQty = (n: number) => {
    if (side === "buy" && valueK == null && maxPriceK != null) setPrice(priceInput(maxPriceK));
    setQty(String(n));
  };
  const fillMax = () => fillQty(maxQty);
  // Nút − / + ở ô Giá: một bước giá theo bậc của sàn (API trả `tick_bands`), kẹp trong sàn, trần. Ô trống thì bắt đầu từ giá gợi ý.
  const stepBase = priceK ?? suggest;
  const canStepPrice = kind === "LO" && quote != null && stepBase != null && quote.tick_bands?.length > 0;
  const stepPriceBy = (dir: 1 | -1) => {
    if (!quote || stepBase == null) return;
    setPrice(priceInput(stepPrice(stepBase, dir, quote.tick_bands, quote.floor, quote.ceiling)));
  };
  // Bấm Tham chiếu / Trần / Sàn: điền giá đó, chuyển về lệnh LO (như bấm giá ở Bước giá)
  const pickPrice = (k: number) => {
    setKind("LO");
    setPrice(priceInput(k));
  };
  const tags = account.config.reason_tags?.[side] ?? [];
  const tagLabel = tags.find((t) => t.id === tag)?.label;

  function commitSymbol() {
    const s = raw.trim().toUpperCase();
    if (SYMBOL_RE.test(s) && s !== symbol) onSymbol(s);
  }

  // Bấm Đặt lệnh: server kiểm tra 6 tiêu chí rồi mở hộp xác nhận ở giữa màn hình (form bên phải không dài thêm)
  async function openConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (busy || blocked) return;
    setError(null);
    const body = input();
    if (!body) {
      setError(kind === "LO" ? "Nhập mã, giá và khối lượng." : "Nhập mã và khối lượng.");
      return;
    }
    setBusy(true);
    try {
      setCheck(await checkPaperOrder(body, paperAccount));
      setConfirming(true);
    } catch (err) {
      setError(errMessage(err, "Không kiểm tra được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  async function place() {
    if (busy || blocked || !check?.ok || check.quote.symbol !== symbol) return;
    const body = input();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      const o = await placePaperOrder(body, paperAccount);
      setConfirming(false);
      setCheck(null);
      setTag(null);   // giá, khối lượng giữ nguyên: bảng tiền dự kiến vẫn tính theo ô đang nhập
      // Lệnh đã nhận mới lưu quy tắc thiết lập sẵn; lưu lỗi thì lệnh vẫn giữ, báo ở vùng thông báo
      const rules = side === "buy" ? preset : NO_PRESET;
      let saved = "";
      if (rules.loss != null || rules.profit != null) {
        try {
          if (rules.loss != null) await addPaperRule(o.symbol, "loss_pct", rules.loss, "loss", undefined, paperAccount);
          if (rules.profit != null) await addPaperRule(o.symbol, "profit_pct", rules.profit, "profit", undefined, paperAccount);
          saved = ` Quy tắc bán: ${presetText(rules)}.`;
        } catch (err) {
          setError(`Đã nhận lệnh nhưng chưa lưu được quy tắc bán: ${errMessage(err, "lỗi không rõ").message}`);
        }
      }
      setPreset(NO_PRESET);
      setPresetOpen(false);
      setToast((t) => ({ id: (t?.id ?? 0) + 1, text: `Đã nhận lệnh ${side === "buy" ? "mua" : "bán"} ${fmtInt(o.quantity)} ${o.symbol}, khớp sau phiên ${fmtDate(o.session_date)}.${saved}` }));
      onPlaced();
    } catch (err) {
      setConfirming(false);
      setError(errMessage(err, "Không đặt được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  const action = side === "buy" ? "Mua" : "Bán";
  const hint = switching ? "Đang đổi tài khoản" : symbolPending ? "Kiểm tra mã" : quoteError ? "Chưa có báo giá"
    : awaitingQuote ? "Đang tải giá…" : noShares ? "Chưa có cổ phiếu" : overBudget ? "Không đủ sức mua"
    : overSell ? "Vượt số dư" : band || tickOff ? "Kiểm tra giá" : lotOff ? "Kiểm tra số lô"
    : kind === "LO" && priceK == null ? "Nhập giá" : !qtyOk ? "Nhập số lượng" : null;
  const kinds = quote?.kinds ?? ["LO"];
  return (
    <div className="paper-ticket flex min-w-0 flex-col gap-3">
      <Toast toast={toast} />
      <form onSubmit={openConfirm} className="flex min-w-0 flex-col gap-3" aria-label="Đặt lệnh giả lập">
        <div role="group" aria-label="Chiều lệnh" className="grid grid-cols-2 gap-3">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={cx("h-11 cursor-pointer rounded-lg border text-sm font-semibold transition-colors",
                side === s
                  ? (s === "buy" ? "border-pos bg-pos text-on-pos" : "border-neg bg-neg text-on-neg")
                  : (s === "buy" ? "border-pos/50 bg-transparent text-pos hover:bg-pos/10" : "border-neg/50 bg-transparent text-neg hover:bg-neg/10"))}
            >
              {s === "buy" ? "Mua" : "Bán"}
            </button>
          ))}
        </div>
        <div className="paper-entry flex min-w-0 flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            {/* Hàng nhãn cao cố định h-5: badge Margin luôn giữ chỗ (chưa có báo giá thì ẩn), đổi mã không xô ô nhập.
                Badge là khả năng của mã (viền mảnh, chữ thường), khác hẳn nút chế độ vốn đang chọn (nền xanh) ở dòng Sức mua */}
            <span className="flex h-5 shrink-0 items-center justify-between gap-1">
              Mã
              {marginAllowed && (
                <span aria-hidden={!shownQuote || undefined}
                  title={shownQuote ? shownMarginable
                    ? `Khả năng của mã: lệnh mua được vay tối đa ${fmtRate(shownQuote.margin_ratio_pct)} giá trị. Chế độ vốn của lệnh chọn ở dòng Sức mua.`
                    : "Mã này chỉ mua bằng tiền mặt." : undefined}
                  className={cx("inline-flex h-5 shrink-0 items-center rounded border border-dashed px-1.5 text-xs font-medium whitespace-nowrap transition-opacity duration-150",
                    shownMarginable ? "border-line-strong text-fg-2" : "border-line text-muted", !shownQuote && "invisible", quoteStale && "opacity-60")}>
                  {shownQuote ? shownMarginable ? `Được cấp Margin ${fmtRate(shownQuote.margin_ratio_pct)}` : "Không cấp Margin" : "Được cấp Margin"}
                </span>
              )}
            </span>
            {/* Sàn của mã (từ báo giá) là badge trong ô, thay dòng "HOSE · phiên …" cũ */}
            <span className="relative block">
              {/* aria-label: tên ô luôn là "Mã", không gộp chữ của badge Margin trong nhãn (test giao diện tìm theo tên này) */}
              <input aria-label="Mã" className={cx(inputCls, "w-full uppercase", shownQuote && "pr-16")} value={raw} maxLength={10} autoComplete="off"
                onChange={(e) => setRaw(e.target.value)} onBlur={commitSymbol}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitSymbol(); } }} />
              {shownQuote && (
                <span aria-hidden="true" title={`Sàn ${shownQuote.exchange}`}
                  className={cx("pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-line-strong bg-raised px-1.5 py-px text-xs font-semibold tracking-wide text-muted transition-opacity duration-150", quoteStale && "opacity-60")}>
                  {shownQuote.exchange}
                </span>
              )}
            </span>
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
            <div className="flex">
              <button type="button" aria-label="Giảm một bước giá" disabled={!canStepPrice} onClick={() => stepPriceBy(-1)}
                className={cx(STEP_BTN, "rounded-l-lg border-r-0")}>−</button>
              <input id={`${fieldId}-price`} className={cx(inputCls, "min-w-0 rounded-none text-center font-mono text-lg! font-semibold tabular-nums", (band || tickOff) && "border-neg focus:border-neg")} inputMode="decimal"
                value={kind === "LO" ? price : ""} disabled={kind !== "LO"} aria-invalid={band || tickOff ? true : undefined}
                aria-describedby={`${fieldId}-price-hint ${fieldId}-status`}
                placeholder={kind !== "LO" ? kind : suggest != null ? fmtBoardPrice(suggest) : ""} onChange={(e) => setPrice(e.target.value)} />
              <button type="button" aria-label="Tăng một bước giá" disabled={!canStepPrice} onClick={() => stepPriceBy(1)}
                className={cx(STEP_BTN, "rounded-r-lg border-l-0")}>+</button>
            </div>
            {/* Ghi chú dưới ô Giá và ô Khối lượng: luôn một dòng cao 18px, hai cột thẳng hàng */}
            <span id={`${fieldId}-price-hint`} className="block min-h-[18px] truncate text-faint">
              {kind !== "LO" ? `Khớp theo giá ${kind}`
                : priceK != null && priceK > 0 ? `= ${fmtMoney(Math.round(priceK * 1000))} mỗi cổ phiếu`   // ô nhập là nghìn đồng
                : "Theo bước giá, trong trần sàn"}
            </span>
          </div>
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span className="flex items-center gap-1"><label htmlFor={`${fieldId}-qty`}>Khối lượng (cổ phiếu)</label> <Term k="lot" /></span>
            <div className="flex">
              <button type="button" aria-label="Giảm 100 cổ phiếu" onClick={() => setQty(stepQty(qty, -1))}
                className={cx(STEP_BTN, "rounded-l-lg border-r-0")}>−</button>
              <input id={`${fieldId}-qty`} className={cx(inputCls, "min-w-0 rounded-none text-center font-mono text-lg! font-semibold tabular-nums", lotOff && "border-neg focus:border-neg")} inputMode="numeric" value={qty}
                placeholder="100" aria-invalid={lotOff ? true : undefined} aria-describedby={`${fieldId}-qty-hint ${fieldId}-status`}
                onChange={(e) => setQty(e.target.value)} />
              <button type="button" aria-label="Tăng 100 cổ phiếu" onClick={() => setQty(stepQty(qty, 1))}
                className={cx(STEP_BTN, "rounded-r-lg border-l-0")}>+</button>
            </div>
            {/* Chọn nhanh 25/50/75/100% sức mua (mua, theo chế độ vốn đang chọn) hoặc cổ phiếu khả dụng (bán), làm tròn
                xuống lô 100 (quickQty). Nằm trong dòng ghi chú cao 18px cố định nên không làm khung cao thêm */}
            <span id={`${fieldId}-qty-hint`} className="sr-only">Bội số của 100 (tối thiểu 100)</span>
            <span role="group" aria-label={side === "buy" ? "Chọn nhanh theo sức mua" : "Chọn nhanh theo cổ phiếu khả dụng"}
              className="flex h-[18px] items-center justify-between gap-1">
              {QUICK_PCTS.map((p) => {
                const n = quickQty(side, p, account.available_cash, maxPriceK, pos?.available ?? 0, account.config.fee_pct, marginPct);
                const what = side === "buy" ? "sức mua" : "khả dụng";
                const label = n > 0 ? `${p}% ${what}: ${fmtInt(n)} cổ phiếu` : `${p}% ${what}: chưa đủ 100 cổ phiếu`;
                return (
                  <button key={p} type="button" disabled={n <= 0 || quoteStale} title={label} aria-label={`Điền ${label}`}
                    onClick={() => fillQty(n)}
                    className={cx("relative h-[18px] flex-1 cursor-pointer rounded border font-mono text-xs leading-none before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] tabular-nums transition-colors disabled:cursor-default disabled:opacity-40",
                      qtyOk && qtyN === n && n > 0 ? "border-muted bg-raised text-fg" : "border-line text-fg-2 hover:border-muted hover:text-fg disabled:hover:border-line disabled:hover:text-fg-2")}>
                    {p}%
                  </button>
                );
              })}
            </span>
          </div>
        </div>
        {/* Luôn giữ chỗ: chưa có giá lần nào thì "—"; đổi mã thì giữ số cũ mờ tới khi giá mã mới về */}
        {(
          <dl aria-busy={quoteStale} className={cx("m-0 grid w-full grid-cols-3 gap-2 text-xs transition-opacity duration-150", quoteStale && "opacity-60")}>
            {([
              ["ref", "Tham chiếu", shownQuote?.ref, "text-ref", "items-start text-left"],
              ["ceiling", "Trần", shownQuote?.ceiling, "text-ceiling", "items-center text-center"],
              ["floor", "Sàn", shownQuote?.floor, "text-floor", "items-end text-right"],
            ] as const).map(([k, label, v, tone, align]) => (
              <div key={k} className={cx("flex flex-col gap-0.5", align)}>
                <dt className="flex items-center gap-1 text-muted">{label} <Term k={k} /></dt>
                <dd className="m-0">
                  <button type="button" disabled={v == null || quoteStale} onClick={() => { if (v != null) pickPrice(v); }}
                    aria-label={`Điền giá ${label.toLowerCase()} ${fmtBoardPrice(v)}`}
                    className={cx("-mx-1.5 cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[13px] font-semibold tabular-nums transition-colors hover:bg-raised disabled:cursor-default disabled:hover:bg-transparent", v == null ? "text-faint" : tone)}>
                    {fmtBoardPrice(v)}
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {ladder}
        {dayStats}
        <p className="m-0 text-xs text-muted">
          {/* Bấm số Sức mua / Khả dụng: điền khối lượng tối đa hợp lệ (bội số 100), thay hàng nút 25/50/75/Max */}
          {side === "buy"
            ? <span className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="inline-flex flex-wrap items-center gap-1">{shownMarginOn ? "Sức mua Margin" : "Sức mua tiền mặt"} <Term k={shownMarginOn ? "marginPower" : "buyingPower"} />{" "}
                <button type="button" disabled={maxQty <= 0} onClick={fillMax} title={maxTitle} aria-label={maxTitle}
                  className={MAX_BTN}>{fmtMoney(shownPower)}</button></span>
              {marginAllowed && (
                <CapitalMode margin={shownMarginOn} ratio={shownQuote?.margin_ratio_pct ?? 0} disabled={!shownMarginable} onChange={setUseMargin}
                  title={shownMarginable ? "Chọn nguồn vốn cho lệnh mua: toàn bộ tiền mặt hoặc vay Margin theo tỷ lệ của mã" : "Mã này chỉ giao dịch tiền mặt"} />
              )}
            </span>
            : <span className="inline-flex flex-wrap items-center gap-1">Khả dụng <Term k="available" />{" "}
              <button type="button" disabled={maxQty <= 0} onClick={fillMax} title={maxTitle} aria-label={maxTitle}
                className={MAX_BTN}>{fmtInt(pos?.available ?? 0)} cp</button>
              {pos?.pending ? <>, chờ về <Term k="pending" /> <span className="font-mono tabular-nums">{fmtInt(pos.pending)}</span> cp</> : null}</span>}
        </p>
        {tags.length > 0 && (
          <div className="flex flex-col gap-1.5 text-xs">
            {tagLabel ? (
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex-none text-muted">Lý do</span>
                <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-event bg-event-soft py-0.5 pr-1 pl-2.5 text-event">
                  <span className="truncate">{tagLabel}</span>
                  <button type="button" aria-label={`Bỏ lý do ${tagLabel}`} onClick={() => setTag(null)}
                    className="inline-flex size-5 flex-none cursor-pointer items-center justify-center rounded-full hover:bg-event/20">
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                </span>
                <Term k="reason" />
              </div>
            ) : (
              <span className="flex items-center gap-1">
                <button type="button" aria-expanded={reasonOpen} aria-controls={`${fieldId}-reasons`} onClick={() => setReasonOpen((x) => !x)}
                  className="inline-flex cursor-pointer items-center gap-1 text-muted hover:text-fg">
                  <Plus aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
                  Thêm lý do vào lệnh (không bắt buộc)
                </button>
                <Term k="reason" />
              </span>
            )}
            {reasonOpen && !tagLabel && (
              <div id={`${fieldId}-reasons`} role="group" aria-label="Lý do vào lệnh" className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <button key={t.id} type="button" onClick={() => { setTag(t.id); setReasonOpen(false); }}
                    className="min-h-8 cursor-pointer rounded-full border border-line-strong px-3 text-fg-2 transition-colors hover:border-muted hover:text-fg">
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {side === "sell" && <PaperRules symbol={symbol} version={rulesVersion} onChanged={onPlaced} open={rulesOpen} onOpenChange={setRulesOpen} />}
        </div>
        <div className="paper-summary flex flex-col gap-2">
        {est && !awaitingQuote && !switching && !symbolPending && (
          <dl aria-label="Tổng tiền dự kiến" className="m-0 flex flex-col gap-1 rounded-lg border border-line bg-sunken px-3 py-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Giá trị lệnh</dt>
              <dd className="m-0 text-right font-mono text-fg tabular-nums">
                {<>{fmtMoney(est.value)} <span className="text-muted">({fmtInt(Math.round(est.priceK * 1000))} × {fmtInt(qtyN)}{kind !== "LO" && (side === "buy" ? ", giá trần" : ", tham chiếu")})</span></>}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Phí tạm tính ({fmtRate(account.config.fee_pct)})</dt>
              <dd className="m-0 font-mono text-fg tabular-nums">{fmtMoney(est.fee)}</dd>
            </div>
            {side === "sell" && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Thuế bán ({fmtRate(account.config.sell_tax_pct)})</dt>
                <dd className="m-0 font-mono text-fg tabular-nums">{fmtMoney(est.tax)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-line pt-1">
              <dt className="text-base font-semibold text-fg">{side === "buy" ? "Tổng tiền cần có" : "Tiền nhận về dự kiến"}</dt>
              <dd className="m-0 font-mono text-base font-semibold text-fg tabular-nums">{fmtMoney(est.total)}</dd>
            </div>
            {side === "buy" && (
              <div className="flex justify-between gap-2 text-xs">
                <dt className="text-muted">{overBudget ? "Còn thiếu" : "Sức mua tiền mặt còn lại"}</dt>
                <dd className={cx("m-0 font-mono font-semibold tabular-nums", overBudget ? "text-neg" : "text-pos")}>
                  {fmtMoney(Math.abs(account.available_cash - cashUse))}
                </dd>
              </div>
            )}
            {side === "buy" && marginAllowed && shownMarginOn && (
              <>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Tiền mặt sử dụng ({fmtRate(100 - shownMarginPct)} + phí)</dt>
                  <dd className="m-0 font-mono text-fg tabular-nums">{fmtMoney(cashUse)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className={shownMarginPct > 0 ? "text-ref" : "text-muted"}>Tiền vay Margin{shownMarginPct > 0 ? ` (${fmtRate(shownMarginPct)})` : ""}</dt>
                  <dd className={cx("m-0 font-mono tabular-nums", borrow > 0 ? "text-ref" : "text-muted")}>{fmtMoney(borrow)}</dd>
                </div>
              </>
            )}
          </dl>
        )}
        {/* Thông báo ngay dưới khung tóm tắt (Tổng tiền cần có), trên nút Đặt lệnh; chỉ có chỗ khi có nội dung (empty:hidden), xuống dòng
            thay vì cắt chữ. Lỗi, giá ngoài trần sàn, vượt sức mua (ước tính), vượt số cổ phiếu khả dụng: nút Đặt lệnh bị khóa.
            Đặt lệnh thành công báo bằng Toast. */}
        <div id={`${fieldId}-status`} aria-live="polite" className="min-w-0 text-xs empty:hidden">
          {error ? <p role="alert" className="m-0 text-neg">{error}</p>
            : quoteError ? <LoadError message={quoteError} className="text-xs" onRetry={() => { setQuoted(null); setQuoteAttempt((n) => n + 1); }} />
            : band ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-neg">
                <span>{band.dir} giá {band.label} {fmtBoardPrice(band.to)}.</span>
                <button type="button" onClick={() => setPrice(priceInput(band.to))}
                  className="flex-none cursor-pointer rounded border border-neg px-1.5 leading-[18px] text-neg hover:bg-neg-soft">
                  Đặt bằng giá {band.label}
                </button>
              </p>
            )
            : tickOff ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-neg">
                <span>Giá chưa đúng bước giá.</span>
                {[tickOff.lo, tickOff.hi].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
                  <button key={v} type="button" onClick={() => setPrice(priceInput(v))}
                    className="flex-none cursor-pointer rounded border border-neg px-1.5 leading-[18px] text-neg hover:bg-neg-soft">
                    Đặt {fmtBoardPrice(v)}
                  </button>
                ))}
              </p>
            )
            : lotOff ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-neg">
                <span>Khối lượng phải là bội số của {LOT}.</span>
                <button type="button" onClick={() => setQty(String(lotFix))}
                  className="flex-none cursor-pointer rounded border border-neg px-1.5 leading-[18px] text-neg hover:bg-neg-soft">
                  Đặt {fmtInt(lotFix)} cp
                </button>
              </p>
            )
            : noShares ? <p className="m-0 text-muted">Chưa có cổ phiếu {symbol} khả dụng để bán.</p>
            : overSell ? <p className="m-0 text-neg">Vượt số cổ phiếu khả dụng ({fmtInt(pos?.available ?? 0)} cp).</p>
            : overBudget && est ? <p title={`Cần tiền mặt ${fmtMoney(cashUse)}, khả dụng ${fmtMoney(account.available_cash)}.`} className="m-0 text-neg">Vượt sức mua: thiếu {fmtMoney(cashUse - account.available_cash)}.</p>
            : null}
        </div>
        </div>
        {/* Có cảnh báo ở trên (vượt sức mua, vượt số cổ phiếu, giá ngoài biên, chưa có cổ phiếu): khóa nút, mờ 45% */}
        <Button type="submit" variant={side === "sell" ? "danger" : "primary"} aria-describedby={`${fieldId}-status`} disabled={busy || blocked} className={cx("h-12! w-full shrink-0 text-base!", blocked && "disabled:cursor-not-allowed! disabled:opacity-45!")}>
          {busy ? "Đang xử lý…" : `Đặt lệnh ${action} · ${hint ?? `${fmtInt(qtyN)} ${symbol}`}`}
        </Button>
        {trial && (
          <p className="m-0 text-xs text-muted">
            Đang chơi thử: lệnh khớp sau phiên (từ 15:10), không khớp ngay trong phiên.{" "}
            <Link href="/dang-ky" className="text-brand underline">Đăng ký</Link> để khớp lệnh trong phiên.
          </p>
        )}
        {confirming && check && (
          <Modal label="Xác nhận lệnh giả lập" onClose={() => setConfirming(false)}>
            <div className="flex items-center justify-between gap-2">
              <strong className={cx("text-xl", side === "buy" ? "text-pos" : "text-neg")}>
                {action} {fmtInt(qtyN)} {symbol}
              </strong>
              <span className="text-sm text-muted">{side === "buy" ? marginOn ? "Margin" : "Tiền mặt" : "Bán cổ phiếu"}</span>
            </div>
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-line bg-sunken p-3 text-xs sm:grid-cols-3">
              {([
                ["Lệnh", <span key="s" className={side === "buy" ? "text-pos" : "text-neg"}>{side === "buy" ? "Mua" : "Bán"} {kind}</span>],
                ["Mã", symbol],
                ["Giá", kind === "LO" && priceK != null ? fmtBoardPrice(priceK) : kind],
                ["Khối lượng", `${fmtInt(qtyN)} cp`],
                [side === "buy" ? "Tổng tiền (gồm phí)" : "Tiền nhận về dự kiến", est ? fmtMoney(est.total) : "—"],
                ...(side === "buy" && check.margin_vnd > 0
                  ? [["Tiền mặt sử dụng", fmtMoney(check.lock_vnd)] as const, ["Tiền vay Margin", fmtMoney(check.margin_vnd)] as const] : []),
                ["Phiên", fmtDate(check.quote.session_day)],
              ] as const).map(([k, v]) => (
                <div key={k} className="flex min-w-0 flex-col gap-0.5">
                  <dt className="text-muted">{k}</dt>
                  <dd className="m-0 truncate font-mono text-sm font-semibold text-fg tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {/* Chỉ hiện tiêu chí Không đạt (khung đỏ); lệnh đạt hết thì gọn: tóm tắt, thiết lập sẵn quy tắc bán, ghi chú, nút */}
            {!check.ok && (
              <div role="alert" className="rounded-lg border border-neg/40 bg-neg/10 px-3 py-2.5 text-xs text-neg">
                <p className="m-0 font-semibold">Lệnh chưa đạt điều kiện, quay lại sửa trước khi đặt:</p>
                <ul aria-label="Tiêu chí không đạt" className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0">
                  {check.checks.filter((c) => c.status !== "ok").map((c) => (
                    <li key={c.name} className="flex items-start gap-2">
                      <XCircle aria-hidden="true" className="mt-px size-4 flex-none" />
                      <span className="min-w-0"><span className="font-semibold">{c.label}</span> · {c.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {side === "buy" && check.ok && (
              <ExitPresets base={kind === "LO" && priceK != null ? priceK : check.quote.ref} value={preset} onChange={setPreset}
                open={presetOpen} onOpenChange={setPresetOpen} />
            )}
            {check.ok && (
              <p className="m-0 text-xs text-muted">
                {tagLabel ? `Lý do: ${tagLabel} · ` : ""}
                {side === "buy" ? `Phong tỏa ${fmtMoney(check.lock_vnd)} (gồm phí)` : `Phong tỏa ${fmtInt(check.lock_shares)} cổ phiếu`} tới
                khi khớp. Tiền ảo, không phải lệnh thật.
              </p>
            )}
            {check.ok && side === "buy" && (
              <p className="m-0 flex justify-between text-sm text-muted">
                Sức mua còn lại
                <strong className="font-mono text-fg">{fmtMoney(account.available_cash - check.lock_vnd)}</strong>
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirming(false)}>Quay lại</Button>
              <Button variant={side === "buy" ? "primary" : "danger"} disabled={busy || blocked || !check.ok} onClick={place}>
                {busy ? "Đang gửi…" : `Xác nhận đặt lệnh · ${action} ${symbol}`}
              </Button>
            </div>
          </Modal>
        )}
      </form>
    </div>
  );
});
