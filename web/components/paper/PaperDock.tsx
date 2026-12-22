"use client";

// Khay dưới của bàn giao dịch (docs/paper-trading.md#bố-cục): Nắm giữ, Chờ khớp, Đã khớp hôm nay, Quy tắc bán, Thông tin mã đang
// chọn; thu gọn còn hàng tab, để vừa, hoặc mở cao. Sổ lệnh đầy đủ là tab riêng của Đầu tư giả lập.
import { ChevronDown, ChevronUp, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import { memo } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { PAPER_ORDERS_HREF, paperHref } from "@/lib/market";
import type { PaperOrder, PaperPosition } from "@/lib/types";
import { OrderRows } from "./OrderRows";
import { InfoPane } from "./PaperDepth";
import { onPaperTabClick } from "./PaperTabShell";
import { PositionsTable, type PositionActions } from "./PositionsTable";

/** Ít mở hơn: gói JS riêng, tải khi bấm (hoặc lúc trang rảnh). */
const PaperRulesTab = dynamic(() => import("./PaperRulesTab").then((m) => m.PaperRulesTab), {
  loading: () => <div role="status" className="flex flex-col gap-3 p-4"><span className="sr-only">Đang tải quy tắc bán…</span><Skeleton className="h-6 w-64" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>,
});

export type DockTab = "positions" | "pending" | "filled" | "rules" | "info";
export type DockSize = "min" | "mid" | "max";

export const PaperDock = memo(function PaperDock({ symbol, account, positions, orders, tab, onTab, size, onSize, dim, live, busy, rulesVersion,
  onSymbol, onSelect, onSell, onSellSide, onRule, onCancel, onCancelAll, onReload, onRulesChanged }: {
  symbol: string;
  account: string | null;
  positions: PaperPosition[];
  orders: PaperOrder[];
  tab: DockTab;
  onTab: (t: DockTab) => void;
  size: DockSize;
  onSize: (s: DockSize) => void;
  /** Đang đổi tài khoản: giữ số cũ, làm mờ */
  dim: boolean;
  /** Có luồng giá trực tiếp */
  live: boolean;
  busy: number | null;
  rulesVersion: number;
  onSymbol: (s: string) => void;
  /** Chuyển phiếu sang Bán ở mã này */
  onSellSide: (s: string) => void;
  onCancel: (o: PaperOrder) => Promise<string | null>;
  onCancelAll: (list: PaperOrder[]) => Promise<string | null>;
  onReload: () => void;
  onRulesChanged: () => void;
} & PositionActions) {
  const pending = orders.filter((o) => o.status === "pending" && !o.canceled_at);
  const filled = orders.filter((o) => o.filled > 0);
  const tabs: [DockTab, string, number | null][] = [
    ["positions", "Nắm giữ", positions.length], ["pending", "Chờ khớp", pending.length], ["filled", "Đã khớp hôm nay", filled.length],
    ["rules", "Quy tắc bán", null], ["info", `Thông tin ${symbol}`, null],
  ];
  const pick = (t: DockTab) => { onTab(t); if (size === "min") onSize("mid"); };
  const sizeBtn = "grid size-7 cursor-pointer place-items-center rounded text-muted transition-colors hover:bg-raised hover:text-fg disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <section aria-label="Danh mục và lệnh trong ngày" className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 flex-none items-stretch border-b border-line pr-2 pl-1.5">
        <div role="tablist" aria-label="Danh mục và lệnh" className="no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
          {tabs.map(([k, label, n]) => (
            <button key={k} type="button" role="tab" id={`paper-tab-${k}`} aria-selected={tab === k} aria-controls="paper-panel" onClick={() => pick(k)}
              className={cx("flex-none cursor-pointer border-b-2 px-2.5 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
                tab === k ? "border-pos font-semibold text-fg" : "border-transparent font-medium text-muted hover:text-fg")}>
              {label}{n != null && <span className="ml-1.5 font-mono text-xs text-muted tabular-nums">{fmtInt(n)}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-none items-center gap-0.5 max-wide:hidden">
          <a href={paperHref(PAPER_ORDERS_HREF, account)} onClick={(e) => onPaperTabClick(e, PAPER_ORDERS_HREF)}
            className="mr-1 inline-flex h-7 items-center gap-0.5 rounded px-2 text-[13px] font-medium whitespace-nowrap text-muted transition-colors hover:text-fg">
            Toàn bộ sổ lệnh <ChevronRight aria-hidden="true" className="size-3.5" />
          </a>
          <button type="button" aria-label="Mở cao khay dưới" title="Mở cao" disabled={size === "max"} onClick={() => onSize(size === "min" ? "mid" : "max")} className={sizeBtn}><ChevronUp aria-hidden="true" className="size-4" /></button>
          <button type="button" aria-label="Thu gọn khay dưới" title="Thu gọn" disabled={size === "min"} onClick={() => onSize(size === "max" ? "mid" : "min")} className={sizeBtn}><ChevronDown aria-hidden="true" className="size-4" /></button>
        </div>
      </div>
      <div id="paper-panel" role="tabpanel" aria-labelledby={`paper-tab-${tab}`} aria-busy={dim}
        className={cx("min-h-0 flex-1 transition-opacity duration-150 max-wide:min-h-[260px]", dim && "opacity-60", size === "min" && "wide:hidden", tab !== "positions" && "scroll-thin overflow-y-auto")}>
        {tab === "positions" && (positions.length === 0
          ? <Empty>Chưa có cổ phiếu. Chọn mã, nhập giá và khối lượng ở phiếu lệnh để mua lần đầu.</Empty>
          : <PositionsTable positions={positions} symbol={symbol} onSelect={onSelect} onSell={onSell} onRule={onRule} onSellSide={onSellSide} />)}
        {tab === "pending" && (pending.length === 0
          ? <Empty>Không có lệnh chờ. Lệnh LO chưa khớp sẽ nằm ở đây và hiện trên biểu đồ.</Empty>
          : <div className="px-4 py-1"><OrderRows orders={pending} onPick={onSymbol} onCancel={onCancel} onModified={onReload} account={account} busy={busy} cancelLabel="Hủy lệnh" onCancelAll={onCancelAll} /></div>)}
        {tab === "filled" && (filled.length === 0
          ? <Empty>Chưa có lệnh nào khớp trong ngày.</Empty>
          : <div className="px-4 py-1"><OrderRows orders={filled} onPick={onSymbol} onCancel={onCancel} onModified={onReload} account={account} busy={busy} /></div>)}
        {/* Thẻ của hai tab này bỏ viền, bo góc: khay đã là khung */}
        {tab === "rules" && (
          <div className="[&>section]:rounded-none [&>section]:border-0 [&>section]:p-4">
            <PaperRulesTab account={account} symbol={symbol} version={rulesVersion} onChanged={onRulesChanged} onSymbol={onSymbol} onSell={onSellSide} />
          </div>
        )}
        {tab === "info" && <div className="p-4"><InfoPane symbol={symbol} live={live} /></div>}
      </div>
    </section>
  );
});

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 px-4 py-7 text-center text-[13px] text-muted">{children}</p>;
}
