"use client";

// Ngăn chi tiết một lệnh giả lập (tab Sổ lệnh): thông tin lệnh, phần đã khớp kèm phí, thuế (từ số API trả), các mốc
// thời gian có trong lệnh, nút Sửa / Hủy với lệnh đang chờ. Không có lịch sử từng lần đổi trạng thái vì API chưa trả.
import { Button } from "@/components/ui/Button";
import { fmtBoardPrice, fmtDate, fmtDateTime, fmtInt } from "@/lib/format";
import type { PaperOrder } from "@/lib/types";
import { SIDE } from "./labels";
import { FillDetail } from "./PaperOverviewView";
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
      subtitle={<span className="inline-flex items-center gap-2"><SideBadge side={o.side} /><StatusBadge o={o} withNote /></span>}
      footer={pending ? (
        <>
          {o.edit_session_closed ? (
            <span className="self-center px-1 text-xs text-muted" title="Phiên áp dụng đã đóng, không thể sửa lệnh.">Đã khóa sửa</span>
          ) : o.kind === "LO" && (
            <Button variant="ghost" className="h-9 px-4" disabled={busy} onClick={() => onModify(o)}>Sửa lệnh</Button>
          )}
          <Button variant="ghost" className="h-9 px-4 text-neg" disabled={busy} onClick={() => onCancel(o)}>Hủy lệnh</Button>
        </>
      ) : undefined}>
      <DetailList title="Thông tin lệnh" rows={[
        { label: "Mã · sàn", value: `${o.symbol} · ${o.exchange}` },
        { label: "Loại lệnh", value: o.kind },
        { label: "Giá đặt", value: o.price == null ? o.kind : fmtBoardPrice(o.price) },
        { label: "Khối lượng đặt", value: fmtInt(o.quantity) },
        { label: "Đã khớp", value: fmtInt(o.filled), tone: o.filled > 0 ? "text-pos" : "text-fg" },
        { label: "Còn lại", value: fmtInt(o.remaining) },
        { label: "Tham chiếu · Trần · Sàn", value: (
          <span><span className="text-ref">{fmtBoardPrice(o.ref_price)}</span> · <span className="text-ceiling">{fmtBoardPrice(o.ceiling_price)}</span> · <span className="text-floor">{fmtBoardPrice(o.floor_price)}</span></span>
        ) },
        { label: "Phiên áp dụng", value: fmtDate(o.session_date) },
        ...(o.tag_label ? [{ label: "Lý do vào lệnh", value: <span className="font-sans">{o.tag_label}</span> }] : []),
        ...(o.use_margin ? [{ label: "Margin", value: <span className="font-sans">Có dùng</span> }] : []),
      ]} />
      {o.filled > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Phần đã khớp</h3>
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
