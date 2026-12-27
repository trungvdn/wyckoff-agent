"use client";

// Phần Vị thế của tab Danh mục: bảng cổ phiếu đang giữ (lọc theo trạng thái quy tắc bán, sắp theo giá trị hoặc lãi lỗ) và khung chi
// tiết của mã đang chọn. Trạng thái, thứ tự và chữ của quy tắc dùng chung với tab Quy tắc bán (../rules/ruleView.ts).
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Pencil, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDateShort, fmtDec2, fmtHourMinute, fmtInt, fmtMillion1, fmtMoney, fmtPct2, fmtShare1, fmtSignedInt } from "@/lib/format";
import type { PaperHolding, PaperPortfolio, PaperSide, RuleItem } from "@/lib/types";
import { REST_CLS } from "../assets/colors";
import { pnlTone } from "../labels";
import { metTone, RANK_TONE, rankOf, ruleRow, sortRules, type Rank, type RuleFilter, type RuleHost } from "../rules/ruleView";
import { PRIVATE } from "./chrome";
import { BTN, Dot, Heading, LINK_BTN, PAD, Panel, Pill, SPLIT } from "./parts";
import { PriceChart } from "./PriceChart";

const LABEL: Record<Rank, string> = { 0: "Đã đạt", 1: "Gần đạt", 2: "Theo dõi", 3: "Chưa đặt" };
const FILTERS: RuleFilter[] = ["all", 0, 1, 3, 2];
const COLS = "grid w-full grid-cols-[.85fr_.85fr_1.2fr_1.1fr] items-center gap-x-1.5 px-3 text-right sm:grid-cols-[1fr_1fr_1.1fr_1.2fr_1.2fr_14px] sm:gap-x-2.5 sm:px-[18px]";
type Sort = { by: "value" | "pnl"; desc: boolean };

const host = (p: PaperHolding): RuleHost => ({ rules: p.rules, held: true, close: p.close, as_of: p.rules_as_of, avg_cost: p.avg_cost, quantity: p.quantity });
const sortKey = (p: PaperHolding, by: Sort["by"]) => (by === "value" ? p.market_value : p.unrealized_vnd ?? 0);
/** Cuộn tới khung chi tiết, bảng khi hai phần xếp dọc (điện thoại, máy tính bảng). */
const scrollTo = (el: HTMLElement | null) => {
  if (!el || window.matchMedia("(width >= 1081px)").matches) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => el.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }));
};

export function Positions({ d, color, filter, onFilter, selected, onSelect, onOrder, onRule }: {
  d: PaperPortfolio;
  color: Map<string, string>;
  filter: RuleFilter;
  onFilter: (f: RuleFilter) => void;
  /** Mã đang chọn; mã ngoài nhóm đang lọc thì lấy mã đầu bảng */
  selected: string | null;
  onSelect: (symbol: string | null) => void;
  onOrder: (symbol: string, side: PaperSide) => void;
  onRule: (symbol: string, rule: RuleItem | null) => void;
}) {
  const [sort, setSort] = useState<Sort>({ by: "value", desc: true });
  const [span, setSpan] = useState(30);
  const table = useRef<HTMLElement>(null);
  const inGroup = (f: RuleFilter) => d.positions.filter((p) => f === "all" || rankOf(p) === f)
    .sort((a, b) => (sort.desc ? -1 : 1) * (sortKey(a, sort.by) - sortKey(b, sort.by)) || a.symbol.localeCompare(b.symbol));
  const rows = inGroup(filter);
  const current = rows.find((p) => p.symbol === selected) ?? rows[0] ?? null;
  const by = (k: Sort["by"]) => setSort((s) => ({ by: k, desc: s.by === k ? !s.desc : true }));
  const all = filter === "all";
  // Tổng cả danh mục lấy số server; đang lọc thì cộng các mã trong nhóm (đồng nguyên)
  const value = all ? d.stock_value : rows.reduce((s, p) => s + p.market_value, 0);
  const pnl = all ? d.unrealized_vnd : rows.reduce((s, p) => s + (p.unrealized_vnd ?? 0), 0);
  return (
    <div className={SPLIT}>
      <Panel ref={table} aria-labelledby="paper-holdings-h" className="scroll-mt-14 overflow-hidden">
        <div className="px-3 pt-3.5 sm:px-[18px] sm:pt-[18px]">
          <div className="flex items-center justify-between gap-3">
            <Heading id="paper-holdings-h">Cổ phiếu đang giữ</Heading>
            <span className="text-[13px] text-muted tabular-nums">{fmtInt(rows.length)} / {fmtInt(d.positions.length)} mã</span>
          </div>
          <div role="group" aria-label="Lọc theo quy tắc bán" className="flex flex-wrap gap-1.5 py-3 sm:py-3.5">
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={f === filter} onClick={() => { onFilter(f); if (f !== "all") onSelect(inGroup(f)[0]?.symbol ?? null); }}
                className={cx("inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-pos wide:h-8",
                  f === filter ? "border-transparent bg-pos-soft text-pos" : "border-line text-muted hover:border-muted hover:text-fg")}>
                {f !== "all" && <Dot className={cx("bg-current", RANK_TONE[f])} />}
                {f === "all" ? "Tất cả" : LABEL[f]} {fmtInt(inGroup(f).length)}
              </button>
            ))}
          </div>
        </div>
        <div className={cx(COLS, "h-10 border-t border-line bg-sunken text-[11px] text-muted sm:text-xs")}>
          <span className="text-left">Mã / KL</span><span>Giá / Vốn</span>
          <SortButton label="Giá trị" on={sort.by === "value"} desc={sort.desc} onClick={() => by("value")} className="max-sm:hidden" />
          <SortButton label="Lãi/lỗ" on={sort.by === "pnl"} desc={sort.desc} onClick={() => by("pnl")} />
          <span>Quy tắc</span><span aria-hidden="true" className="max-sm:hidden" />
        </div>
        {rows.length === 0 && <p className="m-0 border-t border-line px-4 py-8 text-center text-sm text-muted">Không có mã nào thuộc nhóm này.</p>}
        <ul className="m-0 list-none p-0">
          {rows.map((p) => <Row key={p.symbol} p={p} color={color.get(p.symbol) ?? REST_CLS.bg} on={p === current} closed={d.closed} onPick={() => { onSelect(p.symbol); scrollTo(document.getElementById("vi-the-chi-tiet")); }} />)}
        </ul>
        <p className="m-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line px-3 py-3.5 text-[13px] text-muted sm:px-[18px]">
          {all ? "Tổng giá trị cổ phiếu" : "Giá trị nhóm"}
          <b className={cx("text-sm font-semibold text-fg tabular-nums", PRIVATE)}>{fmtMoney(value)}</b>
          <b className={cx("text-sm font-semibold tabular-nums", pnlTone(pnl), PRIVATE)}><span className="sr-only">Lãi/lỗ tạm tính </span>{fmtMoney(pnl, true)}</b>
        </p>
      </Panel>
      {current ? (
        <Detail p={current} d={d} span={span} onSpan={setSpan} onOrder={onOrder} onRule={onRule} onBack={() => scrollTo(table.current)} />
      ) : (
        <Panel className={cx(PAD, "flex flex-col items-center gap-3 py-8 text-center text-sm text-muted")}>
          Chọn một nhóm khác để xem chi tiết.
          <button type="button" className={BTN} onClick={() => onFilter("all")}>Tất cả vị thế</button>
        </Panel>
      )}
    </div>
  );
}

function SortButton({ label, on, desc, onClick, className }: { label: string; on: boolean; desc: boolean; onClick: () => void; className?: string }) {
  const Icon = !on ? ArrowUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <button type="button" onClick={onClick} aria-label={`Sắp theo ${label.toLowerCase()}${on ? (desc ? ", đang giảm dần" : ", đang tăng dần") : ""}`}
      className={cx("ml-auto inline-flex h-10 cursor-pointer items-center gap-1 rounded transition-colors hover:text-pos focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos", on && "text-fg", className)}>
      {label}<Icon aria-hidden="true" className="size-3" />
    </button>
  );
}

/** Nhãn và dòng phụ của cột Quy tắc: theo quy tắc đứng đầu (đã đạt, rồi gần đạt nhất). */
function ruleState(p: PaperHolding, closed: boolean): { text: string; tone: string; note: string } {
  const rank = rankOf(p), first = sortRules(host(p))[0];
  if (!first) return { text: LABEL[3], tone: RANK_TONE[3], note: closed ? "" : "Thiết lập +" };
  if (rank === 0) return { text: LABEL[0], tone: metTone(first), note: first.side === "profit" ? "Chốt lãi" : "Chốt lỗ" };
  return { text: LABEL[rank], tone: RANK_TONE[rank], note: rank === 1 && first.gap_pct != null ? `Còn ${fmtDec2(Math.abs(first.gap_pct))}%` : `${fmtInt(p.rules.length)} quy tắc` };
}

function Row({ p, color, on, closed, onPick }: { p: PaperHolding; color: string; on: boolean; closed: boolean; onPick: () => void }) {
  const s = ruleState(p, closed);
  const sub = "mt-0.5 block text-[11px] text-muted sm:text-xs";
  return (
    <li className="border-t border-line">
      <button type="button" aria-pressed={on} onClick={onPick}
        className={cx(COLS, "min-h-[62px] cursor-pointer py-2.5 text-[13px] text-fg tabular-nums transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos sm:text-sm",
          on ? "bg-linear-to-r from-pos-soft to-pos-soft/40 shadow-[inset_3px_0_0_var(--color-pos)]" : "hover:bg-raised")}>
        <span className="min-w-0 text-left">
          <span className="flex items-center gap-1.5 text-sm font-semibold sm:gap-2 sm:text-[15px]"><Dot className={color} />{p.symbol}</span>
          <span className={cx(sub, PRIVATE)}>{fmtInt(p.quantity)} cp</span>
        </span>
        <span>{fmtBoardPrice(p.price)}<span className={sub}>{fmtBoardPrice(p.avg_cost)}</span></span>
        <span className="max-sm:hidden"><span className={PRIVATE}>{fmtMillion1(p.market_value)}</span><span className={sub}>{fmtShare1(p.weight_pct)}</span></span>
        <span className={cx("whitespace-nowrap", p.unrealized_vnd == null ? "text-muted" : pnlTone(p.unrealized_vnd), PRIVATE)}>{fmtSignedInt(p.unrealized_vnd)}<span className="mt-0.5 block text-[11px] sm:text-xs">{fmtPct2(p.unrealized_pct)}</span></span>
        <span className="flex flex-col items-end"><Pill tone={s.tone}>{s.text}</Pill><span className={cx(sub, "min-h-4")}>{s.note}</span></span>
        <ChevronRight aria-hidden="true" className="size-3.5 text-muted max-sm:hidden" />
      </button>
    </li>
  );
}

function Detail({ p, d, span, onSpan, onOrder, onRule, onBack }: {
  p: PaperHolding; d: PaperPortfolio; span: number; onSpan: (n: number) => void;
  onOrder: (symbol: string, side: PaperSide) => void; onRule: (symbol: string, rule: RuleItem | null) => void; onBack: () => void;
}) {
  const h = host(p);
  const facts: { label: string; value: string; tone?: string; note?: string }[] = [
    { label: "Giá trị", value: fmtMoney(p.market_value) },
    { label: "Lãi/lỗ tạm tính", value: fmtMoney(p.unrealized_vnd, true), tone: p.unrealized_vnd == null ? "text-muted" : pnlTone(p.unrealized_vnd) },
    { label: "Khả dụng / Tổng", value: `${fmtInt(p.available)} / ${fmtInt(p.quantity)} cp` },
    { label: "Chờ về", value: `${fmtInt(p.pending)} cp`, note: p.pending > 0 && p.arrives_at ? `tới ${fmtHourMinute(p.arrives_at)} ${fmtDateShort(p.arrives_at)}` : undefined },
    ...(p.locked > 0 ? [{ label: "Trong lệnh bán chờ khớp", value: `${fmtInt(p.locked)} cp` }] : []),
    ...(p.margin_debt > 0 ? [{ label: "Dư nợ Margin", value: fmtMoney(p.margin_debt) }] : []),
  ];
  return (
    <Panel id="vi-the-chi-tiet" aria-label={`Chi tiết vị thế ${p.symbol}`} className={cx(PAD, "scroll-mt-14")}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="m-0 flex items-baseline gap-2 text-[22px] leading-tight font-bold text-fg">{p.symbol}{p.exchange && <span className="text-[13px] font-normal text-muted">{p.exchange}</span>}</h2>
          <p className="m-0 mt-0.5 truncate text-[13px] text-muted" title={p.name ?? undefined}>{p.name ?? "\u00a0"}</p>
        </div>
        <div className="flex-none text-right tabular-nums">
          <p className="m-0 text-xl leading-tight font-bold text-fg">{fmtBoardPrice(p.price)}</p>
          <p className={cx("m-0 mt-0.5 text-[13px]", p.unrealized_pct == null ? "text-muted" : pnlTone(p.unrealized_vnd ?? 0), PRIVATE)}>{fmtPct2(p.unrealized_pct)} so với vốn</p>
        </div>
      </div>
      <div className="mt-3.5"><PriceChart key={p.symbol} p={p} span={span} onSpan={onSpan} /></div>
      <dl className="m-0 my-3 grid grid-cols-2 gap-x-5 gap-y-2 border-y border-line py-3">
        {facts.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-[13px] text-muted">{f.label}</dt>
            <dd className={cx("m-0 text-[15px] font-semibold tabular-nums", f.tone ?? "text-fg", PRIVATE)}>{f.value}{f.note && <span className="block text-xs font-normal text-muted">{f.note}</span>}</dd>
          </div>
        ))}
      </dl>
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h3 className="m-0 text-[15px] font-semibold text-fg">Quy tắc bán</h3>
        {!d.closed && p.rules.length < d.max_rules && (
          <button type="button" aria-label={`Thêm quy tắc bán cho ${p.symbol}`} onClick={() => onRule(p.symbol, null)} className={cx(LINK_BTN, "font-semibold text-pos hover:enabled:text-pos-hover")}><Plus aria-hidden="true" className="size-4" />Thêm</button>
        )}
      </div>
      {p.rules.length === 0 ? <p className="m-0 pt-1 pb-3 text-[13px] text-muted">Chưa có điều kiện theo dõi cho mã này.</p> : (
        <ul className="m-0 list-none p-0 pb-3">
          {sortRules(h).map((r) => {
            const row = ruleRow(r, h, []);
            const body = (
              <>
                <span className="flex min-w-0 items-center gap-2 text-left"><Dot className={r.side === "profit" ? "bg-pos" : "bg-neg"} /><span className="truncate" title={row.name}>{row.name}</span></span>
                <span className="text-right whitespace-nowrap tabular-nums">{row.level}</span>
                <span className="flex items-center justify-end gap-2"><Pill tone={row.badge.tone} title={row.badge.title ?? row.gap}>{row.badge.text}</Pill>{!d.closed && <Pencil aria-hidden="true" className="size-[13px] flex-none text-muted" />}</span>
              </>
            );
            const cls = "grid min-h-10 w-full grid-cols-[minmax(0,1fr)_auto_minmax(92px,auto)] items-center gap-2.5 text-[13px] font-semibold text-fg";
            return (
              <li key={r.key}>
                {d.closed ? <div className={cls}>{body}</div>
                  : <button type="button" aria-label={`Sửa quy tắc ${row.name} của ${p.symbol}, ${row.badge.text.toLowerCase()}`} onClick={() => onRule(p.symbol, r)} className={cx(cls, "cursor-pointer rounded transition-colors hover:text-pos focus-visible:outline-2 focus-visible:outline-pos")}>{body}</button>}
              </li>
            );
          })}
        </ul>
      )}
      {!d.closed && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onOrder(p.symbol, "buy")} className={cx(BTN, "text-pos max-wide:h-11")}>Mua thêm</button>
          <button type="button" disabled={p.available <= 0} title={p.available <= 0 ? "Chưa có cổ phiếu bán được" : undefined} onClick={() => onOrder(p.symbol, "sell")} className={cx(BTN, "text-neg max-wide:h-11")}>Bán</button>
        </div>
      )}
      <button type="button" onClick={onBack} className={cx(LINK_BTN, "mt-2 w-full wide:hidden")}><ArrowUp aria-hidden="true" className="size-3.5" />Về bảng vị thế</button>
    </Panel>
  );
}
