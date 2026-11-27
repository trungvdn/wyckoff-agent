"use client";

// Hộp Sửa lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#sửa-lệnh): giá, khối lượng mới của lệnh LO đang chờ.
// Như sàn thật, sửa là hủy phần chưa khớp rồi đặt lại từ lúc sửa; khối lượng mới là tổng, phần đã khớp trước lúc sửa
// được trừ khi khớp sau phiên. Server kiểm tra như lúc đặt lệnh; hộp này chỉ hiển thị.
import { useId, useState } from "react";
import { Modal, errMessage, inputCls, parsePrice } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { checkPaperModify, modifyPaperOrder } from "@/lib/api";
import { boardPriceInput, fmtBoardPrice, fmtInt, fmtMoney, fmtTime } from "@/lib/format";
import type { PaperModifyCheck, PaperOrder } from "@/lib/types";
import { SIDE } from "./labels";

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
  const [check, setCheck] = useState<PaperModifyCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function input() {
    const p = parsePrice(price);
    const q = Number(qty.replace(/\./g, ""));
    return p && Number.isInteger(q) && q > 0 ? { price: p, quantity: q } : null;
  }

  async function run(save: boolean) {
    const body = input();
    setError(null);
    if (!body) {
      setError("Nhập giá và khối lượng.");
      return;
    }
    setBusy(true);
    try {
      if (save) onDone(await modifyPaperOrder(o.id, body, account));
      else setCheck(await checkPaperModify(o.id, body, account));
    } catch (err) {
      setError(errMessage(err, save ? "Không sửa được lệnh." : "Không kiểm tra được lệnh.").message);
    } finally {
      setBusy(false);
    }
  }

  const edit = (f: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    f(e.target.value);
    setCheck(null);
    setError(null);
  };

  return (
    <Modal label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol}`} onClose={onClose}>
      <p className="m-0 text-xs text-muted">
        Lệnh cũ: LO {fmtBoardPrice(o.price)} × {fmtInt(o.quantity)} · đặt {fmtTime(o.placed_at).slice(0, 5)}
      </p>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(false); }}>
        <div className="grid grid-cols-2 gap-3">
          <label htmlFor={`${id}-p`} className="flex flex-col gap-1 text-xs text-muted">
            Giá mới (nghìn đồng)
            <input id={`${id}-p`} inputMode="decimal" className={inputCls} value={price} onChange={edit(setPrice)} />
          </label>
          <label htmlFor={`${id}-q`} className="flex flex-col gap-1 text-xs text-muted">
            KL mới (lô 100)
            <input id={`${id}-q`} inputMode="numeric" className={inputCls} value={qty} onChange={edit(setQty)} />
          </label>
        </div>
        <p className="m-0 text-xs text-muted">
          Như sàn thật, sửa là hủy phần chưa khớp rồi đặt lại từ lúc sửa: mất thứ tự ưu tiên. KL mới là tổng muốn có;
          phần đã khớp trước lúc sửa vẫn giữ và được trừ vào KL mới khi khớp sau phiên.
        </p>
        {check && (
          <ul aria-label="Kết quả kiểm tra sửa lệnh" className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
            {check.checks.map((c) => (
              <li key={c.name} className="flex gap-2">
                <span className={cx("w-20 flex-none font-semibold", c.status === "ok" ? "text-pos" : "text-neg")}>{c.status === "ok" ? "Đạt" : "Không đạt"}</span>
                <span className="text-fg-2">{c.label}: {c.detail}</span>
              </li>
            ))}
            {check.ok && (
              <li className="text-muted">
                {o.side === "buy" ? `Phong tỏa ${fmtMoney(check.lock_vnd)} (gồm phí) thay cho lệnh cũ.` : `Phong tỏa ${fmtInt(check.lock_shares)} cổ phiếu thay cho lệnh cũ.`}
              </li>
            )}
          </ul>
        )}
        {error && <p role="alert" className="m-0 text-xs text-neg">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Đóng</Button>
          <Button type="submit" variant="ghost" disabled={busy}>Kiểm tra</Button>
          <Button type="button" disabled={busy || !check?.ok} onClick={() => void run(true)}>Lưu sửa lệnh</Button>
        </div>
      </form>
    </Modal>
  );
}
