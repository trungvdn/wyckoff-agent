"use client";

// Mua thêm ở Nắm giữ (#65): hộp thoại mua thêm một mã đang giữ và danh sách lệnh mua thêm của mã đang chọn. Giá vốn sau lệnh
// là bình quân gia quyền do API tính; ngày mua đầu giữ nguyên nên quy tắc theo phiên nắm giữ, đỉnh từ lúc mua... không đổi.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SELL_FIELD } from "@/components/forward/ForwardTestView";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { parseCost, parseQuantity } from "@/components/portfolio/HoldingDialog";
import { ApiError, buyMore, undoBuy } from "@/lib/api";
import { fmtDate, fmtInt, fmtPrice } from "@/lib/format";
import type { HoldingBuy, HoldingOk, HoldingRow } from "@/lib/types";

/** Hộp thoại mua thêm: ngày mua (mặc định phiên mới nhất), số lượng, giá mua (mặc định giá đóng cửa). */
export function BuyDialog({ row, onClose, onDone }: { row: HoldingOk; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [day, setDay] = useState(row.as_of);
  const [qtyText, setQtyText] = useState("");
  const [priceText, setPriceText] = useState(fmtPrice(row.price));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qty = parseQuantity(qtyText);
  const price = parseCost(priceText);
  const qtyRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    qtyRef.current?.focus();   // showModal đưa focus vào ô đầu tiên (ngày); số lượng là ô cần nhập
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!day) return setError("Chọn ngày mua.");
    if (qty === null) return setError("Số lượng mua là số nguyên lớn hơn 0.");
    if (price === null) return setError("Giá mua phải lớn hơn 0, tính bằng nghìn đồng.");
    setSaving(true);
    setError(null);
    try {
      await buyMore(row.symbol, day, qty, price);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setSaving(false);
    }
  }

  // Xem trước để người dùng đối chiếu; số lưu lại do API tính
  const after = qty !== null && price !== null ? { q: row.quantity + qty, c: (row.quantity * row.cost + qty * price) / (row.quantity + qty) } : null;
  return (
    <dialog
      ref={ref}
      aria-label={`Mua thêm ${row.symbol}`}
      onClose={onClose}
      className="m-auto w-[480px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
    >
      <form onSubmit={save} noValidate className="flex flex-col gap-3">
        <p className="m-0 text-[13px] font-semibold">
          Mua thêm {row.symbol} · đang giữ {fmtInt(row.quantity)} cp, giá vốn {fmtPrice(row.cost)}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] text-muted">
            Ngày mua
            <input type="date" value={day} min={row.bought_on} max={row.as_of} onChange={(e) => setDay(e.target.value)} className={cx(SELL_FIELD, "[color-scheme:dark]")} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-muted">
            Số lượng (cp)
            <input value={qtyText} onChange={(e) => setQtyText(e.target.value)} inputMode="numeric" autoComplete="off" ref={qtyRef} className={SELL_FIELD} />
          </label>
          <label className="col-span-2 flex flex-col gap-1.5 text-[13px] text-muted">
            Giá mua (nghìn đồng)
            <input value={priceText} onChange={(e) => setPriceText(e.target.value)} inputMode="decimal" autoComplete="off" className={SELL_FIELD} />
          </label>
        </div>
        <p className="m-0 text-xs text-faint">
          {after
            ? <>Sau lệnh: <span className="font-mono text-fg-2">{fmtInt(after.q)}</span> cp, giá vốn <span className="font-mono text-fg-2">{fmtPrice(after.c)}</span> (bình quân gia quyền). </>
            : null}
          Ngày mua đầu {fmtDate(row.bought_on)} giữ nguyên: quy tắc theo số phiên nắm giữ, đỉnh từ lúc mua vẫn tính từ ngày này. Quy tắc và cảnh báo của mã không đổi.
        </p>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={saving} onClick={() => ref.current?.close()}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu lệnh mua"}</Button>
        </div>
      </form>
    </dialog>
  );
}

/** Lệnh mua thêm của mã đang chọn; chỉ lệnh mới nhất có nút Bỏ (API từ chối nếu mã đã đổi sau lệnh đó). */
export function BuyLog({ row, onChanged }: { row: HoldingRow; onChanged: () => void }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!row.buys?.length) return null;

  async function undo(b: HoldingBuy) {
    if (!window.confirm(`Bỏ lệnh mua ${fmtInt(b.quantity)} cp ${b.symbol} ngày ${fmtDate(b.buy_date)}? Số lượng và giá vốn trở về ${fmtInt(b.quantity_before)} cp, ${fmtPrice(b.cost_before)}.`)) return;
    setBusy(b.id);
    setError(null);
    try {
      await undoBuy(b.id);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không bỏ được lệnh. Thử lại sau.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="buys-h" className="overflow-hidden rounded-xl border border-line bg-surface">
      <h2 id="buys-h" className="m-0 px-5 py-3 text-sm font-semibold">Lệnh mua thêm của <span className="font-mono">{row.symbol}</span></h2>
      <ul className="m-0 list-none p-0">
        {row.buys.map((b, i) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-5 py-2.5 text-[13px]">
            <span className="text-fg-2">
              {fmtDate(b.buy_date)} · mua <span className="font-mono text-fg">{fmtInt(b.quantity)}</span> cp giá{" "}
              <span className="font-mono text-fg">{fmtPrice(b.price)}</span>
            </span>
            <span className="flex items-center gap-3 text-muted">
              <span>
                {fmtInt(b.quantity_before)} → <span className="font-mono">{fmtInt(b.quantity_after)}</span> cp · giá vốn {fmtPrice(b.cost_before)} →{" "}
                <span className="font-mono">{fmtPrice(b.cost_after)}</span>
              </span>
              {i === 0 && (
                <Button variant="ghost" disabled={busy !== null} onClick={() => undo(b)} className="h-9 px-3 text-[13px]">
                  {busy === b.id ? "Đang bỏ…" : "Bỏ lệnh"}
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="m-0 border-t border-line px-5 py-2.5 text-neg">{error}</p>}
    </section>
  );
}
