"use client";

// Một vị thế ở tab Danh mục: dòng số và thước, bấm để mở phần chi tiết (biểu đồ, số phụ, quy tắc bán, nút sang Đặt lệnh).
// Điện thoại: mã và lãi lỗ ở hàng đầu, giá và giá trị hàng hai, thước chiếm cả bề ngang.
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { StatusChip } from "@/components/portfolio/RulesPanel";
import { fmtBoardPrice, fmtDate, fmtDec2, fmtHourMinute, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtWeight } from "@/lib/format";
import type { PaperHolding, PaperHoldingRule, PaperSide, RuleItem } from "@/lib/types";
import { ExitBadge } from "../ExitBadge";
import { PRICE_STATE_CLS, pnlTone } from "../labels";
import { Ladder, LadderAxis, type Scale } from "./Ladder";
import { PriceChart } from "./PriceChart";

const GRID = "grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 md:grid-cols-[172px_76px_124px_132px_minmax(120px,1fr)_20px] md:gap-x-4";

export function HoldingsHead({ scale }: { scale: Scale }) {
  return (
    <div aria-hidden="true" className={cx(GRID, "pb-1 text-xs text-muted max-md:hidden")}>
      <span>Mã</span><span className="text-right">Giá / vốn</span><span className="text-right">Giá trị</span><span className="text-right">Lãi lỗ tạm tính</span>
      <LadderAxis scale={scale} /><span />
    </div>
  );
}

export type HoldingActions = {
  onToggle: (symbol: string) => void;
  onOrder: (symbol: string, side: PaperSide) => void;
  onRule: (symbol: string, rule: PaperHoldingRule | null) => void;
};

export function HoldingRow({ p, scale, color, open, closed, maxRules, onToggle, onOrder, onRule }: {
  p: PaperHolding; scale: Scale; color: string; open: boolean; closed: boolean; maxRules: number;
} & HoldingActions) {
  const panel = `vi-the-${p.symbol}`;
  return (
    <li id={`ma-${p.symbol}`} className="scroll-mt-24 border-t border-line">
      <div onClick={() => onToggle(p.symbol)} className={cx(GRID, "cursor-pointer py-3 transition-colors hover:bg-raised/40")}>
        <div className="min-w-0 max-md:order-1">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className={cx("size-2.5 flex-none rounded-[3px]", color)} />
            <button type="button" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={(e) => { e.stopPropagation(); onToggle(p.symbol); }}
              className="cursor-pointer rounded text-[15px] font-semibold text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">{p.symbol}</button>
            {!closed && <ExitBadge symbol={p.symbol} exit={p.exit} rules={p.exit_rules} onOpen={() => onOrder(p.symbol, "sell")} />}
          </span>
          <span className="block text-xs text-muted tabular-nums">
            {fmtInt(p.quantity)} cp{p.pending > 0 && `, ${p.pending === p.quantity ? "" : `${fmtInt(p.pending)} `}chờ về T+2`}
          </span>
          {p.rules.length === 0 && !closed && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onRule(p.symbol, null); }} aria-label={`Đặt quy tắc bán cho ${p.symbol}`}
              className="min-h-6 cursor-pointer rounded text-xs text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-pos max-md:min-h-10">
              + Đặt quy tắc bán
            </button>
          )}
        </div>
        <div className="font-mono text-sm tabular-nums max-md:order-3 md:text-right">
          <span className="sr-only">Giá </span><span className={cx("font-semibold", p.price_state ? PRICE_STATE_CLS[p.price_state] : "text-fg")}>{fmtBoardPrice(p.price)}</span>
          <span className="block text-xs text-muted"><span className="font-sans md:sr-only">vốn </span>{fmtBoardPrice(p.avg_cost)}</span>
        </div>
        <div className="text-right font-mono text-sm tabular-nums max-md:order-4">
          <span className="sr-only">Giá trị </span><span className="text-fg">{fmtMoney(p.market_value)}</span>
          <span className="block text-xs text-muted"><span className="sr-only">Tỷ trọng </span>{fmtWeight(p.weight_pct)}</span>
        </div>
        <div className={cx("text-right font-mono text-sm tabular-nums max-md:order-2 max-md:self-start", p.unrealized_vnd == null ? "text-muted" : pnlTone(p.unrealized_vnd))}>
          <span className="sr-only">Lãi lỗ tạm tính </span>{fmtMoney(p.unrealized_vnd, true)}
          <span className="block text-xs">{fmtPct2(p.unrealized_pct)}</span>
        </div>
        <div className="max-md:order-5 max-md:col-span-2"><Ladder p={p} scale={scale} /></div>
        <ChevronDown aria-hidden="true" className={cx("size-4 justify-self-end text-muted transition-transform max-md:hidden", open && "rotate-180")} />
      </div>
      {open && <Detail id={panel} p={p} closed={closed} maxRules={maxRules} onOrder={onOrder} onRule={onRule} />}
    </li>
  );
}

function Detail({ id, p, closed, maxRules, onOrder, onRule }: { id: string; p: PaperHolding; closed: boolean; maxRules: number } & Pick<HoldingActions, "onOrder" | "onRule">) {
  const facts: { label: string; value: string; tone?: string; help?: string }[] = [
    { label: "Phiên này", value: fmtPnl(p.day_pnl_vnd, p.day_pnl_pct), tone: p.day_pnl_vnd == null ? "text-muted" : pnlTone(p.day_pnl_vnd) },
    { label: "Đã giữ", value: p.sessions == null ? "—" : `${fmtInt(p.sessions)} phiên, từ ${fmtDate(p.opened)}` },
    { label: "Bán được ngay", value: `${fmtInt(p.available)} cp` },
    ...(p.pending > 0 && p.arrives_at ? [{ label: "Chờ về T+2", value: `${fmtInt(p.pending)} cp, tới ${fmtHourMinute(p.arrives_at)} ${fmtDate(p.arrives_at)}` }] : []),
    ...(p.locked > 0 ? [{ label: "Trong lệnh bán chờ khớp", value: `${fmtInt(p.locked)} cp` }] : []),
    ...(p.margin_debt > 0 ? [{ label: "Dư nợ Margin", value: fmtMoney(p.margin_debt) }] : []),
    ...(p.realized_vnd ? [{ label: "Đã chốt trước đó", value: fmtPnl(p.realized_vnd, p.realized_pct), tone: pnlTone(p.realized_vnd) }] : []),
    { label: "Nếu bán ở mức chốt lỗ", value: p.loss ? fmtPnl(p.loss.pnl_vnd, p.loss.pnl_pct) : "Chưa đặt mức", tone: p.loss ? pnlTone(p.loss.pnl_vnd) : "text-muted", help: "Lãi lỗ so với giá vốn nếu bán hết đúng ở mức kích hoạt, đã trừ phí và thuế. Giá khớp thật có thể khác, nhất là khi giá giảm nhanh." },
    { label: "Nếu bán ở mức chốt lãi", value: p.profit ? fmtPnl(p.profit.pnl_vnd, p.profit.pnl_pct) : "Chưa đặt mức", tone: p.profit ? pnlTone(p.profit.pnl_vnd) : "text-muted" },
    { label: "Độ nhạy với VN-Index", value: p.beta == null ? "Chưa đủ dữ liệu" : fmtDec2(p.beta), tone: p.beta == null ? "text-muted" : undefined, help: "Ví dụ 1,20: trong 120 phiên gần nhất, khi VN-Index đổi 1% thì mã này trung bình đổi khoảng 1,2% cùng chiều. Mô tả quá khứ, không phải dự báo." },
  ];
  return (
    <div id={id} role="region" aria-label={`Chi tiết vị thế ${p.symbol}`} className="mb-3 grid min-w-0 gap-5 rounded-lg bg-sunken p-4 wide:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] wide:gap-7">
      <div className="flex min-w-0 flex-col gap-4">
        {p.name && <p className="m-0 text-sm font-semibold text-fg">{p.name}</p>}
        <PriceChart p={p} />
        <div className="flex flex-col">
          <h3 className="m-0 pb-1.5 text-sm font-semibold text-fg">Quy tắc bán của bạn</h3>
          {p.rules.length === 0 ? <p className="m-0 text-sm text-muted">Chưa có quy tắc nào cho {p.symbol}.</p> : (
            <ul className="m-0 list-none p-0">
              {p.rules.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2 text-sm max-sm:gap-x-2">
                  <StatusChip rule={r as RuleItem} groupReady={p.exit[r.side].ready} short />
                  <span className="min-w-0 flex-1 basis-20 text-fg">{r.label}</span>
                  <span className="font-mono text-muted tabular-nums">{fmtBoardPrice(r.trigger)}</span>
                  {!closed && <button type="button" onClick={() => onRule(p.symbol, r)} aria-label={`Sửa quy tắc ${r.label} của ${p.symbol}`}
                    className="h-8 cursor-pointer rounded-md px-2.5 text-xs font-semibold text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos max-sm:h-10">Sửa</button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-between gap-4">
        <dl className="m-0 flex flex-col gap-2 text-sm">
          {facts.map((f) => (
            <div key={f.label} className="flex flex-wrap items-baseline justify-between gap-x-4">
              <dt className="flex items-center gap-1 text-muted">{f.label}{f.help && <HelpTip term={f.label} float>{f.help}</HelpTip>}</dt>
              <dd className={cx("m-0 ml-auto text-right font-mono tabular-nums", f.tone ?? "text-fg")}>{f.value}</dd>
            </div>
          ))}
        </dl>
        {closed ? <p className="m-0 text-sm text-muted">Tài khoản giải đã đóng, vị thế chỉ còn để xem.</p> : (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="h-10 px-4" onClick={() => onOrder(p.symbol, "buy")}>Mua thêm</Button>
            <Button variant="ghost" className="h-10 px-4" disabled={p.available <= 0} title={p.available <= 0 ? "Chưa có cổ phiếu bán được" : undefined} onClick={() => onOrder(p.symbol, "sell")}>Bán</Button>
            {p.rules.length < maxRules && <Button variant="ghost" className="h-10 px-4" onClick={() => onRule(p.symbol, null)}>Thêm quy tắc</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
