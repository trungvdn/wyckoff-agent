"use client";

// Dòng giá trực tiếp (#89, docs/broker-dnse.md#nến-realtime-70): giá khớp gần nhất xanh khi trên tham chiếu, đỏ khi dưới,
// vàng khi bằng; nền ô giá nháy khi giá đổi; kèm KL lệnh khớp cuối, tổng KL, GT trong ngày. Bản đầy đủ ở trang Cổ phiếu,
// bản gọn một dòng ở biểu đồ Đầu tư giả lập. Dữ liệu lấy từ `quote` của GET /api/realtime/{mã}.
import { cx } from "@/components/ui/Card";
import { fmtBillion, fmtBoardPrice, fmtInt, fmtPct2, fmtPrice, fmtTime, fmtVolume } from "@/lib/format";
import type { RealtimeBar, RealtimeQuote } from "@/lib/types";
import { useFlash } from "@/lib/useFlash";

function tone(q: RealtimeQuote): string {
  if (q.change == null) return "text-fg";
  if (Math.abs(q.change) < 1e-9) return "text-event";
  return q.change > 0 ? "text-pos" : "text-neg";
}

function changeText(q: RealtimeQuote, fmt: (x: number | null | undefined) => string = fmtPrice): string {
  if (q.change == null) return "";
  const arrow = Math.abs(q.change) < 1e-9 ? "" : q.change > 0 ? "▲ " : "▼ ";
  const sign = q.change > 0 ? "+" : "";
  return `${arrow}${sign}${fmt(q.change)} (${fmtPct2(q.change_pct)})`;
}

/** `stale`: lần hỏi gần nhất lỗi hoặc quá lâu không có số mới (`useRealtime`): không ghi "Trực tiếp", nói rõ mất kết nối
 *  và giờ của số đang hiện (số cuối giữ lại để tham khảo). */
function Badge({ rt, q, className, stale = false }: { rt: RealtimeBar; q: RealtimeQuote; className?: string; stale?: boolean }) {
  const live = rt.status === "live" && !stale;
  const text = stale ? `Mất kết nối · số liệu ${fmtTime(q.updated)}` : live ? `Trực tiếp · ${fmtTime(q.updated)}` : rt.note;
  return (
    <span
      role={stale ? "status" : undefined}
      title={stale ? `Không nhận được giá mới, đang thử lại. Số đang hiện là giá khớp lúc ${fmtTime(q.updated)}, chỉ để tham khảo.`
        : live ? "Giá khớp trên sàn trong phiên, chưa vào dữ liệu phân tích" : rt.note ?? undefined}
      className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs tabular-nums",
        stale ? "border-neg/50 text-neg" : live ? "border-live text-live" : "border-line-strong text-muted", className)}
    >
      {live && <span aria-hidden="true" className="size-1.5 flex-none rounded-full bg-live" />}
      {stale && <span aria-hidden="true" className="size-1.5 flex-none rounded-full border border-neg" />}
      <span className="truncate">{text}</span>
    </span>
  );
}

/** Badge Trực tiếp đứng riêng (header biểu đồ Đầu tư giả lập: góc phải, không nằm chung dòng giá `compact`). */
export function LiveBadge({ rt, className, stale = false }: { rt: RealtimeBar | null; className?: string; stale?: boolean }) {
  const q = rt?.quote ?? null;
  if (!rt || !q) return null;
  return <Badge rt={rt} q={q} className={className} stale={stale} />;
}

/** `board`: giá kiểu bảng điện `25.45` (Đầu tư giả lập, .claude/rules/money.md); mặc định `25,45` như trang cổ phiếu. */
export function LiveQuote({ rt, symbol, compact = false, board = false }: { rt: RealtimeBar | null; symbol?: string; compact?: boolean; board?: boolean }) {
  const q = rt?.quote ?? null;
  const flash = useFlash(q?.price ?? null);
  if (!rt || !q) return null;
  const t = board && tone(q) === "text-event" ? "text-ref" : tone(q);   // bảng điện: đứng giá màu vàng riêng
  const fmtP = board ? fmtBoardPrice : fmtPrice;
  const label = `Giá khớp ${fmtP(q.price)}${q.change != null ? `, ${changeText(q, fmtP).replace(/[▲▼] /, "")} so với tham chiếu` : ""}`;

  // Bản gọn một dòng không xuống dòng (hẹp thì phần cuối bị khung cha cắt); badge Trực tiếp đặt riêng bằng `LiveBadge`
  if (compact) {
    return (
      <div className="flex items-baseline gap-x-3 text-[13px] whitespace-nowrap" aria-label={label} role="group">
        <span key={flash.key} className={cx("rounded px-1 font-mono text-lg font-semibold tabular-nums", t, flash.cls)}>{fmtP(q.price)}</span>
        <span className={cx("font-mono tabular-nums", t)}>{changeText(q, fmtP)}</span>
        <span className="text-muted">KL <span className="font-mono text-fg tabular-nums">{fmtVolume(q.volume)}</span></span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5" aria-label={label} role="group">
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        {symbol && <span className="text-[15px] font-semibold text-fg">{symbol}</span>}
        <span key={flash.key} className={cx("rounded-md px-1.5 font-mono text-2xl font-semibold tabular-nums", t, flash.cls)}>{fmtP(q.price)}</span>
        <span className={cx("font-mono text-sm tabular-nums", t)}>{changeText(q, fmtP)}</span>
        <Badge rt={rt} q={q} />
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        {q.qty != null && (
          <span title={q.side === "buy" ? "Mua chủ động" : q.side === "sell" ? "Bán chủ động" : undefined}>
            KL khớp <span className={cx("font-mono tabular-nums", q.side === "buy" ? "text-pos" : q.side === "sell" ? "text-neg" : "text-fg")}>{fmtInt(q.qty)}</span>
          </span>
        )}
        <span>Tổng KL <span className="font-mono text-fg tabular-nums">{fmtVolume(q.volume)}</span></span>
        {q.value != null && <span>Tổng GT <span className="font-mono text-fg tabular-nums">{fmtBillion(q.value)}</span></span>}
        {q.ref != null && <span>TC <span className="font-mono text-event tabular-nums">{fmtP(q.ref)}</span></span>}
      </div>
    </div>
  );
}
