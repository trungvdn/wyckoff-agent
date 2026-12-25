"use client";

// Hộp Sửa lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#sửa-lệnh): giá, khối lượng mới của lệnh LO đang chờ.
// Như sàn thật, sửa là hủy phần chưa khớp rồi đặt lại từ lúc sửa; khối lượng mới là tổng, phần đã khớp trước lúc sửa
// (`done`, cả ở các lệnh trước trong chuỗi sửa) được trừ. Server kiểm tra như lúc đặt lệnh; hộp này chỉ hiển thị.
import { Loader2, Minus, PencilLine, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { errMessage, parsePrice } from "@/components/portfolio/orderFormBits";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { checkPaperModify, getPaperQuote, modifyPaperOrder } from "@/lib/api";
import { boardPriceInput, fmtBoardPrice, fmtInt, fmtMoney, fmtTime } from "@/lib/format";
import type { PaperModifyCheck, PaperOrder, PaperQuote } from "@/lib/types";
import { LOT, stepPrice, stepQty } from "./estimate";
import { SIDE } from "./labels";
import { PriorNote } from "./Matched";

const priceInput = boardPriceInput;

export function ModifyOrderDialog({ order: o, account, onClose, onDone }: {
  order: PaperOrder;
  account?: string | null;
  onClose: () => void;
  onDone: (o: PaperOrder) => void;
}) {
  const id = useId();
  const [price, setPrice] = useState(o.price == null ? "" : priceInput(o.price));
  const [qty, setQty] = useState(String(o.quantity));
  const [quote, setQuote] = useState<PaperQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const priceN = parsePrice(price);
  const qtyN = Number(qty.replace(/\./g, ""));
  // Tổng không lớn hơn phần đã khớp vẫn gửi kiểm tra: server trả câu giải thích, nút Xác nhận sửa khóa
  const qtyOk = Number.isInteger(qtyN) && qtyN >= LOT && qtyN % LOT === 0;
  const minQty = (Math.floor(o.done / LOT) + 1) * LOT;      // nút giảm lô dừng ở lô nhỏ nhất còn sửa được
  const valid = priceN != null && qtyOk;
  const changed = valid && (Math.round(priceN * 100) !== Math.round((o.price ?? 0) * 100) || qtyN !== o.quantity);

  // Bước giá lấy từ API (tick_bands của sàn), cùng hàm với khung Đặt lệnh
  useEffect(() => {
    const ac = new AbortController();
    getPaperQuote(o.symbol, "LO", ac.signal).then(setQuote).catch(() => {});
    return () => ac.abort();
  }, [o.symbol]);

  // Tự kiểm tra ở server sau khi ngừng gõ 300ms; kết quả gắn với đúng cặp giá, KL đã kiểm tra nên nhập tiếp thì cũ tự bỏ
  const key = `${priceN}|${qtyN}`;
  const [done, setDone] = useState<{ key: string; check: PaperModifyCheck | null; error?: string } | null>(null);
  useEffect(() => {
    if (!changed || priceN == null) return;
    let live = true;
    const t = setTimeout(() => {
      checkPaperModify(o.id, { price: priceN, quantity: qtyN }, account)
        .then((r) => { if (live) setDone({ key, check: r }); })
        .catch((err) => { if (live) setDone({ key, check: null, error: errMessage(err, "Không kiểm tra được lệnh.").message }); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [changed, priceN, qtyN, key, o.id, account]);
  const current = changed && done?.key === key ? done : null;
  const checking = changed && !current;
  // Kết quả gần nhất vẫn hiện (mờ đi) khi đang kiểm tra lại, không xóa rồi vẽ lại: số không nhảy theo từng phím gõ
  const shown = changed ? done : null;
  const stale = checking && !!shown;
  const check = shown?.check ?? null;

  const canSave = changed && !!current?.check?.ok && !checking && !busy;

  async function save() {
    if (!canSave || priceN == null) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await modifyPaperOrder(o.id, { price: priceN, quantity: qtyN }, account));
    } catch (err) {
      setError(errMessage(err, "Không sửa được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  const stepPriceBy = (dir: 1 | -1) => {
    if (!quote?.tick_bands?.length) return;
    setPrice(priceInput(stepPrice(priceN ?? o.price ?? quote.ref, dir, quote.tick_bands, quote.floor, quote.ceiling)));
    setError(null);
  };
  const stepQtyBy = (dir: 1 | -1) => {
    setQty(String(Math.max(Number(stepQty(qty, dir)), minQty)));
    setError(null);
  };
  const edit = (f: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    f(e.target.value);
    setError(null);
  };

  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const buy = o.side === "buy";
  const stepBtn = "grid h-full w-9 shrink-0 cursor-pointer place-items-center border-0 bg-transparent text-fg-2 hover:enabled:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40";
  const box = "flex h-11 items-center overflow-hidden rounded-lg border border-white/10 bg-raised/60 focus-within:border-fg-2";
  const inputCx = "h-full min-w-0 flex-1 border-0 bg-transparent px-1 text-center font-mono text-lg font-bold tabular-nums text-fg outline-none disabled:opacity-60";

  // Giá trị lệnh mới (tổng KL x giá, đồng) và chênh lệch phong tỏa do server tính (phần chưa khớp, gồm phí)
  const newValue = valid ? Math.round(priceN * 1000) * qtyN : null;
  const delta = check && changed ? (buy ? check.lock_vnd - o.lock_vnd : check.lock_shares - o.lock_shares) : null;
  const unit = (n: number) => (buy ? fmtMoney(n) : `${fmtInt(n)} cp`);
  let deltaText = <span className="text-muted">{checking ? "Đang kiểm tra…" : changed ? "—" : `${unit(0)} (Chưa thay đổi)`}</span>;
  if (delta != null && delta > 0) deltaText = <span className="font-semibold text-ref">Cần thêm: +{unit(delta)}</span>;
  else if (delta != null && delta < 0) deltaText = <span className="font-semibold text-pos">Hoàn lại: +{unit(-delta)}</span>;
  else if (delta === 0) deltaText = <span className="text-muted">{unit(0)} (Chưa thay đổi)</span>;
  const failed = check && !check.ok ? check.checks.find((c) => c.status !== "ok") : null;
  const alertText = error ?? shown?.error ?? (failed ? `${failed.label}: ${failed.detail}` : "");

  return (
    <dialog
      ref={ref}
      aria-label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol}`}
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
      className="m-auto w-[460px] max-w-[calc(100vw-32px)] animate-dialog-in overflow-visible rounded-2xl border border-white/10 bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <form className="flex flex-col gap-4 p-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-white/10 bg-raised text-fg-2">
            <PencilLine size={20} aria-hidden />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <h2 className="m-0 text-base font-semibold">Sửa lệnh</h2>
              <HelpTip term="Sửa lệnh" icon>
                Sửa là hủy phần chưa khớp rồi đặt lại từ lúc sửa, mất thứ tự ưu tiên. Khối lượng mới là tổng muốn có;
                phần đã khớp trước lúc sửa vẫn giữ và được trừ vào khối lượng mới.
              </HelpTip>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-md bg-raised px-2 py-0.5 font-mono text-xs font-semibold">{o.symbol}</span>
              <span className={cx("rounded-md px-2 py-0.5 text-xs font-bold", buy ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}>
                {buy ? "MUA" : "BÁN"}
              </span>
            </div>
          </div>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-raised hover:text-fg disabled:opacity-50">
            <X size={18} aria-hidden />
          </button>
        </div>

        <dl className="m-0 divide-y divide-white/5 rounded-xl border border-white/10 bg-raised/40 px-4">
          <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
            <dt className="text-muted">Lệnh hiện tại</dt>
            <dd className="m-0 text-right font-mono tabular-nums">LO • {fmtBoardPrice(o.price)} × {fmtInt(o.quantity)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
            <dt className="text-muted">Đã khớp</dt>
            <dd className="m-0 text-right font-mono tabular-nums">{fmtInt(o.done)}<PriorNote o={o} /></dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
            <dt className="text-muted">Giờ đặt</dt>
            <dd className="m-0 text-right font-mono tabular-nums">{fmtTime(o.placed_at).slice(0, 5)}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5 text-xs font-medium text-muted">
            <label htmlFor={`${id}-p`}>Giá mới (nghìn đ)</label>
            <div className={box}>
              <button type="button" aria-label="Giảm một bước giá" disabled={busy || !quote} onClick={() => stepPriceBy(-1)} className={stepBtn}>
                <Minus size={14} aria-hidden />
              </button>
              <input id={`${id}-p`} inputMode="decimal" autoFocus disabled={busy} className={inputCx} value={price} onChange={edit(setPrice)}
                onBlur={() => { if (priceN != null) setPrice(priceInput(priceN)); }} />
              <button type="button" aria-label="Tăng một bước giá" disabled={busy || !quote} onClick={() => stepPriceBy(1)} className={stepBtn}>
                <Plus size={14} aria-hidden />
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 text-xs font-medium text-muted">
            <label htmlFor={`${id}-q`}>Khối lượng mới (cp)</label>
            <div className={box}>
              <button type="button" aria-label="Giảm một lô" disabled={busy || qtyN <= minQty} onClick={() => stepQtyBy(-1)} className={stepBtn}>
                <Minus size={14} aria-hidden />
              </button>
              <input id={`${id}-q`} inputMode="numeric" disabled={busy} className={inputCx} value={qty} onChange={edit(setQty)} />
              <button type="button" aria-label="Tăng một lô" disabled={busy} onClick={() => stepQtyBy(1)} className={stepBtn}>
                <Plus size={14} aria-hidden />
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/5 bg-raised/40 p-3.5" aria-live="polite">
          <div className="flex items-center justify-between gap-4 text-[13px]">
            <span className="text-muted">Giá trị lệnh mới</span>
            <span className="font-mono font-semibold tabular-nums">{newValue == null ? "—" : fmtMoney(newValue)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-4 text-[13px]">
            <span className="text-muted">{buy ? "Chênh lệch sức mua" : "Chênh lệch cổ phiếu phong tỏa"}</span>
            <span className={cx("text-right font-mono tabular-nums transition-opacity duration-150", stale && "opacity-50")}>{deltaText}</span>
          </div>
          {/* Luôn giữ chỗ hai dòng (câu lỗi dài nhất): có hay không có lỗi thì khung không đổi chiều cao */}
          <p role="alert" className="m-0 mt-2 min-h-8 text-xs text-neg">{alertText}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={onClose}
            className="h-11 cursor-pointer rounded-lg border border-white/10 bg-raised text-sm font-medium text-fg hover:enabled:bg-white/10 disabled:opacity-50">
            Đóng
          </button>
          <button type="submit" disabled={!canSave}
            className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-pos text-sm font-semibold text-on-pos shadow-lg transition-opacity duration-150 hover:enabled:bg-pos-hover disabled:cursor-not-allowed disabled:opacity-40">
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            Xác nhận sửa
          </button>
        </div>
      </form>
    </dialog>
  );
}
