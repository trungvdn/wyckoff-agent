"use client";

// Ngăn chi tiết một lệnh giả lập (tab Sổ lệnh): thông tin lệnh, phần đã khớp kèm phí, thuế (từ số API trả), các mốc
// thời gian có trong lệnh, nút Sửa / Hủy với lệnh đang chờ. Không có lịch sử từng lần đổi trạng thái vì API chưa trả.
import { Button } from "@/components/ui/Button";
import { fmtBoardPrice, fmtDate, fmtDateTime, fmtInt } from "@/lib/format";
import type { PaperOrder } from "@/lib/types";
import { isConverted, orderPriceText, SIDE } from "./labels";
import { MatchedBar, PriorNote } from "./Matched";
import { FillDetail } from "./OrderRows";
import { SideBadge, StatusBadge } from "./ui/Badges";
import { DetailList, Drawer } from "./ui/Drawer";

export function OrderDetailDrawer({ order: o, onClose, onCancel, onModify, busy }: {
  order: PaperOrder | null; onClose: () => void; onCancel: (o: PaperOrder) => void; onModify: (o: PaperOrder) => void; busy: boolean;
}) {
  if (!o) return null;
  const pending = o.status === "pending" && !o.canceled_at;
  const steps: { at: string | null; label: string }[] = [
    { at: o.placed_at, label: "Đặt lệnh" },
    { at: o.canceled_at, label: o.replaced_by ? `Sửa thành lệnh #${o.replaced_by}` : "Yêu cầu hủy" },
    { at: o.closed_at, label: "Chốt lệnh sau phiên" },
  ];
  return (
    <Drawer open onClose={onClose}
      title={`Lệnh #${o.id} · ${SIDE[o.side]} ${o.symbol}`}
      subtitle={<span className="inline-flex items-center gap-2"><SideBadge side={o.side} />{o.kind} · {o.exchange}<StatusBadge o={o} withNote /></span>}
      footer={pending ? (
        <>
          {o.kind === "LO" && (
            <Button variant="ghost" className="h-9 px-4" disabled={busy} onClick={() => onModify(o)}>Sửa lệnh</Button>
          )}
          <Button variant="ghost" className="h-9 px-4 text-neg" disabled={busy} onClick={() => onCancel(o)}>Hủy lệnh</Button>
        </>
      ) : undefined}>
      <section aria-label="Tiến độ khớp" className="rounded-xl border border-line bg-sunken p-4">
        <dl className="m-0 flex flex-wrap justify-between gap-3 text-xs text-muted">
          <div>
            <dt>Khối lượng đặt</dt>
            <dd className="m-0 mt-1 font-mono text-lg font-semibold text-fg">{fmtInt(o.quantity)}</dd>
          </div>
          <div className="text-right">
            <dt>Đã khớp</dt>
            <dd className="m-0 mt-1 font-mono text-lg font-semibold text-pos">{fmtInt(o.done)}<PriorNote o={o} /></dd>
          </div>
          <div className="text-right">
            <dt>Còn lại</dt>
            <dd className="m-0 mt-1 font-mono text-lg font-semibold text-fg">{fmtInt(o.remaining)}</dd>
          </div>
        </dl>
        <MatchedBar o={o} className="mt-3 w-full bg-line-strong" />
      </section>
      <DetailList title="Thông tin lệnh" rows={[
        { label: isConverted(o) ? "Phần chưa khớp chờ như LO" : "Giá đặt", value: orderPriceText(o) },
        { label: "Tham chiếu · Trần · Sàn", value: (
          <span><span className="text-ref">{fmtBoardPrice(o.ref_price)}</span> · <span className="text-ceiling">{fmtBoardPrice(o.ceiling_price)}</span> · <span className="text-floor">{fmtBoardPrice(o.floor_price)}</span></span>
        ) },
        { label: "Phiên áp dụng", value: fmtDate(o.session_date) },
        ...(o.tag_label ? [{ label: "Lý do vào lệnh", value: <span className="font-sans">{o.tag_label}</span> }] : []),
        ...(o.use_margin ? [{ label: "Margin", value: <span className="font-sans">Có dùng</span> }] : []),
      ]} />
      {o.filled > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">{o.prior_filled > 0 ? "Khớp ở lệnh này" : "Phần đã khớp"}</h3>
          <div className="rounded-lg border border-line bg-sunken/50 p-3"><FillDetail o={o} /></div>
        </section>
      )}
      <section className="flex flex-col gap-1.5">
        <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Mốc thời gian</h3>
        <ol className="m-0 flex list-none flex-col gap-0 p-0">
          {steps.filter((s) => s.at).map((s, i, all) => (
            <li key={s.label} className="relative flex gap-3 pb-3 last:pb-0">
              <span aria-hidden="true" className="relative flex w-3 justify-center">
                <span className="mt-1.5 size-2.5 rounded-full border-2 border-pos bg-surface" />
                {i < all.length - 1 && <span className="absolute top-4 bottom-0 w-px bg-line" />}
              </span>
              <span className="flex flex-col">
                <span className="text-fg">{s.label}</span>
                <span className="font-mono text-xs text-muted tabular-nums">{fmtDateTime(s.at)}</span>
              </span>
            </li>
          ))}
        </ol>
        {o.replaces != null && <p className="m-0 text-xs text-muted">Lệnh này sửa từ lệnh #{o.replaces}.</p>}
      </section>
    </Drawer>
  );
}
