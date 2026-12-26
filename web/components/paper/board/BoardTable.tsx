"use client";

// Hai kiểu bảng của Bảng giá: Tiêu điểm (một dòng đủ ý chính, vừa cạnh ngăn chi tiết) và 3 bước giá (bảng điện đủ cột).
// Bấm dòng thì chọn mã, bấm đúp thì sang Đặt lệnh, bấm ô giá mua bán thì sang Đặt lệnh kèm giá đó.
// Cột ẩn bớt theo bề rộng khung bảng (container query), không theo bề rộng màn hình.
import { Star } from "lucide-react";
import { memo, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardChange, fmtBoardPrice, fmtChangePct, fmtCompactShares, fmtDate, fmtDateShort, fmtInt, fmtNetShares, fmtPctInt } from "@/lib/format";
import type { PaperBoardLevel, PaperBoardRow, PaperPriceState } from "@/lib/types";
import { DASH, FlashCell, useFlash } from "../BoardFlash";
import { shortName, tone, type Send, type Sort, type SortKey } from "./boardModel";
import { Balance, BandTrack, HeldDot, Spark } from "./BoardMarks";

const CELL = "px-1.5 text-right whitespace-nowrap";
const DENSE = "px-[2.5px] text-right whitespace-nowrap";
const EDGE = "border-l border-line";
const MID = "@max-[640px]:hidden";                                             // ẩn trên điện thoại
const SPARK = "@max-[860px]:hidden @max-[640px]:table-cell";
const WIDE = "@max-[960px]:hidden";
const NAME_COL = "@min-[1100px]:w-[22%]";                                     // bảng rộng: phần trống dồn cho tên công ty
const ROOMY = "@max-[800px]:hidden";                                          // còn xem được ở ngăn chi tiết
const HEAD = "sticky z-20 bg-sunken font-medium text-muted";

type Props = {
  rows: PaperBoardRow[]; full: boolean; sort: Sort; onSort: (key: SortKey) => void; selected: string | null;
  watched: ReadonlySet<string>; sparks: Record<string, number[]>; bodyKey: string;
  onSelect: (symbol: string) => void; onSend: Send; onWatch: (symbol: string) => void;
};

export function BoardTable({ rows, full, sort, onSort, selected, watched, sparks, bodyKey, onSelect, onSend, onWatch }: Props) {
  const pad = full ? DENSE : CELL;
  const top = full ? "top-7" : "top-0";
  const sortable = (key: SortKey, label: string, cls?: string, title?: string) => (
    <th key={key} scope="col" title={title} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}
      className={cx(HEAD, top, pad, "h-8 border-b border-line", cls)}>
      <button type="button" onClick={() => onSort(key)}
        className={cx("relative cursor-pointer rounded before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] max-sm:before:-inset-y-3.5 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", sort.key === key && "font-semibold text-fg")}>
        {label}
        {/* Mũi tên nằm ngoài dòng chữ để mép tiêu đề khớp mép số bên dưới */}
        <span aria-hidden="true" className={cx("absolute left-full text-[8px] leading-4", sort.key !== key && "invisible")}>{sort.desc ? "▼" : "▲"}</span>
      </button>
    </th>
  );
  const plain = (label: ReactNode, cls?: string, title?: string) =>
    <th scope="col" title={title} className={cx(HEAD, top, pad, "h-8 border-b border-line", cls)}>{label}</th>;
  const symbolHead = (
    <th scope="col" rowSpan={full ? 2 : 1} aria-sort={sort.key === "symbol" ? (sort.desc ? "descending" : "ascending") : "none"}
      className={cx(HEAD, "top-0 left-0 z-30 h-8 border-b border-line pl-9 text-left", full ? "align-bottom" : NAME_COL)}>
      <button type="button" onClick={() => onSort("symbol")}
        className={cx("cursor-pointer rounded py-1.5 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", sort.key === "symbol" && "font-semibold text-fg")}>
        Mã <span aria-hidden="true" className={cx("text-[8px]", sort.key !== "symbol" && "invisible")}>{sort.desc ? "▼" : "▲"}</span>
      </button>
    </th>
  );
  const group = (label: string, span: number, cls?: string) =>
    <th scope="colgroup" colSpan={span} className={cx(HEAD, "top-0 h-7 text-center font-semibold", cls)}>{label}</th>;
  const levels = (side: "mua" | "bán", order: number[]) => order.flatMap((k, i) => [
    <th key={`p${k}`} scope="col" className={cx(HEAD, top, pad, "h-8 border-b border-line", i === 0 && EDGE)}><span className="sr-only">Giá {side} {k}</span><span aria-hidden="true">Giá {k}</span></th>,
    <th key={`q${k}`} scope="col" className={cx(HEAD, top, pad, "h-8 border-b border-line")}><span className="sr-only">Khối lượng {side} {k}</span><span aria-hidden="true">KL {k}</span></th>,
  ]);
  return (
    <table className={cx("w-full border-separate border-spacing-0 tabular-nums", full ? "text-xs" : "text-[13px]")}>
      <thead className="text-xs">
        {full && (
          <tr>
            {symbolHead}
            {group("Biên độ", 3)}
            {group("Bên mua", 6, EDGE)}
            {group("Khớp lệnh", 4, cx(EDGE, "text-fg"))}
            {group("Bên bán", 6, EDGE)}
            {group("Trong phiên và nước ngoài", 6, EDGE)}
          </tr>
        )}
        <tr>
          {full ? (
            <>
              {plain("Trần")}{plain("Sàn")}{plain("TC")}
              {levels("mua", [3, 2, 1])}
              {sortable("price", "Giá", EDGE)}{plain("KL")}{plain("+/-")}{sortable("change_pct", "%", "pr-2.5")}
              {levels("bán", [1, 2, 3])}
              {sortable("volume", "Tổng KL", cx(EDGE, "pr-2"))}{plain("Cao")}{plain("Thấp")}{plain("NN mua")}{plain("NN bán")}{plain("Room", "pr-2.5")}
            </>
          ) : (
            <>
              {symbolHead}
              {plain("30 phiên", SPARK)}
              {sortable("price", "Giá", "pr-2.5")}
              {sortable("change_pct", "+/-", "@max-[640px]:pr-4")}
              {plain("Sàn · TC · Trần", cx(MID, "px-2 text-center"), "Vạch vàng là tham chiếu, thanh xám là khoảng thấp – cao trong ngày, vạch đậm là giá khớp")}
              {plain("Mua 1", MID, "Giá và khối lượng chờ mua tốt nhất")}
              {plain("Bán 1", MID, "Giá và khối lượng chờ bán tốt nhất")}
              {plain("Dư mua/bán", WIDE, "Tỷ lệ tổng khối lượng chờ mua và chờ bán ở 3 mức giá")}
              {sortable("volume", "Tổng KL", MID)}
              {sortable("volume_pct", "So TB20", ROOMY, "Tổng khối lượng so với trung bình 20 phiên")}
              {sortable("foreign_net", "NN ròng", cx(ROOMY, "pr-3.5"), "Nước ngoài mua trừ bán trong phiên, cổ phiếu")}
            </>
          )}
        </tr>
      </thead>
      {/* Dựng lại khi đổi nhóm, tài khoản hay kiểu bảng để ô không nháy vì số của nhóm khác */}
      <tbody key={bodyKey} className={full ? undefined : "font-mono"}>
        {rows.map((r) => (
          <Row key={r.symbol} r={r} full={full} spark={sparks[r.symbol]} watched={watched.has(r.symbol)} selected={selected === r.symbol}
            onSelect={onSelect} onSend={onSend} onWatch={onWatch} />
        ))}
      </tbody>
    </table>
  );
}

/** Tên công ty giãn hết phần trống của cột Mã, hết chỗ mới cắt. Chữ đặt absolute để tên dài không đẩy rộng cột. */
const CompanyName = ({ name, className }: { name: string | null; className?: string }) => (
  <span className={cx("relative h-4 flex-1", className)} title={name ?? undefined}>
    <span className="absolute inset-0 truncate text-xs leading-4 text-muted">{shortName(name)}</span>
  </span>
);

/** Một ô giá bấm được: sang Đặt lệnh với giá này. `qty` có thì nằm chung ô (Tiêu điểm). */
const PriceCell = memo(function PriceCell({ price, side, qty, state, symbol, onSend, refPrice, className }: {
  price: number | null; side: "mua" | "bán"; qty?: number | null; state: PaperPriceState | null; symbol: string; onSend: Send; refPrice: number | null; className?: string;
}) {
  const el = useFlash<HTMLTableCellElement>(price, "price", refPrice);
  return (
    <td ref={el} className={className}>
      {price == null ? DASH : (
        <button type="button" onClick={(e) => { e.stopPropagation(); onSend(symbol, undefined, price); }} onDoubleClick={(e) => e.stopPropagation()}
          aria-label={`Bên ${side} ${fmtBoardPrice(price)}${qty == null ? "" : `, khối lượng ${fmtInt(qty)}`}. Đặt lệnh ${symbol} với giá này`} title="Đặt lệnh với giá này"
          className={cx("cursor-pointer rounded-sm py-1.5 hover:underline max-sm:py-3.5 focus-visible:outline-2 focus-visible:outline-pos", tone(state))}>
          {fmtBoardPrice(price)}
          {qty !== undefined && <span className="inline-block min-w-[62px] pl-1.5 text-right text-fg-2">{qty == null ? "-" : fmtInt(qty)}</span>}
        </button>
      )}
    </td>
  );
});

function Level({ x, side, r, onSend, edge }: { side: "mua" | "bán"; x: PaperBoardLevel | undefined; r: PaperBoardRow; onSend: Send; edge?: boolean }) {
  return (
    <>
      <PriceCell side={side} price={x?.price ?? null} state={x?.state ?? null} symbol={r.symbol} onSend={onSend} refPrice={r.ref} className={cx(TD, DENSE, edge && EDGE)} />
      <FlashCell value={x?.qty} text={x?.qty == null ? null : fmtInt(x.qty)} mode="volume" className={cx(TD, DENSE, tone(x?.state))} />
    </>
  );
}

const TD = "h-9 border-b border-b-grid @max-[640px]:h-[50px]";

type RowProps = {
  r: PaperBoardRow; full: boolean; spark: number[] | undefined; watched: boolean; selected: boolean;
  onSelect: (symbol: string) => void; onSend: Send; onWatch: (symbol: string) => void;
};

const Row = memo(function Row({ r, full, spark, watched, selected, onSelect, onSend, onWatch }: RowProps) {
  const cls = tone(r.price_state);
  const priceEl = useFlash<HTMLTableCellElement>(r.price, "price", r.ref);
  const c = full ? DENSE : CELL;
  const net = <FlashCell value={r.foreign_net} text={r.foreign_net == null ? null : fmtNetShares(r.foreign_net)} mode="volume"
    className={cx(TD, c, ROOMY, "pr-3.5", r.foreign_net == null || r.foreign_net === 0 ? "text-fg-2" : r.foreign_net > 0 ? "text-pos" : "text-neg")} />;
  return (
    <tr data-row={r.symbol} onClick={() => onSelect(r.symbol)} onDoubleClick={() => onSend(r.symbol)}
      className={cx("group cursor-pointer transition-colors", selected ? "bg-attn-soft" : "hover:bg-raised")}>
      {/* Cột mã cố định khi cuộn ngang: nền đặc để số bên dưới không nhìn xuyên */}
      <th scope="row" className={cx("sticky left-0 z-10 pr-1 pl-1.5 text-left font-sans font-normal whitespace-nowrap", TD,
        selected ? "bg-attn-soft shadow-[inset_3px_0_0_var(--color-attn)]" : "bg-surface group-hover:bg-raised")}>
        <span className="flex items-center gap-1.5">
          <button type="button" onClick={(e) => { e.stopPropagation(); onWatch(r.symbol); }} onDoubleClick={(e) => e.stopPropagation()} aria-pressed={watched}
            aria-label={`${watched ? "Bỏ theo dõi" : "Theo dõi"} ${r.symbol}`} title={watched ? "Bỏ theo dõi" : "Thêm vào Theo dõi"}
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-faint hover:text-ref focus-visible:outline-2 focus-visible:outline-pos @max-[640px]:size-10">
            <Star aria-hidden="true" className={cx("size-3.5", watched && "fill-current text-ref")} />
          </button>
          <button type="button" data-row-symbol={r.symbol} aria-pressed={selected} title={r.name ?? undefined}
            className={cx("w-10 shrink-0 cursor-pointer rounded text-left text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-pos @max-[640px]:text-sm", cls)}>
            {r.symbol}
          </button>
          {r.stale ? (
            <span className="text-xs text-sev-warn" title={`Chưa có giá phiên mới, đang hiện phiên ${fmtDate(r.session)}`}><span className="sr-only">Giá phiên trước, ngày </span>{fmtDateShort(r.session)}</span>
          ) : full ? r.held && <HeldDot /> : (
            <>
              {/* Dòng không giữ vẫn chừa chỗ của chấm để tên các dòng thẳng hàng */}
              {r.held ? <HeldDot /> : <span aria-hidden="true" className="size-1.5 shrink-0" />}
              <CompanyName name={r.name} className={cx("min-w-[64px]", WIDE)} />
            </>
          )}
        </span>
      </th>
      {full ? (
        <>
          <td className={cx(TD, c, "text-ceiling")}>{fmtBoardPrice(r.ceiling)}</td>
          <td className={cx(TD, c, "text-floor")}>{fmtBoardPrice(r.floor)}</td>
          <td className={cx(TD, c, "text-ref")}>{fmtBoardPrice(r.ref)}</td>
          <Level side="mua" x={r.bid[2]} r={r} onSend={onSend} edge /><Level side="mua" x={r.bid[1]} r={r} onSend={onSend} /><Level side="mua" x={r.bid[0]} r={r} onSend={onSend} />
          <td ref={priceEl} className={cx(TD, c, EDGE, "bg-board-match font-semibold", cls)}>{fmtBoardPrice(r.price)}</td>
          <FlashCell value={r.last_qty} text={r.last_qty == null ? null : fmtInt(r.last_qty)} mode="volume" className={cx(TD, c, "bg-board-match", cls)} />
          <td className={cx(TD, c, "bg-board-match", cls)}>{fmtBoardChange(r.change)}</td>
          <td className={cx(TD, c, "bg-board-match pr-2", cls)}>{fmtChangePct(r.change_pct)}</td>
          <Level side="bán" x={r.offer[0]} r={r} onSend={onSend} edge /><Level side="bán" x={r.offer[1]} r={r} onSend={onSend} /><Level side="bán" x={r.offer[2]} r={r} onSend={onSend} />
          <FlashCell value={r.volume} text={fmtInt(r.volume)} mode="volume" className={cx(TD, c, EDGE, "pr-2.5 text-fg-2")} />
          <FlashCell value={r.high} text={fmtBoardPrice(r.high)} mode="price" refPrice={r.ref} className={cx(TD, c, tone(r.high_state))} />
          <FlashCell value={r.low} text={fmtBoardPrice(r.low)} mode="price" refPrice={r.ref} className={cx(TD, c, tone(r.low_state))} />
          <FlashCell value={r.foreign?.buy} text={r.foreign?.buy == null ? null : fmtCompactShares(r.foreign.buy)} mode="volume" className={cx(TD, c, "text-fg-2")} />
          <FlashCell value={r.foreign?.sell} text={r.foreign?.sell == null ? null : fmtCompactShares(r.foreign.sell)} mode="volume" className={cx(TD, c, "text-fg-2")} />
          <td className={cx(TD, c, "pr-2.5 text-fg-2")}>{r.foreign?.room == null ? DASH : fmtCompactShares(r.foreign.room)}</td>
        </>
      ) : (
        <>
          <td className={cx(TD, c, SPARK, r.stale && "opacity-50")}><Spark v={spark} /></td>
          <td ref={priceEl} className={cx(TD, c, "pr-2.5 text-sm font-semibold", cls)}>{fmtBoardPrice(r.price)}</td>
          <td className={cx(TD, c, "@max-[640px]:pr-4", cls)} title={r.change == null ? undefined : fmtBoardChange(r.change)}>{fmtChangePct(r.change_pct)}</td>
          <td className={cx(TD, MID, "min-w-[104px] px-2")}><BandTrack r={r} className={r.stale ? "opacity-50" : undefined} /></td>
          <PriceCell side="mua" price={r.bid[0]?.price ?? null} qty={r.bid[0]?.qty ?? null} state={r.bid[0]?.state ?? null} symbol={r.symbol} onSend={onSend} refPrice={r.ref} className={cx(TD, c, MID)} />
          <PriceCell side="bán" price={r.offer[0]?.price ?? null} qty={r.offer[0]?.qty ?? null} state={r.offer[0]?.state ?? null} symbol={r.symbol} onSend={onSend} refPrice={r.ref} className={cx(TD, c, MID)} />
          <td className={cx(TD, c, WIDE)}><Balance bid={r.bid_total} offer={r.offer_total} /></td>
          <FlashCell value={r.volume} text={fmtInt(r.volume)} mode="volume" className={cx(TD, c, MID, "text-fg-2")} />
          <td className={cx(TD, c, ROOMY, (r.volume_pct ?? 0) > 100 ? "font-medium text-fg" : "text-muted")}>{r.volume_pct == null ? DASH : fmtPctInt(r.volume_pct)}</td>
          {net}
        </>
      )}
    </tr>
  );
}, (a, b) => a.full === b.full && a.spark === b.spark && a.watched === b.watched && a.selected === b.selected && a.onSelect === b.onSelect
  && a.onSend === b.onSend && a.onWatch === b.onWatch && JSON.stringify(a.r) === JSON.stringify(b.r));
