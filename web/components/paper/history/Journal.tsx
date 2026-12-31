"use client";

// Nhật ký của tab Lịch sử: Thương vụ (từ lúc mua tới lúc bán), Lệnh đã khớp, Sổ cái tiền. Lọc kỳ, mã ở đầu trang áp cho cả
// ba; mỗi tab có ô lọc riêng và phân trang để trang không dài vô tận.
import { Fragment, useState, type ReactNode } from "react";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_FILLS, withPaperAccount } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPct2, fmtRate } from "@/lib/format";
import type { PaperFill, PaperHistory, PaperStatementRow, PaperTrade } from "@/lib/types";
import { Segmented } from "../assets/parts";
import { Term } from "../glossary";
import { LEDGER, SIDE, pnlTone } from "../labels";
import { SideBadge } from "../ui/Badges";
import { EmptyState } from "../ui/EmptyState";
import { T_HEAD, T_TABLE, T_WRAP, TD, TD_MUTED, TD_NUM, TH, TH_NUM, TR, TR_CLICK } from "../ui/table";
import { realizedTone } from "./parts";
import { PathStrip, stripSpan } from "./TradeCharts";

const PAGE_SIZE = 10;
type Tab = "trades" | "fills" | "ledger";
type Result = "all" | "win" | "loss" | "open";
type Side = "all" | "buy" | "sell";
const TABS: { id: Tab; label: string }[] = [{ id: "trades", label: "Thương vụ" }, { id: "fills", label: "Lệnh đã khớp" }, { id: "ledger", label: "Sổ cái tiền" }];
const RESULTS: { id: Result; label: string }[] = [{ id: "all", label: "Tất cả" }, { id: "win", label: "Có lãi" }, { id: "loss", label: "Lỗ" }, { id: "open", label: "Đang giữ" }];
const SIDES: { id: Side; label: string }[] = [{ id: "all", label: "Tất cả" }, { id: "buy", label: "Mua" }, { id: "sell", label: "Bán" }];

const RESULT_OF: Record<Result, (t: PaperTrade) => boolean> = {
  all: () => true,
  win: (t) => (t.realized_vnd ?? 0) > 0,
  loss: (t) => t.realized_vnd != null && t.realized_vnd <= 0,
  open: (t) => t.status !== "closed",
};

export function Journal({ d, account, hover, onHover, onOpen, dim }: {
  d: PaperHistory; account: string | null; hover: number | null; onHover: (id: number | null) => void; onOpen: (id: number) => void; dim: boolean;
}) {
  const r = d.review;
  const [tab, setTab] = useState<Tab>("trades");
  const [result, setResult] = useState<Result>("all");
  const [side, setSide] = useState<Side>("all");
  const [pageAt, setPageAt] = useState({ sig: "", n: 0 });
  const trades = r.trades.filter(RESULT_OF[result]);
  const fills = d.fills.filter((f) => f.session_date >= r.from && (!r.symbol || f.symbol === r.symbol) && (side === "all" || f.side === side)).reverse();
  const ledger = d.statement.filter((x) => x.at.slice(0, 10) >= r.from && (!r.symbol || (x.symbol ?? x.margin_symbol) === r.symbol));
  const total = { trades, fills, ledger }[tab].length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sig = [tab, result, side, r.period, r.symbol, account].join("|");     // đổi tab, bộ lọc thì về trang đầu
  const page = Math.min(pageAt.sig === sig ? pageAt.n : 0, pages - 1);
  const cut = <T,>(rows: T[]) => rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  // Mép của cột Hành trình giá lấy theo mọi thương vụ đang có, không đổi khi sang trang
  const span = stripSpan(r.trades);
  return (
    <Card labelledBy="paper-journal-h">
      <CardHeader className="min-h-10">
        <h2 id="paper-journal-h" className="sr-only">Nhật ký giao dịch</h2>
        <Segmented label="Chọn nhật ký" value={tab} onChange={setTab} options={TABS} />
        {tab === "trades" && <Segmented label="Lọc theo kết quả" value={result} onChange={setResult} options={RESULTS} />}
        {tab === "fills" && (
          <span className="flex items-center gap-2 max-sm:w-full">
            <Segmented label="Lọc theo chiều lệnh" value={side} onChange={setSide} options={SIDES} className="max-sm:flex-1" />
            <ExportLink compact size="sm" className="max-sm:size-11" href={withPaperAccount(PAPER_EXPORT_FILLS, account)} title="Tải mọi lệnh đã khớp kèm phí, thuế, dạng CSV" />
          </span>
        )}
      </CardHeader>
      <div className={cx("transition-opacity", dim && "opacity-60")}>
        {total === 0
          ? <EmptyState compact title="Không có mục nào khớp bộ lọc" text="Đổi kỳ, mã hoặc kết quả ở trên để xem thêm." />
          : tab === "trades" ? <Trades rows={cut(trades)} span={span} hover={hover} onHover={onHover} onOpen={onOpen} />
            : tab === "fills" ? <Fills rows={cut(fills)} /> : <Statement rows={cut(ledger)} ratePct={d.margin_rate_pct} />}
      </div>
      <Pager page={page} pages={pages} total={total} onPage={(n) => setPageAt({ sig, n })} />
    </Card>
  );
}

function Outcome({ t }: { t: PaperTrade }) {
  if (t.realized_vnd == null) {
    return <><span className="text-muted">Chưa chốt</span><span className="block text-xs text-muted">tạm tính <span className="font-mono tabular-nums">{fmtPct2(t.open_pct)}</span></span></>;
  }
  return (
    <span className={cx("font-mono tabular-nums", realizedTone(t.realized_vnd))}>
      <span className="font-semibold">{fmtMoney(t.realized_vnd, true)}</span><span className="block text-xs">{fmtPct2(t.realized_pct)}</span>
    </span>
  );
}

const soldNote = (t: PaperTrade) => (t.status === "partial" ? `Đã bán ${fmtInt(t.sold_quantity)}/${fmtInt(t.quantity)}` : t.sells.length > 1 ? `${fmtInt(t.sells.length)} lần bán` : null);
const HeldBadge = () => <span className="inline-flex h-6 items-center rounded-md bg-raised px-2 text-xs font-semibold text-fg-2">Đang giữ</span>;

function Trades({ rows, span, hover, onHover, onOpen }: {
  rows: PaperTrade[]; span: number; hover: number | null; onHover: (id: number | null) => void; onOpen: (id: number) => void;
}) {
  return (
    <>
      <div className={cx(T_WRAP, "max-md:hidden")}>
        <table className={cx(T_TABLE, "min-w-[640px] xl:min-w-[980px]")}>
          <caption className="sr-only">Thương vụ, bấm một dòng để xem chi tiết</caption>
          <thead>
            <tr className={T_HEAD}>
              <th className={TH}>Mã</th><th className={TH}>Mua</th><th className={TH}>Bán</th><th className={TH_NUM}>Giữ</th><th className={TH_NUM}>Khối lượng</th>
              <th className={cx(TH, "pl-6")} title="Vạch giữa là giá vốn, dải xám là khoảng giá đóng cửa đã đi qua, chấm là lúc bán (rỗng: đang giữ), mũi tên là vượt thang đo">Hành trình giá so với giá vốn</th>
              <th className={cx(TH, "max-xl:hidden")}>Lý do mua</th><th className={TH_NUM}><span className="inline-flex items-center gap-1">Lãi lỗ <Term k="realized" /></span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} tabIndex={0} className={cx(TR_CLICK, hover === t.id && "bg-raised/60")} aria-label={`Thương vụ ${t.symbol} mua ${fmtDate(t.buy_date)}, mở chi tiết`}
                onMouseEnter={() => onHover(t.id)} onMouseLeave={() => onHover(null)} onClick={() => onOpen(t.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(t.id); } }}>
                <td className={cx(TD, "font-mono font-semibold")}>{t.symbol}</td>
                <Leg price={t.buy_price} day={t.buy_date} />
                {t.sell_date ? <Leg price={t.sell_price} day={t.sell_date} note={soldNote(t)} /> : <td className={TD}><HeldBadge /></td>}
                <td className={cx(TD, "text-right whitespace-nowrap tabular-nums")}>{fmtInt(t.held)} phiên</td>
                <td className={TD_NUM}>{fmtInt(t.quantity)}</td>
                <td className={cx(TD, "pl-6")}><PathStrip t={t} span={span} /></td>
                <td className={cx(TD, "max-xl:hidden", t.reason === "Không ghi" && "text-muted")}>{t.reason}{t.note && <span className="block text-xs text-muted">Có ghi chú</span>}</td>
                <td className={cx(TD, "text-right whitespace-nowrap")}><Outcome t={t} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 md:hidden">
        {rows.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => onOpen(t.id)} aria-label={`Thương vụ ${t.symbol} mua ${fmtDate(t.buy_date)}, mở chi tiết`}
              className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-pos">
              <span className="min-w-0">
                <span className="font-mono font-semibold">{t.symbol}</span>{" "}
                <span className="text-xs text-muted tabular-nums">{t.sell_date ? `giữ ${fmtInt(t.held)} phiên` : "đang giữ"}</span>
                <span className="block text-xs text-muted tabular-nums">
                  {fmtDate(t.buy_date).slice(0, 5)} giá {fmtBoardPrice(t.buy_price)}{t.sell_date && ` – ${fmtDate(t.sell_date).slice(0, 5)} giá ${fmtBoardPrice(t.sell_price)}`}
                </span>
                {soldNote(t) && <span className="block text-xs text-muted tabular-nums">{soldNote(t)}</span>}
              </span>
              <span className="text-right whitespace-nowrap"><Outcome t={t} /></span>
              <span className="col-span-2"><PathStrip t={t} span={span} /></span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Leg({ price, day, note }: { price: number | null; day: string; note?: string | null }) {
  return (
    <td className={cx(TD, "whitespace-nowrap")}>
      <span className="font-mono tabular-nums">{fmtBoardPrice(price)}</span>
      <span className="block text-xs text-muted tabular-nums">{fmtDate(day)}</span>
      {note && <span className="block text-xs text-muted tabular-nums">{note}</span>}
    </td>
  );
}

function Fills({ rows }: { rows: PaperFill[] }) {
  return (
    <>
    <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 lg:hidden">
      {rows.map((f) => (
        <li key={f.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-3 text-sm">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><SideBadge side={f.side} /><span className="font-mono font-semibold">{f.symbol}</span>
            <span className="font-mono tabular-nums">{fmtInt(f.quantity)} giá {fmtBoardPrice(f.price)}</span></span>
          <span className="text-right font-mono whitespace-nowrap tabular-nums">{fmtMoney(f.value)}</span>
          <span className="text-xs text-muted tabular-nums">{fmtDateTime(f.filled_at)}</span>
          <span className="text-right text-xs whitespace-nowrap text-muted tabular-nums">phí, thuế {fmtMoney(f.fee + f.tax)}</span>
        </li>
      ))}
    </ul>
    <div className={cx(T_WRAP, "max-lg:hidden")}>
      <table className={cx(T_TABLE, "min-w-[860px]")}>
        <caption className="sr-only">Lệnh đã khớp</caption>
        <thead>
          <tr className={T_HEAD}>
            <th className={TH}>Giờ khớp</th><th className={TH}>Mã</th><th className={TH}>Chiều</th><th className={TH_NUM}>Khối lượng</th><th className={TH_NUM}>Giá</th>
            <th className={TH_NUM}>Giá trị</th><th className={TH_NUM}>Phí</th><th className={TH_NUM}><span className="inline-flex items-center gap-1">Thuế <Term k="feeTax" /></span></th><th className={cx(TH, "pl-6")}>Về khả dụng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => (
            <tr key={f.id} className={TR}>
              <td className={cx(TD_MUTED, "tabular-nums")}>{fmtDateTime(f.filled_at)}</td>
              <td className={cx(TD, "font-mono font-semibold")}>{f.symbol}</td>
              <td className={TD}><SideBadge side={f.side} /></td>
              <td className={TD_NUM}>{fmtInt(f.quantity)}</td>
              <td className={TD_NUM}>{fmtBoardPrice(f.price)}</td>
              <td className={TD_NUM}>{fmtMoney(f.value)}</td>
              <td className={cx(TD_NUM, "text-fg-2")}>{fmtMoney(f.fee)}</td>
              <td className={cx(TD_NUM, "text-fg-2")}>{f.side === "sell" ? fmtMoney(f.tax) : "—"}</td>
              <td className={cx(TD_MUTED, "pl-6 tabular-nums")}>{fmtDateTime(f.available_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** Nội dung một dòng sao kê: giao dịch hay khoản vay của mã nào. */
function entry(r: PaperStatementRow, ratePct: number): ReactNode {
  switch (r.kind) {
    case "buy":
    case "sell":
      return r.symbol && r.quantity != null && r.price != null
        ? <>{SIDE[r.kind]} <span className="font-mono tabular-nums">{fmtInt(r.quantity)} {r.symbol}</span> giá <span className="font-mono tabular-nums">{fmtBoardPrice(r.price)}</span></> : SIDE[r.kind];
    case "rights": return `Bù giá điều chỉnh quyền${r.symbol ? ` ${r.symbol}` : ""}`;
    case "margin_draw": return r.symbol ? `Giải ngân Margin cho lệnh mua ${r.symbol}` : "Giải ngân Margin trả lãi vay";
    case "margin_repay":
      // Tiền bán trả nợ của chính mã trước; còn dư thì trả nợ chung (vay trả lãi) và nợ của mã khác
      return `Trả nợ gốc Margin${r.margin_symbol ? ` của ${r.margin_symbol}` : r.symbol ? " (nợ chung)" : ""}${r.symbol ? ` từ tiền bán${r.symbol === r.margin_symbol ? "" : ` ${r.symbol}`}` : ""}`;
    case "margin_interest":
      return `Lãi vay Margin ${fmtRate(ratePct)}/năm${r.days > 1 ? `, ${fmtInt(r.days)} ngày từ ${fmtDate(r.since).slice(0, 5)} tới ${fmtDate(r.at).slice(0, 5)}` : ""}`;
    default: return LEDGER[r.kind] ?? r.kind;
  }
}

function Statement({ rows, ratePct }: { rows: PaperStatementRow[]; ratePct: number }) {
  return (
    <>
    <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 md:hidden">
      {rows.map((r, i) => (
        <li key={`${r.at}-${r.kind}-${r.balance}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-3 text-sm">
          <span className="min-w-0">{entry(r, ratePct)}</span>
          <span className={cx("text-right font-mono whitespace-nowrap tabular-nums", pnlTone(r.amount))}>{fmtMoney(r.amount, true)}</span>
          <span className="text-xs text-muted tabular-nums">{fmtDateTime(r.at)}</span>
          <span className="text-right text-xs whitespace-nowrap text-muted tabular-nums">còn {fmtMoney(r.balance)}</span>
        </li>
      ))}
    </ul>
    <div className={cx(T_WRAP, "max-md:hidden")}>
      <table className={cx(T_TABLE, "min-w-[680px]")}>
        <caption className="sr-only">Sổ cái tiền theo ngày</caption>
        <thead>
          <tr className={T_HEAD}>
            <th className={cx(TH, "pl-3")}>Giờ</th><th className={TH}>Nội dung</th><th className={TH_NUM}>Phí, thuế</th><th className={TH_NUM}>Tiền vào, ra</th><th className={cx(TH_NUM, "last:pr-3")}>Số dư sau</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <Fragment key={`${r.at}-${r.kind}-${r.balance}-${i}`}>
              {(i === 0 || rows[i - 1].at.slice(0, 10) !== r.at.slice(0, 10)) && (
                <tr><th scope="colgroup" colSpan={5} className="bg-sunken px-3 py-1.5 text-left text-[13px] font-semibold tabular-nums">{fmtDate(r.at)}</th></tr>
              )}
              <tr className="border-b border-line last:border-b-0">
                <td className={cx(TD_MUTED, "pl-3 tabular-nums")}>{r.at.slice(11, 16)}</td>
                <td className={TD}>{entry(r, ratePct)}</td>
                <td className={cx(TD_NUM, "text-muted")}>{r.costs ? fmtMoney(r.costs) : "—"}</td>
                <td className={cx(TD_NUM, pnlTone(r.amount))}>{fmtMoney(r.amount, true)}</td>
                <td className={cx(TD_NUM, "last:pr-3")}>{fmtMoney(r.balance)}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** "1–10 / 83" và nút Trước, Sau; một trang thì chỉ có số đếm. */
function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
  if (total === 0) return null;
  const btn = "h-8 max-sm:h-10 cursor-pointer rounded-lg border border-line-strong px-3 text-[13px] text-fg-2 transition-colors hover:border-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex min-h-8 items-center justify-between gap-3 border-t border-line pt-3 text-xs text-muted">
      <span className="tabular-nums">{fmtInt(page * PAGE_SIZE + 1)}–{fmtInt(Math.min(total, (page + 1) * PAGE_SIZE))} / {fmtInt(total)}</span>
      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-2">
          <button type="button" className={btn} disabled={page === 0} onClick={() => onPage(page - 1)}>Trước</button>
          <button type="button" className={btn} disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Sau</button>
        </nav>
      )}
    </div>
  );
}
