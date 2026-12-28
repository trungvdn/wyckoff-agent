"use client";

// Bảng Vị thế của tab Danh mục: cổ phiếu đang giữ, sắp theo cột bất kỳ; bấm một dòng thì mở chi tiết ngay dưới dòng đó (biểu đồ, quy tắc
// bán, Mua, Bán). Trạng thái, thứ tự và chữ của quy tắc dùng chung với tab Quy tắc bán (../rules/ruleView.ts).
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpDown, ArrowUpRight, ChevronRight, Minus, Plus, X } from "lucide-react";
import { Fragment, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDateShort, fmtHourMinute, fmtInt, fmtMoney, fmtPct2, fmtShare1, fmtSignedInt } from "@/lib/format";
import type { PaperHolding, PaperPortfolio, PaperSide, RuleItem } from "@/lib/types";
import { REST_CLS } from "../assets/colors";
import { shortName } from "../board/boardModel";
import { pnlTone } from "../labels";
import { RANK_TONE, ruleRow, sortRules, type RuleHost } from "../rules/ruleView";
import { PRIVATE } from "./chrome";
import css from "./Portfolio.module.css";
import { PriceChart, SPANS } from "./PriceChart";
import { SymbolMark } from "./SymbolMark";

const COLUMNS = [
  { key: "symbol", label: "Mã", name: "Mã cổ phiếu" }, { key: "quantity", label: "KL", name: "Khối lượng" },
  { key: "price", label: "Giá", name: "Giá hiện tại" }, { key: "market_value", label: "Giá trị", name: "Giá trị" },
  { key: "weight_pct", label: "Tỷ trọng", name: "Tỷ trọng" }, { key: "unrealized_vnd", label: "Lãi/lỗ đ", name: "Số tiền lãi/lỗ" },
  { key: "unrealized_pct", label: "Lãi/lỗ %", name: "% lãi/lỗ" },
] as const;
type Key = (typeof COLUMNS)[number]["key"];
type Handlers = { onOrder: (symbol: string, side: PaperSide) => void; onRule: (symbol: string, rule: RuleItem | null) => void };

export const holdingName = (p: PaperHolding) => shortName(p.name).replace(/^Tập đoàn /, "");
const tone = (x: number | null) => (x == null ? "text-hold-muted" : pnlTone(x));

function sorted(rows: PaperHolding[], key: Key, desc: boolean): PaperHolding[] {
  const way = desc ? -1 : 1;
  return [...rows].sort((a, b) => way * (key === "symbol" ? a.symbol.localeCompare(b.symbol) : (a[key] ?? -Infinity) - (b[key] ?? -Infinity) || 0) || a.symbol.localeCompare(b.symbol));
}

export function Positions({ d, color, open, onOpen, ...handlers }: {
  d: PaperPortfolio;
  color: Map<string, string>;
  /** Mã đang mở chi tiết */
  open: string | null;
  onOpen: (symbol: string | null) => void;
} & Handlers) {
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: "weight_pct", desc: true });
  const [span, setSpan] = useState<number>(30);
  const by = (key: Key) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "symbol" }));
  const Way = sort.desc ? ArrowDown : ArrowUp;
  return (
    <section aria-labelledby="paper-holdings-h" className={css.sheet}>
      <div className={css.topline}>
        <h2 id="paper-holdings-h">Vị thế <em>{fmtInt(d.positions.length)}</em></h2>
        <div className={css.order}>
          <select aria-label="Sắp xếp theo" value={sort.key} onChange={(e) => { const key = e.target.value as Key; setSort({ key, desc: key !== "symbol" }); }}>
            {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
          <button type="button" aria-label={sort.desc ? "Chuyển sang tăng dần" : "Chuyển sang giảm dần"} onClick={() => by(sort.key)}><Way aria-hidden="true" className="size-3.5" /></button>
        </div>
      </div>
      <table aria-label="Cổ phiếu đang giữ" className={css.table}>
        <thead>
          <tr>
            {COLUMNS.map((c) => {
              const on = sort.key === c.key;
              const Icon = on ? Way : ArrowUpDown;
              return (
                <th key={c.key} scope="col" aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined}>
                  <button type="button" aria-label={`Sắp xếp theo ${c.name}`} onClick={() => by(c.key)}>{c.label}<Icon aria-hidden="true" className="size-3 flex-none" /></button>
                </th>
              );
            })}
            <th><span className="sr-only">Chi tiết</span></th>
          </tr>
        </thead>
        <tbody>
          {sorted(d.positions, sort.key, sort.desc).map((p) => {
            const on = p.symbol === open;
            return (
              <Fragment key={p.symbol}>
                <Row p={p} color={color.get(p.symbol) ?? REST_CLS.bg} on={on} onToggle={() => onOpen(on ? null : p.symbol)} />
                {on && <tr id={`vi-the-chi-tiet-${p.symbol}`} className={css.extra}><td colSpan={8}><Inspect p={p} d={d} span={span} onSpan={setSpan} {...handlers} /></td></tr>}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Tổng</td><td /><td />
            <td className={PRIVATE}>{fmtInt(d.stock_value)}</td><td>{fmtShare1(d.stock_pct)}</td>
            <td className={cx(tone(d.unrealized_vnd), PRIVATE)}>{fmtSignedInt(d.unrealized_vnd)}</td><td className={cx(tone(d.unrealized_vnd), PRIVATE)}>{fmtPct2(d.unrealized_pct)}</td><td />
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

/** Cả dòng bấm được bằng chuột; bàn phím và trình đọc màn hình dùng nút ở ô Mã (sự kiện bấm nổi lên dòng). */
function Row({ p, color, on, onToggle }: { p: PaperHolding; color: string; on: boolean; onToggle: () => void }) {
  return (
    <tr id={`vi-the-${p.symbol}`} onClick={onToggle} className={cx(css.row, on && css.current)}>
      <td>
        <button type="button" aria-expanded={on} aria-controls={on ? `vi-the-chi-tiet-${p.symbol}` : undefined} aria-label={`Chi tiết ${p.symbol}`} title={p.name ?? undefined} className={css.identity}>
          <SymbolMark symbol={p.symbol} />
          <span>{p.symbol}<small>{holdingName(p)}</small></span>
          <ChevronRight aria-hidden="true" className={cx(css.chevron, "size-3")} />
        </button>
      </td>
      <td className={PRIVATE}>{fmtInt(p.quantity)}</td>
      <td>{fmtBoardPrice(p.price)}<small>Vốn <span className={PRIVATE}>{fmtBoardPrice(p.avg_cost)}</span></small></td>
      <td className={PRIVATE}>{fmtInt(p.market_value)}</td>
      <td>{fmtShare1(p.weight_pct)}<span aria-hidden="true" className={css.track}><i className={color} style={{ width: `${Math.min(100, p.weight_pct ?? 0)}%` }} /></span></td>
      <td className={cx(tone(p.unrealized_vnd), PRIVATE)}>{fmtSignedInt(p.unrealized_vnd)}</td>
      <td className={cx(tone(p.unrealized_vnd), PRIVATE)}>{fmtPct2(p.unrealized_pct)}</td>
      <td>
        <span aria-hidden="true" className={css.toggle}>
          <span>{on ? "Đóng" : "Chi tiết"}{on ? <X className="size-3" /> : <ArrowUpRight className="size-3" />}</span>
          {on ? <Minus className={cx(css.mini, "size-3.5")} /> : <Plus className={cx(css.mini, "size-3.5")} />}
        </span>
      </td>
    </tr>
  );
}

function Inspect({ p, d, span, onSpan, onOrder, onRule }: { p: PaperHolding; d: PaperPortfolio; span: number; onSpan: (n: number) => void } & Handlers) {
  const host: RuleHost = { rules: p.rules, held: true, close: p.close, as_of: p.rules_as_of, avg_cost: p.avg_cost, quantity: p.quantity };
  // Chỉ hiện khi chưa bán được hết: phần chờ về T+2, phần đang nằm trong lệnh bán
  const limits = p.available >= p.quantity ? [] : [
    `Bán được ${fmtInt(p.available)} cp`,
    ...(p.pending > 0 ? [`${fmtInt(p.pending)} cp chờ về${p.arrives_at ? ` ${fmtHourMinute(p.arrives_at)} ${fmtDateShort(p.arrives_at)}` : ""}`] : []),
    ...(p.locked > 0 ? [`${fmtInt(p.locked)} cp trong lệnh bán`] : []),
  ];
  return (
    <section aria-label={`Chi tiết vị thế ${p.symbol}`} className={css.inspect}>
      <div className={css.layout}>
        <div className={css.graph}>
          <div className={css.tools}>
            <h3>{p.symbol}{p.exchange && <span className={css.dim}>{p.exchange}</span>}</h3>
            <div role="group" aria-label="Số phiên trên biểu đồ" className={css.spans}>
              {SPANS.map((n) => <button key={n} type="button" aria-pressed={n === span} onClick={() => onSpan(n)}>{n} phiên</button>)}
            </div>
          </div>
          <PriceChart key={`${p.symbol}-${span}`} p={p} span={span} />
          <dl className={css.caption}>
            <div><dt className={css.dim}>Giá vốn</dt><dd className={PRIVATE}>{fmtBoardPrice(p.avg_cost)}</dd></div>
            <div><dt className={css.dim}>Khối lượng</dt><dd className={PRIVATE}>{fmtInt(p.quantity)} cp{limits.map((t) => <small key={t}>{t}</small>)}</dd></div>
            <div><dt className={css.dim}>Giá trị</dt><dd className={PRIVATE}>{fmtMoney(p.market_value)}</dd></div>
          </dl>
        </div>
        <div className={css.rules}>
          <div className={css.rulesHead}>
            <h3>Quy tắc bán <span className={css.dim}>({fmtInt(p.rules.length)})</span></h3>
            {!d.closed && p.rules.length < d.max_rules && <button type="button" aria-label={`Thêm quy tắc bán cho ${p.symbol}`} onClick={() => onRule(p.symbol, null)} className={css.add}><Plus aria-hidden="true" className="size-3" />Thêm</button>}
          </div>
          <ul>
            {sortRules(host).map((r) => <li key={r.key}><Rule r={r} host={host} symbol={p.symbol} onEdit={d.closed ? undefined : () => onRule(p.symbol, r)} /></li>)}
          </ul>
          <p className={css.footnote}>{p.rules.length ? "Quy tắc chỉ để theo dõi, không tự đặt lệnh." : "Chưa đặt quy tắc bán."}</p>
          {!d.closed && (
            <div className={css.actions}>
              <button type="button" onClick={() => onOrder(p.symbol, "buy")} className="bg-pos text-on-pos">Mua</button>
              <button type="button" disabled={p.available <= 0} title={p.available <= 0 ? "Chưa có cổ phiếu bán được" : undefined} onClick={() => onOrder(p.symbol, "sell")} className="bg-neg text-on-neg">Bán</button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Rule({ r, host, symbol, onEdit }: { r: RuleItem; host: RuleHost; symbol: string; onEdit?: () => void }) {
  const row = ruleRow(r, host, []);
  const watching = row.badge.tone === RANK_TONE[2];
  const status = watching ? "Theo dõi" : row.badge.text;
  const Arrow = r.side === "profit" ? ArrowUpRight : ArrowDownRight;
  const body = (
    <>
      <span>
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={cx(css.arrow, r.side === "profit" ? "text-pos" : "text-neg")}><Arrow className="size-3.5" /></span>
          <b className="truncate font-semibold" title={row.name}>{row.name}</b>
        </span>
        <span title={row.badge.title ?? (row.gap || undefined)} className={cx(css.status, row.badge.tone)}>{status}</span>
      </span>
      <span className={css.dim}>
        <span className={row.trigger != null ? PRIVATE : undefined}>{row.trigger != null ? `Giá ${row.level}` : row.level}</span>
        {onEdit && <span className={css.edit}>Sửa<ArrowUpRight aria-hidden="true" className="size-2.5" /></span>}
      </span>
    </>
  );
  return onEdit
    ? <button type="button" aria-label={`Sửa quy tắc ${row.name} của ${symbol}, ${status.toLowerCase()}`} onClick={onEdit} className={css.entry}>{body}</button>
    : <div className={css.entry}>{body}</div>;
}
