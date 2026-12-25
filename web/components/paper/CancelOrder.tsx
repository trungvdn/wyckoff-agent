"use client";

// Hộp xác nhận Hủy lệnh của Đầu tư giả lập: mã, chiều, loại lệnh và giá, khối lượng đặt, đã khớp, phần bị hủy và số
// tiền (hoặc cổ phiếu) được mở phong tỏa lại, lấy từ API (`lock_vnd`, `lock_shares`), giao diện không tự tính.
// Giữ lệnh, X, Esc hoặc bấm ra ngoài thì đóng, không đổi gì; Enter hoặc Xác nhận hủy mới gửi yêu cầu.
import { Loader2, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtInt, fmtMoney } from "@/lib/format";
import type { PaperOrder } from "@/lib/types";
import { isConverted, orderLimit, orderPriceText, SIDE } from "./labels";
import { PriorNote } from "./Matched";

function Row({ label, children, tone = "text-fg" }: { label: string; children: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
      <dt className="text-muted">{label}</dt>
      <dd className={`m-0 text-right font-mono whitespace-nowrap tabular-nums ${tone}`}>{children}</dd>
    </div>
  );
}

export function CancelOrderDialog({ order: o, busy, error, onConfirm, onClose }: {
  order: PaperOrder;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const buy = o.side === "buy";
  const priceText = orderLimit(o) == null ? o.kind : `${o.kind} • ${orderPriceText(o)}`;
  const refund = buy ? `+${fmtMoney(o.lock_vnd)}` : `+${fmtInt(o.lock_shares)} cp`;

  return (
    <dialog
      ref={ref}
      aria-label={`Xác nhận hủy lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol}`}
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] animate-dialog-in overflow-visible rounded-2xl border border-white/10 bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-neg-dim bg-neg-soft text-neg">
            <TriangleAlert size={20} aria-hidden />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <h2 className="m-0 text-base font-semibold">Xác nhận hủy lệnh</h2>
              <HelpTip term="Hủy lệnh" icon>
                Hủy có hiệu lực ngay trong phiên, {buy ? "tiền" : "cổ phiếu"} phong tỏa của phần chưa khớp được mở lại tức thì.
                {o.done > 0 && ` Phần đã khớp ${fmtInt(o.done)} cp không bị hủy.`}
              </HelpTip>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-md bg-raised px-2 py-0.5 font-mono text-xs font-semibold">{o.symbol}</span>
              <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${buy ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg"}`}>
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
          <Row label={isConverted(o) ? "Loại lệnh & Giá LO phần còn lại" : "Loại lệnh & Giá đặt"}>{priceText}</Row>
          <Row label="Khối lượng đặt">{fmtInt(o.quantity)}</Row>
          <Row label="Đã khớp">{fmtInt(o.done)}<PriorNote o={o} /></Row>
          <Row label="Khối lượng hủy" tone="font-bold text-fg">{fmtInt(o.remaining)}</Row>
          <Row label={buy ? "Tiền phong tỏa hoàn lại (T+0)" : "Cổ phiếu phong tỏa mở lại (T+0)"} tone="font-semibold text-pos">
            {refund}
          </Row>
        </dl>

        <p role="alert" className={`m-0 min-h-4 text-xs text-neg ${error ? "" : "hidden"}`}>{error}</p>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={onClose}
            className="h-11 cursor-pointer rounded-lg border border-white/10 bg-raised text-sm font-medium text-fg hover:enabled:bg-white/10 disabled:opacity-50">
            Giữ lệnh
          </button>
          <button type="button" autoFocus disabled={busy} onClick={onConfirm}
            className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-neg text-sm font-semibold text-on-neg shadow-lg hover:enabled:opacity-90 disabled:cursor-wait disabled:opacity-70">
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {busy ? "Đang hủy…" : "Xác nhận hủy"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Hộp xác nhận Hủy tất cả lệnh chờ khớp: liệt kê từng lệnh và tổng tiền, cổ phiếu được mở phong tỏa lại (số do API trả). */
export function CancelAllDialog({ orders, busy, error, onConfirm, onClose }: {
  orders: PaperOrder[];
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const vnd = orders.reduce((s, o) => s + o.lock_vnd, 0);
  const shares = orders.reduce((s, o) => s + o.lock_shares, 0);

  return (
    <dialog
      ref={ref}
      aria-label="Xác nhận hủy tất cả lệnh chờ khớp"
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] animate-dialog-in overflow-visible rounded-2xl border border-white/10 bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-neg-dim bg-neg-soft text-neg">
            <TriangleAlert size={20} aria-hidden />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="m-0 text-base font-semibold">Hủy tất cả lệnh chờ</h2>
            <p className="m-0 text-xs text-muted">{fmtInt(orders.length)} lệnh đang chờ khớp sẽ bị hủy</p>
          </div>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-raised hover:text-fg disabled:opacity-50">
            <X size={18} aria-hidden />
          </button>
        </div>

        <ul className="m-0 max-h-48 list-none divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 bg-raised/40 p-0 px-4">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
              <span className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${o.side === "buy" ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg"}`}>
                  {o.side === "buy" ? "MUA" : "BÁN"}
                </span>
                <span className="font-semibold">{o.symbol}</span>
              </span>
              <span className="font-mono tabular-nums text-fg-2">
                {orderPriceText(o)} × {fmtInt(o.remaining)}
              </span>
            </li>
          ))}
        </ul>

        <dl className="m-0 divide-y divide-white/5 rounded-xl border border-white/10 bg-raised/40 px-4">
          {vnd > 0 && (
            <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
              <dt className="text-muted">Tiền phong tỏa hoàn lại (T+0)</dt>
              <dd className="m-0 font-mono font-semibold tabular-nums text-pos">+{fmtMoney(vnd)}</dd>
            </div>
          )}
          {shares > 0 && (
            <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
              <dt className="text-muted">Cổ phiếu phong tỏa mở lại (T+0)</dt>
              <dd className="m-0 font-mono font-semibold tabular-nums text-pos">+{fmtInt(shares)} cp</dd>
            </div>
          )}
        </dl>

        <p role="alert" className={`m-0 min-h-4 text-xs text-neg ${error ? "" : "hidden"}`}>{error}</p>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={onClose}
            className="h-11 cursor-pointer rounded-lg border border-white/10 bg-raised text-sm font-medium text-fg hover:enabled:bg-white/10 disabled:opacity-50">
            Giữ lệnh
          </button>
          <button type="button" autoFocus disabled={busy} onClick={onConfirm}
            className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-neg text-sm font-semibold text-on-neg shadow-lg hover:enabled:opacity-90 disabled:cursor-wait disabled:opacity-70">
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {busy ? "Đang hủy…" : `Hủy ${fmtInt(orders.length)} lệnh`}
          </button>
        </div>
      </div>
    </dialog>
  );
}
