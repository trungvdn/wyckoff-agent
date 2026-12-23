"use client";

// Nhận định thị trường, dưới biểu đồ kỹ thuật: một cột kết luận và các cột điểm cần theo dõi, chữ do server sinh theo quy tắc cố
// định. Trong phiên (và sau đóng cửa khi số toàn thị trường chưa cập nhật) là nhận định của phiên hiện tại
// (wyckoff/market_session.py::live_brief), tổng kết của phiên trước nằm trong mục mở rộng; khi tổng kết là của chính phiên hiện
// tại (wyckoff/market_breadth.py::market_brief) thì tổng kết là nội dung chính. Không dự báo, không khuyến nghị mua bán.
import { ArrowRight, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChange, fmtDateShort } from "@/lib/format";
import type { BriefItem, MarketBreadth, MarketSession } from "@/lib/types";
import { DataTag, Method, PanelEmpty, PanelError, tone, type DataScope } from "./parts";
import { SymbolButton } from "./QuickView";
import type { Load } from "./useMarketData";

const METHOD = "Nhận định tự động theo quy tắc cố định. Trong phiên: chỉ số tăng, giảm khi lệch tham chiếu quá 0,2%; độ rộng nghiêng về một bên khi số mã bên đó gấp 1,2 lần bên kia; thanh khoản là khối lượng khớp của VN-Index cộng dồn tới cùng mốc giờ, so với trung bình 20 phiên trước tại mốc đó, cao hoặc thấp hơn khi lệch quá 10%. Tổng kết cuối ngày dùng giá đóng cửa của từng cổ phiếu; đóng góp điểm ước tính theo vốn hóa, chưa điều chỉnh tỷ lệ tự do chuyển nhượng. Không suy diễn nguyên nhân, không khuyến nghị mua bán.";

function Movers({ item }: { item: BriefItem }) {
  if (!item.lead?.length) return <>{item.text}.</>;
  const group = (label: string | undefined, xs: { s: string; ctb: number }[]) => (
    <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className="text-muted">{label}</span>
      {xs.map((x) => (
        <span key={x.s} className="inline-flex items-baseline gap-1">
          <SymbolButton symbol={x.s} /><span className={cx("font-medium", tone(x.ctb))}>{fmtChange(x.ctb)}</span>
        </span>
      ))}
    </span>
  );
  return (
    <span className="flex flex-col gap-1">
      {group(item.lead_label, item.lead)}
      {item.drag && item.drag.length > 0 && group(item.drag_label, item.drag)}
      <span className="text-xs text-muted">điểm, ước tính theo vốn hóa</span>
    </span>
  );
}

/** Các cột: ý chính trước, mỗi ý một cột có vạch ngăn; màn hẹp thì xếp dọc. */
function Notes({ title, summary, tag, items }: { title: string; summary: string; tag?: ReactNode; items: { key: string; label: string | null; body: ReactNode }[] }) {
  return (
    <div className="grid grid-cols-1 gap-x-9 gap-y-5 sm:max-wide:grid-cols-2 wide:auto-cols-fr wide:grid-flow-col">
      <div className="flex min-w-0 flex-col items-start gap-2 sm:max-wide:col-span-2">
        <h3 className="m-0 text-[19px] leading-snug font-semibold tracking-tight text-balance text-fg">{title}</h3>
        <p className="m-0 max-w-[70ch] text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">{summary}</p>
        {tag}
      </div>
      {items.map((x) => (
        <div key={x.key} className="flex min-w-0 flex-col gap-1 border-line max-sm:border-t max-sm:pt-4 sm:border-l sm:pl-5">
          {x.label && <h4 className="m-0 text-sm font-semibold text-fg">{x.label}</h4>}
          <div className="text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">{x.body}</div>
        </div>
      ))}
    </div>
  );
}

const closedItems = (b: NonNullable<MarketBreadth["brief"]>) =>
  b.items.map((x) => ({ key: x.id, label: x.label, body: x.id === "movers" ? <Movers item={x} /> : <>{x.text}.</> }));

export function SessionNotes({ session, breadth, closedScope, onRetry, onOpenMap }: {
  session: Load<MarketSession>; breadth: Load<MarketBreadth>; closedScope: DataScope | null; onRetry: () => void;
  /** Cuộn tới bản đồ nhiệt ở phần Cổ phiếu */
  onOpenMap: () => void;
}) {
  const [open, setOpen] = useState(false);
  const live = session.data?.brief ?? null;
  const closed = breadth.data?.brief ?? null;
  const showLive = live != null && (!closed || closed.day < live.day);
  let body: ReactNode;
  if (live && showLive) {
    // Điều kiện quan sát dạng "Chủ đề: câu hỏi có số"
    const items = live.watch.slice(0, 3).map((w) => {
      const i = w.indexOf(": ");
      const text = i > 0 && i < 16 ? w.slice(i + 2) : w;
      return { key: w, label: i > 0 && i < 16 ? w.slice(0, i) : null, body: text.charAt(0).toUpperCase() + text.slice(1) };
    });
    body = <Notes title={live.title} summary={live.summary} items={items} />;
  } else if (closed) {
    body = <Notes title={closed.title} summary={closed.summary} items={closedItems(closed)} tag={closedScope?.kind === "prev" ? <DataTag scope={closedScope} /> : undefined} />;
  } else if (breadth.loading || session.loading) {
    body = <div aria-hidden="true" className="grid grid-cols-1 gap-9 sm:grid-cols-2 wide:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>;
  } else if (breadth.error) body = <PanelError message={breadth.error} onRetry={onRetry} />;
  else body = <PanelEmpty compact>Chưa đủ số liệu cổ phiếu của phiên gần nhất để viết nhận định.</PanelEmpty>;
  const link = "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg text-[13px] font-medium text-fg-2 transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos max-sm:h-11";
  return (
    <section aria-label="Nhận định thị trường" className="flex min-w-0 flex-col gap-3 pt-6">
      {body}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        {showLive && closed && (
          <button type="button" aria-expanded={open} aria-controls="closed-summary" onClick={() => setOpen(!open)} className={link}>
            Tổng kết phiên {fmtDateShort(closed.day)}
            <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
          </button>
        )}
        <button type="button" onClick={onOpenMap} className={link}>Xem bản đồ nhiệt và đóng góp<ArrowRight aria-hidden="true" className="size-3.5" /></button>
        <span className="flex items-center gap-1.5 text-xs text-muted sm:ml-auto">Nhận định tự động từ dữ liệu, không phải khuyến nghị mua bán.<span className="max-sm:[&_button]:relative max-sm:[&_button]:before:absolute max-sm:[&_button]:before:-inset-[13px] max-sm:[&_button]:before:content-['']"><Method>{METHOD}</Method></span></span>
      </div>
      {open && showLive && closed && <div id="closed-summary" className="border-t border-line pt-5"><Notes title={closed.title} summary={closed.summary} items={closedItems(closed)} /></div>}
    </section>
  );
}
