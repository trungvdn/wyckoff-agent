"use client";

// Phiếu Đặt lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#phiếu-lệnh): chiều lệnh, mã, loại lệnh, dải giá, giá, khối
// lượng, nguồn vốn, quy tắc bán kèm lệnh, tóm tắt ảnh hưởng lên tài khoản, rồi bước xem lại ngay trong phiếu. Phần giữa tự cuộn,
// thông báo và nút Đặt lệnh nằm ở chân phiếu có chiều cao cố định nên nút không bao giờ dịch chỗ.
// Server kiểm tra lô 100, bước giá, trần sàn, sức mua và tính ảnh hưởng của lệnh (`impact`); phiếu chỉ hiển thị, riêng tiền dự kiến
// ước tính ngay khi gõ bằng estimate.ts. Không điền sẵn giá hay khối lượng từ tín hiệu Wyckoff, không gợi ý mua bán.
import { ArrowRight, Check, X, XCircle } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useId, useRef, useState } from "react";
import { errMessage, parsePrice } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { addPaperRule, checkPaperOrder, getPaperQuote, placePaperOrder } from "@/lib/api";
import { boardPriceInput, fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPnl, fmtRate, fmtWeight } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import { idleQueue } from "@/lib/whenIdle";
import type { PaperCheck, PaperImpact, PaperKind, PaperOrderInput, PaperOverview, PaperQuote, PaperSide } from "@/lib/types";
import { LOT, borrowPart, cashNeeded, estimateOrder, quickQty, roundToTick, stepPrice, stepQty } from "./estimate";
import { ExitPresets, NO_PRESET, presetText, type ExitPreset } from "./ExitPresets";
import { Term } from "./glossary";
import { noPriceBasis, noPriceText, pnlTone } from "./labels";
import { LoadError } from "./LoadError";
import type { DraftStore } from "./orderDraft";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTrial } from "./PaperHeader";
import { PaperRules } from "./PaperRules";
import { PriceBand } from "./PriceBand";

const KINDS: { id: PaperKind; hint: string }[] = [
  { id: "LO", hint: "Lệnh giới hạn: khớp ở giá đặt hoặc tốt hơn" },
  { id: "MTL", hint: "Lệnh thị trường (trước gọi là MP): khớp theo giá đang giao dịch, phần chưa khớp chờ như lệnh LO" },
  { id: "ATO", hint: "Lệnh khớp theo giá mở cửa" },
  { id: "ATC", hint: "Lệnh khớp theo giá đóng cửa" },
];

const priceInput = boardPriceInput;

/** Nút chọn nhanh dưới ô Khối lượng: phần trăm sức mua (mua) hoặc cổ phiếu khả dụng (bán), làm tròn xuống lô 100 */
const QUICK_PCTS = [25, 50, 75, 100] as const;

/** Chờ người dùng ngừng gõ, kéo rồi mới hỏi server ảnh hưởng của lệnh */
const IMPACT_MS = 300;
/** Hỏi lại báo giá khi đang chọn MTL, để lời báo giờ nhận lệnh theo kịp đồng hồ */
const MTL_REFRESH_MS = 20_000;

const FIELD = "flex h-[38px] min-w-0 items-stretch overflow-hidden rounded-md border bg-sunken focus-within:border-pos short:h-[34px] max-wide:h-11";
const STEP_BTN = "w-9 flex-none cursor-pointer text-base text-fg-2 transition-colors hover:bg-raised hover:text-fg disabled:cursor-default disabled:text-faint disabled:hover:bg-transparent max-wide:w-11";
const FIX_BTN = "flex-none cursor-pointer rounded border border-neg px-1.5 leading-[22px] font-semibold text-neg hover:bg-neg-soft";
const SEG = "h-full flex-1 cursor-pointer rounded px-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40";

/** Phần của tài khoản mà form dùng; trang giữ nguyên tham chiếu khi các số này không đổi (form không vẽ lại theo giá). */
export type TicketAccount = Pick<PaperOverview, "available_cash" | "config" | "live_matching"> & {
  margin: Pick<PaperOverview["margin"], "allowed" | "power_marginable">;
  positions: Pick<PaperOverview["positions"][number], "symbol" | "available" | "pending">[];
};

export const PaperTicket = memo(function PaperTicket({ symbol, onSymbol, account, onPlaced, draft, pick, sellRequest = 0, sideRequest = null, rulesVersion = 0, onClose }: {
  symbol: string;
  onSymbol: (s: string) => void;
  account: TicketAccount;
  onPlaced: () => void;
  /** Kho lệnh đang soạn, để biểu đồ vẽ đường giá đặt và báo lại giá khi kéo */
  draft: DraftStore;
  /** Giá bấm ở khung Bước giá (#89); `n` tăng mỗi lần bấm để bấm lại cùng giá vẫn điền */
  pick?: { price: number; quantity?: number | null; n: number } | null;
  /** Tăng khi bấm nhãn Chốt lãi / Chốt lỗ ở Nắm giữ: chuyển sang chiều Bán và mở khối Quy tắc bán */
  sellRequest?: number;
  /** Chiều lệnh chọn từ ngoài (Bảng giá, nút Bán, phím M, B); `n` đổi mỗi lần */
  sideRequest?: { side: PaperSide; n: number } | null;
  /** Tăng khi quy tắc bán được thêm từ ngoài phiếu: thanh Quy tắc bán tải lại */
  rulesVersion?: number;
  /** Đóng bảng trượt trên điện thoại */
  onClose: () => void;
}) {
  const paperAccount = usePaperAccount();
  const trial = usePaperTrial();
  const [raw, setRaw] = useState(symbol);
  const [side, setSide] = useState<PaperSide>(sideRequest?.side ?? "buy");
  const [kind, setKind] = useState<PaperKind>("LO");
  // nhãn gắn ô nhập bằng htmlFor: dấu (?) là <button>, đặt trong <label> thì nhãn gắn vào nút thay vì ô nhập
  const fieldId = useId();
  const [price, setPrice] = useState(() => (pick ? priceInput(pick.price) : ""));   // mở từ ô giá của Bảng giá
  const [qty, setQty] = useState(() => (pick?.quantity ? String(pick.quantity) : ""));   // từ Cân tỷ trọng của tab Danh mục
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
  const [rulesOpen, setRulesOpen] = useState(false);
  // Quy tắc bán kèm lệnh Mua: không chọn sẵn mức nào
  const [preset, setPreset] = useState<ExitPreset>(NO_PRESET);
  // Ảnh hưởng của lệnh do server tính; đầu vào đổi thì giữ số cũ, làm mờ tới khi có số mới
  const [effect, setEffect] = useState<{ key: string; scope: string; impact: PaperImpact | null } | null>(null);

  // Đổi chiều lệnh thì bỏ lý do đã chọn (mỗi chiều một danh sách)
  const [prevSide, setPrevSide] = useState(side);
  if (side !== prevSide) {
    setPrevSide(side);
    setTag(null);
    setConfirming(false);
  }

  // Dải giá (bấm mức, kéo thanh): điền giá, chuyển về lệnh LO
  const [setPickedPrice] = useState(() => (k: number) => { setKind("LO"); setPrice(priceInput(k)); });

  // Mã đổi (bấm dòng danh mục, ô tìm mã): cập nhật ô nhập ngay trong lúc render; giá, khối lượng của mã cũ bỏ đi
  const [prevSymbol, setPrevSymbol] = useState(symbol);
  if (symbol !== prevSymbol) {
    setPrevSymbol(symbol);
    setRaw(symbol);
    setPrice("");
    setQty("");
    setPreset(NO_PRESET);
    setConfirming(false);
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
    if (pick.quantity) setQty(String(pick.quantity));
    setConfirming(false);
  }
  // Kéo đường lệnh trên biểu đồ
  useEffect(() => draft.onPick((p) => { setKind("LO"); setPrice(priceInput(p)); setConfirming(false); }), [draft]);

  const quoteKey = `${symbol}|${kind}`;
  // Báo giá đã lấy theo (mã, loại lệnh), sống cùng form: đổi lại mã đã xem thì sàn, Tham chiếu/Trần/Sàn, badge Margin có
  // ngay (0ms) trong lúc tải lại cho mới. Mã đang giữ trong Danh mục được tải trước nên bấm dòng Danh mục cũng có ngay.
  const [quoteCache] = useState(() => new Map<string, PaperQuote>());
  useEffect(() => {
    if (!SYMBOL_RE.test(symbol)) return;
    const ctrl = new AbortController();
    getPaperQuote(symbol, kind, ctrl.signal)
      .then((q) => {
        quoteCache.set(`${symbol}|${kind}`, q);
        setQuoted({ key: `${symbol}|${kind}`, quote: q, error: null });
        if (!q.kinds.includes(kind)) setKind("LO");
      })
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.name === "AbortError")) {
          setQuoted({ key: `${symbol}|${kind}`, quote: null, error: errMessage(err, "Không lấy được giá tham chiếu.").message });
        }
      });
    return () => ctrl.abort();
  }, [symbol, kind, quoteCache, quoteAttempt]);
  // MTL: lời báo giờ nhận lệnh đổi theo đồng hồ của server nên hỏi lại định kỳ và khi mở bước xem lại; lỗi mạng thì giữ
  // báo giá đang có, không xóa Tham chiếu / Trần / Sàn
  useEffect(() => {
    if (kind !== "MTL" || !SYMBOL_RE.test(symbol)) return;
    const ctrl = new AbortController();
    const refresh = () => {
      if (document.hidden) return;
      getPaperQuote(symbol, "MTL", ctrl.signal).then((q) => {
        quoteCache.set(`${symbol}|MTL`, q);
        setQuoted({ key: `${symbol}|MTL`, quote: q, error: null });
      }).catch(() => {});
    };
    if (confirming) refresh();
    const timer = setInterval(refresh, MTL_REFRESH_MS);
    return () => { clearInterval(timer); ctrl.abort(); };
  }, [symbol, kind, quoteCache, confirming]);
  const held = account.positions.map((p) => p.symbol).join(",");
  const firstQuoteDone = quoted != null;
  useEffect(() => {
    if (!held || !firstQuoteDone) return;
    const ctrl = new AbortController();
    // Sau khi báo giá của mã đang xem đã về, lúc trang rảnh, từng mã một: không tranh mạng, không hỏi trùng mã đang xem
    const stop = idleQueue(held.split(",").map((s) => () => (quoteCache.has(`${s}|LO`) ? undefined
      : getPaperQuote(s, "LO", ctrl.signal).then((q) => { quoteCache.set(`${s}|LO`, q); }))));
    return () => { stop(); ctrl.abort(); };
  }, [held, firstQuoteDone, quoteCache]);
  const quote = quoted?.key === quoteKey ? quoted.quote : quoteCache.get(quoteKey) ?? null;
  const quoteError = quoted?.key === quoteKey ? quoted.error : null;
  // Đang tải giá mã mới: vẫn hiện Tham chiếu / Trần / Sàn, sàn giao dịch của lần trước (mờ, không bấm được) để khung
  // không đổi chiều cao; mọi phép tính, kiểm tra chỉ dùng `quote` của đúng mã đang nhập
  const shownQuote = quote ?? (quoteError ? null : quoted?.quote ?? null);
  const quoteStale = shownQuote != null && quote == null;

  // Đổi bất kỳ ô nào thì kết quả kiểm tra cũ không còn đúng
  const checkKey = JSON.stringify([symbol, side, kind, price, qty, useMargin, preset]);
  // Lỗi của lần gửi trước hết đúng khi người dùng đã sửa lệnh (đổi mức quy tắc bán thì không tính)
  const errorKey = JSON.stringify([symbol, side, kind, price, qty, useMargin]);
  const [prevErrorKey, setPrevErrorKey] = useState(errorKey);
  if (errorKey !== prevErrorKey) {
    setPrevErrorKey(errorKey);
    setError(null);
  }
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
  // do server tính khi kiểm tra. Mua MTL, ATO, ATC tính theo giá trần như tiền phong tỏa, bán thì theo tham chiếu.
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
  const blocked = !!band || !!tickOff || lotOff || noShares || overBudget || overSell;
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
  const tags = account.config.reason_tags?.[side] ?? [];

  // Hỏi server ảnh hưởng của lệnh khi đủ giá, khối lượng hợp lệ. Lỗi (mất mạng, mã lạ) thì các dòng này về "—": tiền dự kiến vẫn
  // có, và bấm Đặt lệnh sẽ báo lỗi thật
  const wantImpact = est != null && !band && !tickOff && !lotOff && quote != null;
  const effectScope = `${paperAccount ?? ""}|${symbol}|${side}`;
  const effectKey = wantImpact ? `${paperAccount ?? ""}|${account.available_cash}|${checkKey}` : "";
  const impactBody = wantImpact ? JSON.stringify({ symbol, side, kind, price: kind === "LO" ? priceK : null, quantity: qtyN, tag: null, margin: marginOn,
    loss_pct: side === "buy" ? preset.loss : null, profit_pct: side === "buy" ? preset.profit : null }) : "";
  useEffect(() => {
    if (!impactBody) return;
    const ctl = new AbortController();
    const id = window.setTimeout(() => {
      checkPaperOrder(JSON.parse(impactBody), paperAccount, ctl.signal)
        .then((c) => setEffect({ key: effectKey, scope: effectScope, impact: c.impact }))
        .catch(() => { if (!ctl.signal.aborted) setEffect({ key: effectKey, scope: effectScope, impact: null }); });
    }, IMPACT_MS);
    return () => { window.clearTimeout(id); ctl.abort(); };
  }, [impactBody, effectKey, effectScope, paperAccount]);
  const impact = wantImpact && effect?.scope === effectScope ? effect.impact : null;
  const impactStale = impact != null && effect?.key !== effectKey;

  // Ghi lệnh đang soạn cho biểu đồ: chỉ khi giá hợp lệ và báo giá đúng mã. Rời trang thì bỏ đường lệnh
  const linePrice = kind === "LO" && !band && !tickOff ? priceK : null;
  const lineQty = qtyOk ? qtyN : 0;
  // Mức quy tắc đang hiện phải đúng với nút đang chọn (đổi mức thì chờ số mới)
  const lossLine = impact?.loss?.pct === preset.loss ? impact?.loss ?? null : null;
  const profitLine = impact?.profit?.pct === preset.profit ? impact?.profit ?? null : null;
  useEffect(() => {
    draft.set(quote ? { symbol, side, price: linePrice, quantity: lineQty, floor: quote.floor, ceiling: quote.ceiling, bands: quote.tick_bands,
      loss: lossLine, profit: profitLine } : null);
  }, [draft, quote, symbol, side, linePrice, lineQty, lossLine, profitLine]);
  useEffect(() => () => draft.set(null), [draft]);

  function commitSymbol() {
    const s = raw.trim().toUpperCase();
    if (SYMBOL_RE.test(s) && s !== symbol) onSymbol(s);
  }

  // Bấm Đặt lệnh: server kiểm tra 6 tiêu chí rồi phiếu chuyển sang bước xem lại
  async function openConfirm(e: React.FormEvent) {
    e.preventDefault();
    // Còn đang hiện báo giá của mã cũ (vài chục ms sau khi đổi mã): bỏ qua lần bấm, không khóa nút để nút không nháy.
    // Lệnh chỉ gửi khi badge, công tắc Margin đang hiện đúng là của mã mới
    if (quoteStale) return;
    setError(null);
    const body = input();
    if (!body) {
      setError(kind === "LO" ? "Nhập mã, giá và khối lượng." : "Nhập mã và khối lượng.");
      return;
    }
    setBusy(true);
    try {
      setCheck(await checkPaperOrder({ ...body, loss_pct: side === "buy" ? preset.loss : null, profit_pct: side === "buy" ? preset.profit : null }, paperAccount));
      setConfirming(true);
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
      setTag(null);   // giá, khối lượng giữ nguyên: bảng tiền dự kiến vẫn tính theo ô đang nhập
      // Lệnh đã nhận mới lưu quy tắc thiết lập sẵn; lưu lỗi thì lệnh vẫn giữ, báo ở vùng thông báo
      const rules = side === "buy" ? preset : NO_PRESET;
      let saved = "";
      let ruleError = false;
      if (rules.loss != null || rules.profit != null) {
        try {
          if (rules.loss != null) await addPaperRule(o.symbol, "loss_pct", rules.loss, "loss", undefined, paperAccount);
          if (rules.profit != null) await addPaperRule(o.symbol, "profit_pct", rules.profit, "profit", undefined, paperAccount);
          saved = ` Quy tắc bán: ${presetText(rules)}.`;
        } catch (err) {
          ruleError = true;
          setError(`Đã nhận lệnh nhưng chưa lưu được quy tắc bán: ${errMessage(err, "lỗi không rõ").message}`);
        }
      }
      setPreset(NO_PRESET);
      // Khớp trong phiên đang bật thì LO, MTL khớp ngay theo lệnh khớp thật; ATO, ATC khớp sau phiên (phiên chơi thử thì API trả `live_matching` false)
      const live = account.live_matching && (kind === "LO" || kind === "MTL");
      setToast((t) => ({ id: (t?.id ?? 0) + 1, text: `Đã nhận lệnh ${side === "buy" ? "mua" : "bán"} ${fmtInt(o.quantity)} ${o.symbol}, ${live ? "áp dụng" : "khớp sau"} phiên ${fmtDate(o.session_date)}.${saved}` }));
      onPlaced();
      if (!ruleError) onClose();     // điện thoại: thu phiếu lại để thấy biểu đồ và lệnh vừa đặt
    } catch (err) {
      setConfirming(false);
      setError(errMessage(err, "Không đặt được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  const kinds = quote?.kinds ?? ["LO"];
  const word = side === "buy" ? "Mua" : "Bán";
  const reviewing = confirming && check != null;
  const reviewRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const wasReviewing = useRef(false);
  // Sang bước xem lại thì con trỏ vào đó; quay về phiếu thì trả con trỏ cho nút Đặt lệnh (đừng rơi về đầu trang)
  useEffect(() => {
    if (reviewing) reviewRef.current?.focus();
    else if (wasReviewing.current && document.activeElement === document.body) formRef.current?.querySelector<HTMLElement>("button[type=submit]")?.focus();
    wasReviewing.current = reviewing;
  }, [reviewing]);
  const closeBtn = (
    <button type="button" onClick={onClose} aria-label="Đóng phiếu lệnh" className="grid w-12 flex-none cursor-pointer place-items-center text-muted hover:text-fg wide:hidden">
      <X aria-hidden="true" className="size-5" />
    </button>
  );
  if (reviewing) {
    return (
      <OrderReview ref={reviewRef} check={check} side={side} kind={kind} symbol={symbol} qty={qtyN} priceK={priceK} est={est} preset={side === "buy" ? preset : NO_PRESET}
        tags={tags} tag={tag} onTag={setTag} busy={busy} onBack={() => setConfirming(false)} onPlace={() => void place()} close={closeBtn} feePct={account.config.fee_pct} />
    );
  }
  const strong = "text-[13px] font-semibold text-fg";
  return (
    <form ref={formRef} onSubmit={openConfirm} className="flex h-full min-h-0 min-w-0 flex-col" aria-label="Đặt lệnh giả lập">
      <Toast toast={toast} />
      <div className="flex h-[46px] flex-none border-b border-line short:h-10 max-wide:h-12">
        <div role="group" aria-label="Chiều lệnh" className="grid min-w-0 flex-1 grid-cols-2">
          {(["buy", "sell"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} aria-keyshortcuts={s === "buy" ? "M" : "B"} title={`Phím ${s === "buy" ? "M" : "B"}`}
              className={cx("cursor-pointer border-b-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg",
                side === s
                  ? (s === "buy" ? "border-pos bg-pos-soft text-pos" : "border-neg bg-neg-soft text-neg")
                  : "border-transparent text-muted hover:bg-raised hover:text-fg")}>
              {s === "buy" ? "Mua" : "Bán"}
            </button>
          ))}
        </div>
        {closeBtn}
      </div>

      <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 py-3 text-xs short:gap-[7px] short:py-2 max-wide:gap-3.5">
        {/* Mã gõ thẳng được; sàn, Margin của mã giữ chỗ khi báo giá mã mới chưa về */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            {/* aria-label: tên ô luôn là "Mã" */}
            <input aria-label="Mã" value={raw} maxLength={10} autoComplete="off" spellCheck={false}
              className="block h-7 w-24 rounded border border-transparent bg-transparent px-1 -ml-1 text-lg font-bold text-fg uppercase outline-none hover:border-line-strong focus:border-pos focus:bg-sunken"
              onChange={(e) => setRaw(e.target.value)} onBlur={commitSymbol}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitSymbol(); } }} />
            <span className={cx("block h-[18px] truncate leading-[18px] text-muted transition-opacity duration-150", !shownQuote && "invisible", quoteStale && "opacity-60")}>
              {shownQuote?.exchange ?? "HOSE"}{marginAllowed && ` · ${shownMarginable ? `Margin ${fmtRate(shownQuote?.margin_ratio_pct)}` : "Chỉ tiền mặt"}`}
            </span>
          </div>
          <div className="flex flex-none items-center gap-1">
            <Term k="kind" float />
            <div role="radiogroup" aria-label="Loại lệnh" className="flex h-8 w-[156px] rounded-md bg-sunken p-0.5">
              {KINDS.map((k) => (
                <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} disabled={!kinds.includes(k.id)} title={k.hint} onClick={() => setKind(k.id)}
                  className={cx(SEG, kind === k.id ? "bg-raised text-fg" : "text-muted hover:text-fg")}>{k.id}</button>
              ))}
            </div>
          </div>
        </div>

        <PriceBand quote={shownQuote} stale={quoteStale} price={kind === "LO" ? priceK : null} fallback={suggest} locked={kind !== "LO"} onPick={setPickedPrice} />

        <div className="grid grid-cols-[82px_minmax(0,1fr)] items-center gap-x-2 gap-y-2 short:gap-y-1.5">
          <label htmlFor={`${fieldId}-price`} className="leading-4 text-muted"><span className="block text-[13px] text-fg-2">Giá</span>nghìn đồng</label>
          <div className={cx(FIELD, band || tickOff ? "border-neg focus-within:border-neg" : "border-field-line", kind !== "LO" && "opacity-70")}>
            <button type="button" aria-label="Giảm một bước giá" disabled={!canStepPrice} onClick={() => stepPriceBy(-1)} className={STEP_BTN}>−</button>
            <input id={`${fieldId}-price`} aria-label="Giá (nghìn đồng)" inputMode="decimal" autoComplete="off"
              className="w-full min-w-0 bg-transparent text-center font-mono text-[15px] font-semibold text-fg tabular-nums outline-none placeholder:font-normal placeholder:text-muted"
              value={kind === "LO" ? price : ""} disabled={kind !== "LO"} aria-invalid={band || tickOff ? true : undefined} aria-describedby={`${fieldId}-status`}
              placeholder={kind !== "LO" ? noPriceText(kind) : suggest != null ? fmtBoardPrice(suggest) : ""} onChange={(e) => setPrice(e.target.value)}
              onKeyDown={(e) => { if (canStepPrice && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); stepPriceBy(e.key === "ArrowUp" ? 1 : -1); } }} />
            <button type="button" aria-label="Tăng một bước giá" disabled={!canStepPrice} onClick={() => stepPriceBy(1)} className={STEP_BTN}>+</button>
          </div>
          <label htmlFor={`${fieldId}-qty`} className="leading-4 text-muted"><span className="block text-[13px] text-fg-2">Khối lượng</span>cổ phiếu</label>
          <div className={cx(FIELD, lotOff ? "border-neg focus-within:border-neg" : "border-field-line")}>
            <button type="button" aria-label="Giảm 100 cổ phiếu" onClick={() => setQty(stepQty(qty, -1))} className={STEP_BTN}>−</button>
            <input id={`${fieldId}-qty`} aria-label="Khối lượng (cổ phiếu)" inputMode="numeric" autoComplete="off" placeholder="100"
              className="w-full min-w-0 bg-transparent text-center font-mono text-[15px] font-semibold text-fg tabular-nums outline-none placeholder:font-normal placeholder:text-muted"
              value={qty} aria-invalid={lotOff ? true : undefined} aria-describedby={`${fieldId}-status`} onChange={(e) => setQty(e.target.value)}
              onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setQty(stepQty(qty, e.key === "ArrowUp" ? 1 : -1)); } }} />
            <button type="button" aria-label="Tăng 100 cổ phiếu" onClick={() => setQty(stepQty(qty, 1))} className={STEP_BTN}>+</button>
          </div>
          {/* Chọn nhanh theo sức mua (mua, theo nguồn vốn đang chọn) hoặc cổ phiếu khả dụng (bán), làm tròn xuống lô 100 */}
          <div role="group" aria-label={side === "buy" ? "Chọn nhanh theo sức mua" : "Chọn nhanh theo cổ phiếu khả dụng"} className="col-start-2 grid grid-cols-4 gap-1.5">
            {QUICK_PCTS.map((p) => {
              const n = quickQty(side, p, account.available_cash, maxPriceK, pos?.available ?? 0, account.config.fee_pct, marginPct);
              const what = side === "buy" ? "sức mua" : "khả dụng";
              const label = n > 0 ? `${p}% ${what}: ${fmtInt(n)} cổ phiếu` : `${p}% ${what}: chưa đủ 100 cổ phiếu`;
              return (
                <button key={p} type="button" disabled={n <= 0 || quoteStale} title={label} aria-label={`Điền ${label}`} onClick={() => fillQty(n)}
                  className={cx("h-6 cursor-pointer rounded border font-mono tabular-nums transition-colors disabled:cursor-default disabled:opacity-40 max-wide:h-9",
                    qtyOk && qtyN === n && n > 0 ? "border-muted bg-raised font-semibold text-fg" : "border-line-strong text-fg-2 enabled:hover:border-muted enabled:hover:text-fg")}>
                  {p}%
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-h-7 items-center justify-between gap-2">
          {side === "buy" ? (
            <>
              <span className="min-w-0 text-muted">
                <span className="flex items-center gap-1">{shownMarginOn ? "Sức mua Margin" : "Sức mua"} <Term k={shownMarginOn ? "marginPower" : "buyingPower"} float /></span>
                <button type="button" disabled={maxQty <= 0} onClick={fillMax} title={maxTitle} aria-label={maxTitle}
                  className={cx("cursor-pointer font-mono tabular-nums hover:text-pos disabled:cursor-default disabled:hover:text-fg", strong)}>{fmtMoney(shownPower)}</button>
              </span>
              {marginAllowed && (
                <span title={shownMarginable ? "Nguồn vốn của lệnh mua: toàn bộ tiền mặt, hoặc vay Margin theo tỷ lệ của mã" : "Mã này chỉ giao dịch bằng tiền mặt"} className="flex-none">
                  <span role="radiogroup" aria-label="Nguồn vốn của lệnh mua" className="flex h-8 rounded-md bg-sunken p-0.5">
                    <button type="button" role="radio" aria-checked={!shownMarginOn} onClick={() => setUseMargin(false)} className={cx(SEG, !shownMarginOn ? "bg-raised text-fg" : "text-muted hover:text-fg")}>Tiền mặt</button>
                    <button type="button" role="radio" aria-checked={shownMarginOn} disabled={!shownMarginable} onClick={() => setUseMargin(true)} className={cx(SEG, shownMarginOn ? "bg-raised text-ref" : "text-muted hover:text-fg")}>
                      Margin{shownMarginable && ` ${fmtRate(shownQuote?.margin_ratio_pct)}`}
                    </button>
                  </span>
                </span>
              )}
            </>
          ) : (
            <span className="flex flex-wrap items-center gap-x-1 text-muted">Khả dụng <Term k="available" float />{" "}
              <button type="button" disabled={maxQty <= 0} onClick={fillMax} title={maxTitle} aria-label={maxTitle}
                className={cx("cursor-pointer font-mono tabular-nums hover:text-pos disabled:cursor-default disabled:hover:text-fg", strong)}>{fmtInt(pos?.available ?? 0)} cp</button>
              {pos?.pending ? <>· chờ về <Term k="pending" float /> <span className="font-mono tabular-nums">{fmtInt(pos.pending)}</span> cp</> : null}
            </span>
          )}
        </div>

        <div className="border-t border-line pt-2.5 short:pt-1.5">
          {side === "buy" ? <ExitPresets value={preset} onChange={setPreset} />
            : <PaperRules symbol={symbol} version={rulesVersion} onChanged={onPlaced} open={rulesOpen} onOpenChange={setRulesOpen} />}
        </div>

        {/* Tóm tắt luôn đủ dòng, chưa nhập thì "—": gõ, đổi mã hay đổi nguồn vốn không làm phiếu cao lên hay thấp xuống */}
        <dl aria-label="Tổng tiền dự kiến" className="m-0 flex flex-col gap-1 border-t border-line pt-2.5 short:gap-0.5 short:pt-1.5">
          <Row k="Giá trị lệnh" note={est && kind !== "LO" ? noPriceBasis(side) : undefined}>{est ? fmtMoney(est.value) : "—"}</Row>
          <Row k={side === "buy" ? `Phí (${fmtRate(account.config.fee_pct)})` : `Phí (${fmtRate(account.config.fee_pct)}) và thuế (${fmtRate(account.config.sell_tax_pct)})`}>{est ? fmtMoney(est.fee + est.tax) : "—"}</Row>
          {side === "buy" && marginAllowed && <Row k={`Vay Margin${shownMarginPct > 0 ? ` (${fmtRate(shownMarginPct)})` : ""}`} tone={borrow > 0 ? "text-ref" : undefined}>{est ? fmtMoney(borrow) : "—"}</Row>}
          <Row k={side === "buy" ? "Tiền mặt cần có" : "Tiền nhận về"} strong>{est ? fmtMoney(side === "buy" ? cashUse : est.total) : "—"}</Row>
          <Row k="Tỷ trọng mã trong tài sản" dim={impactStale}><Arrow a={impact && fmtWeight(impact.weight_before ?? 0)} b={impact && fmtWeight(impact.weight_after ?? 0)} /></Row>
          {side === "buy" ? (
            <>
              <Row k="Giá hòa vốn" dim={impactStale} help={<HelpTip term="Giá hòa vốn" float>Giá thấp nhất bán hết mà không lỗ, đã tính phí mua, phí bán và thuế bán.</HelpTip>}>{fmtBoardPrice(impact?.breakeven)}</Row>
              <Row k={preset.loss != null ? `Lỗ nếu chốt -${preset.loss}%` : "Lỗ nếu chốt lỗ"} dim={impactStale} tone={lossLine ? pnlTone(lossLine.pnl_vnd) : undefined}
                help={<HelpTip term="Lỗ nếu chốt lỗ" float>Tiền lỗ dự kiến nếu bán hết mã này đúng ở mức Chốt lỗ, đã trừ phí và thuế; trong ngoặc là phần trăm trên tổng tài sản. Giá thật có thể nhảy qua mức này nên lỗ có thể lớn hơn.</HelpTip>}>
                {lossLine ? <>{fmtMoney(lossLine.pnl_vnd, true)}{lossLine.nav_pct != null && <span className="text-muted"> ({fmtWeight(Math.abs(lossLine.nav_pct))})</span>}</> : "—"}
              </Row>
            </>
          ) : (
            <>
              <Row k="Lãi lỗ chốt dự kiến" dim={impactStale} tone={impact ? pnlTone(impact.realized_vnd) : undefined}>{impact?.realized_vnd == null ? "—" : fmtPnl(impact.realized_vnd, impact.realized_pct)}</Row>
              <Row k="Khả dụng sau khi bán">{est && !overSell && !noShares ? `${fmtInt((pos?.available ?? 0) - qtyN)} cp` : "—"}</Row>
            </>
          )}
        </dl>
      </div>

      <div className="flex flex-none flex-col gap-1.5 border-t border-line px-3.5 py-2 max-wide:pb-[max(8px,env(safe-area-inset-bottom))]">
        {/* Vùng thông báo cao cố định (hai dòng), căn giữa: có hay không có nội dung, nút Đặt lệnh vẫn đứng yên */}
        <div id={`${fieldId}-status`} aria-live="polite" className="flex h-9 min-w-0 items-center text-xs leading-4 short:h-8">
          {error ? <p role="alert" title={error} className="m-0 line-clamp-2 text-neg">{error}</p>
            : quoteError ? <LoadError message={quoteError} className="w-full px-2 py-0.5 text-xs" onRetry={() => { setQuoted(null); setQuoteAttempt((n) => n + 1); }} />
            : band ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 text-neg">
                <span>{band.dir} giá {band.label} {fmtBoardPrice(band.to)}.</span>
                <button type="button" onClick={() => setPrice(priceInput(band.to))} className={FIX_BTN}>Đặt bằng giá {band.label}</button>
              </p>
            )
            : tickOff ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 text-neg">
                <span>Giá chưa đúng bước giá.</span>
                {[tickOff.lo, tickOff.hi].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
                  <button key={v} type="button" onClick={() => setPrice(priceInput(v))} className={FIX_BTN}>Đặt {fmtBoardPrice(v)}</button>
                ))}
              </p>
            )
            : lotOff ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 text-neg">
                <span>Khối lượng phải là bội số của {LOT}.</span>
                <button type="button" onClick={() => setQty(String(lotFix))} className={FIX_BTN}>Đặt {fmtInt(lotFix)} cp</button>
              </p>
            )
            : noShares ? <p className="m-0 text-muted">Chưa có cổ phiếu {symbol} khả dụng để bán.</p>
            : overSell ? (
              <p className="m-0 flex flex-wrap items-center gap-x-2 text-neg">
                <span>Vượt số cổ phiếu khả dụng ({fmtInt(pos?.available ?? 0)} cp).</span>
                {maxQty > 0 && <button type="button" onClick={fillMax} className={FIX_BTN}>Đặt {fmtInt(maxQty)} cp</button>}
              </p>
            )
            : overBudget && est ? (
              <p title={`Cần tiền mặt ${fmtMoney(cashUse)}, khả dụng ${fmtMoney(account.available_cash)}.`} className="m-0 flex flex-wrap items-center gap-x-2 text-neg">
                <span>Vượt sức mua: thiếu {fmtMoney(cashUse - account.available_cash)}.</span>
                {maxQty > 0 && <button type="button" onClick={fillMax} className={FIX_BTN}>Đặt {fmtInt(maxQty)} cp</button>}
              </p>
            )
            : kind === "MTL" && shownQuote?.kind_issue ? <p title={shownQuote.kind_issue} className="m-0 line-clamp-2 text-notice-warn">{shownQuote.kind_issue}</p>
            : trial ? <p className="m-0 text-muted">Chơi thử khớp sau phiên (từ 15:10). <Link href="/dang-ky" className="font-semibold text-pos underline underline-offset-2">Đăng ký</Link> để khớp trong phiên.</p>
            : kind === "MTL" && side === "buy" ? <p className="m-0 text-muted">Tạm giữ tiền theo giá trần, khớp xong trả lại phần thừa. Tiền ảo, không gửi lên sàn.</p>
            : <p className="m-0 text-muted">{quote ? `Áp dụng phiên ${fmtDate(quote.session_day)}. Tiền ảo, không gửi lên sàn.` : "Tiền ảo, không gửi lên sàn."}</p>}
        </div>
        <Button type="submit" variant={side === "sell" ? "danger" : "primary"} disabled={busy || blocked}
          className={cx("w-full short:h-10! max-wide:h-12!", blocked && "disabled:cursor-not-allowed! disabled:opacity-45!")}>
          {busy ? "Đang kiểm tra…" : `Đặt lệnh ${word}`}
        </Button>
      </div>
    </form>
  );
});

/** Một dòng tóm tắt: nhãn trái, số phải, cao cố định. `dim`: số của đầu vào trước, đang chờ số mới. */
function Row({ k, children, strong = false, tone, note, dim = false, help }: {
  k: string; children: React.ReactNode; strong?: boolean; tone?: string; note?: string; dim?: boolean; help?: React.ReactNode;
}) {
  return (
    <div className="flex h-[18px] items-center justify-between gap-3">
      <dt className={cx("flex min-w-0 items-center gap-1 truncate", strong ? "font-semibold text-fg" : "text-muted")}>{k}{note && <span className="text-muted">({note})</span>}{help}</dt>
      <dd className={cx("m-0 flex-none text-right font-mono whitespace-nowrap tabular-nums transition-opacity duration-150", strong ? "text-sm font-semibold text-fg" : tone ?? "text-fg", dim && "opacity-50")}>{children}</dd>
    </div>
  );
}

/** Trước → sau; chưa có số thì "—". */
function Arrow({ a, b }: { a: string | null; b: string | null }) {
  if (a == null || b == null) return <>—</>;
  return <span className="inline-flex items-center gap-1"><span className="text-muted">{a}</span><ArrowRight aria-label="thành" className="size-3 text-muted" />{b}</span>;
}

/** Bước xem lại trước khi gửi, thay chỗ phiếu: lệnh, tài khoản trước và sau, tiêu chí server đã kiểm tra, lý do vào lệnh. */
function OrderReview({ ref, check, side, kind, symbol, qty, priceK, est, preset, tags, tag, onTag, busy, onBack, onPlace, close, feePct }: {
  ref: React.Ref<HTMLElement>;
  check: PaperCheck; side: PaperSide; kind: PaperKind; symbol: string; qty: number; priceK: number | null;
  est: ReturnType<typeof estimateOrder> | null; preset: ExitPreset;
  tags: { id: string; label: string }[]; tag: string | null; onTag: (t: string | null) => void;
  busy: boolean; onBack: () => void; onPlace: () => void; close: React.ReactNode; feePct: number;
}) {
  const buy = side === "buy";
  const x = check.impact;
  const failed = check.checks.filter((c) => c.status !== "ok");
  const money: [string, string | null, string | null][] = x ? [
    ["Tiền mặt", fmtMoney(x.cash_before), fmtMoney(x.cash_after)],
    ...(buy ? [] : [[`${symbol} khả dụng`, `${fmtInt(x.available_before)} cp`, `${fmtInt(x.available_after)} cp`] as [string, string, string]]),
    [`Tỷ trọng ${symbol}`, fmtWeight(x.weight_before ?? 0), fmtWeight(x.weight_after ?? 0)],
    ["Giá vốn", fmtBoardPrice(x.avg_cost_before), fmtBoardPrice(x.avg_cost_after)],
  ] : [];
  return (
    <section ref={ref} tabIndex={-1} aria-label="Xác nhận lệnh giả lập" className="flex h-full min-h-0 flex-col outline-none"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onBack(); } }}>
      <div className="flex h-[46px] flex-none items-center border-b border-line pl-3.5 short:h-10 max-wide:h-12">
        <h2 className="m-0 min-w-0 flex-1 text-sm font-semibold">Kiểm tra lại lệnh</h2>
        {close}
      </div>
      <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-3 text-xs">
        <div className={cx("rounded-md border-l-[3px] px-3 py-2.5", buy ? "border-pos bg-pos-soft" : "border-neg bg-neg-soft")}>
          <p className="m-0 text-base font-semibold text-fg"><span className={buy ? "text-pos" : "text-neg"}>{buy ? "Mua" : "Bán"}</span> <span className="tabular-nums">{fmtInt(qty)}</span> {symbol}</p>
          <p className="m-0 mt-0.5 text-[13px] text-fg-2">{kind === "LO" && priceK != null ? <>Giá đặt <span className="font-mono tabular-nums">{fmtBoardPrice(priceK)}</span> (LO)</> : kind === "MTL" ? "Theo giá thị trường (MTL)" : noPriceText(kind)}, phiên <span className="tabular-nums">{fmtDate(check.quote.session_day)}</span></p>
        </div>
        {/* Không đạt: nêu đủ từng tiêu chí; đạt hết: một dòng */}
        {!check.ok ? (
          <div role="alert" className="rounded-md border border-neg/40 bg-neg/10 px-3 py-2.5 text-neg">
            <p className="m-0 font-semibold">Lệnh chưa đạt điều kiện, quay lại sửa trước khi đặt:</p>
            <ul aria-label="Tiêu chí không đạt" className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0">
              {failed.map((c) => (
                <li key={c.name} className="flex items-start gap-2">
                  <XCircle aria-hidden="true" className="mt-px size-4 flex-none" />
                  <span className="min-w-0"><span className="font-semibold">{c.label}</span> · {c.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="m-0 flex items-center gap-1.5 text-fg-2"><Check aria-hidden="true" className="size-4 flex-none text-pos" /> Đạt cả {fmtInt(check.checks.length)} tiêu chí kiểm tra lệnh.</p>
        )}
        <dl className="m-0 flex flex-col gap-1">
          <Row k="Giá trị lệnh" note={est && kind !== "LO" ? noPriceBasis(side) : undefined}>{est ? fmtMoney(est.value) : "—"}</Row>
          <Row k={buy ? `Phí (${fmtRate(feePct)})` : "Phí và thuế"}>{est ? fmtMoney(est.fee + est.tax) : "—"}</Row>
          {buy && check.margin_vnd > 0 && <Row k="Vay Margin" tone="text-ref">{fmtMoney(check.margin_vnd)}</Row>}
          <Row k={buy ? "Phong tỏa tới khi khớp" : "Tiền nhận về dự kiến"} strong>{buy ? fmtMoney(check.lock_vnd) : est ? fmtMoney(est.total) : "—"}</Row>
        </dl>
        {x && (
          <table className="w-full border-collapse">
            <caption className="pb-1 text-left text-[13px] font-semibold text-fg">Nếu lệnh khớp hết{kind !== "LO" && ` ${noPriceBasis(side)}`}</caption>
            <thead><tr className="text-muted">
              <th scope="col" className="py-1 text-left font-medium"><span className="sr-only">Chỉ tiêu</span></th>
              <th scope="col" className="py-1 text-right font-medium">Trước</th><th scope="col" className="py-1 text-right font-medium">Sau</th>
            </tr></thead>
            <tbody>
              {money.map(([k, a, b]) => (
                <tr key={k} className="border-t border-line">
                  <th scope="row" className="py-1.5 text-left font-normal text-muted">{k}</th>
                  <td className="py-1.5 pl-2 text-right font-mono whitespace-nowrap text-muted tabular-nums">{a}</td>
                  <td className="py-1.5 pl-2 text-right font-mono font-medium whitespace-nowrap text-fg tabular-nums">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {x && buy && (
          <dl className="m-0 flex flex-col gap-1">
            <Row k="Giá hòa vốn">{fmtBoardPrice(x.breakeven)}</Row>
            {([["Chốt lỗ", x.loss, "-"], ["Chốt lãi", x.profit, "+"]] as const).map(([k, v, sign]) => v && (
              <Row key={k} k={`${k} ${sign}${fmtRate(v.pct)} ở ${fmtBoardPrice(v.trigger)}`} tone={pnlTone(v.pnl_vnd)}>{fmtMoney(v.pnl_vnd, true)}</Row>
            ))}
          </dl>
        )}
        {x && !buy && x.realized_vnd != null && <dl className="m-0"><Row k="Lãi lỗ chốt dự kiến" tone={pnlTone(x.realized_vnd)}>{fmtPnl(x.realized_vnd, x.realized_pct)}</Row></dl>}
        {check.ok && tags.length > 0 && (
          <div role="group" aria-label="Lý do vào lệnh" className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1 text-muted">Lý do vào lệnh (tùy chọn) <Term k="reason" float /></span>
            <span className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <button key={t.id} type="button" aria-pressed={tag === t.id} onClick={() => onTag(tag === t.id ? null : t.id)}
                  className={cx("min-h-7 cursor-pointer rounded-full border px-2.5 transition-colors max-wide:min-h-9", tag === t.id ? "border-attn bg-attn-soft font-semibold text-fg" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
                  {t.label}
                </button>
              ))}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-none flex-col gap-2 border-t border-line px-3.5 py-2 max-wide:pb-[max(8px,env(safe-area-inset-bottom))]">
        <p className="m-0 text-xs text-muted">{presetText(preset) ? `Đặt kèm quy tắc bán: ${presetText(preset)}. ` : ""}Tiền ảo, không phải lệnh thật.</p>
        <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-2">
          <Button variant="ghost" onClick={onBack} className="short:h-10! max-wide:h-12!">Sửa</Button>
          <Button variant={buy ? "primary" : "danger"} disabled={busy || !check.ok} onClick={onPlace} className="px-2! short:h-10! max-wide:h-12!">{busy ? "Đang gửi…" : "Xác nhận đặt lệnh"}</Button>
        </div>
      </div>
    </section>
  );
}
