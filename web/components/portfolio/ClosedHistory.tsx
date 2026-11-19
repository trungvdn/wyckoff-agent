"use client";

// Chốt lãi, chốt lỗ ở Nắm giữ (#61): nút chốt cho mã đang giữ và thẻ Đã chốt (lịch sử chốt). Lịch sử dùng chung cách so
// sánh với trang Giả lập mua bán: so với giữ tiếp ở 5/20/60 phiên và hiện tại, so với bán ngay khi quy tắc đạt.
// Mọi con số lấy từ API; giao diện chỉ định dạng. Chỉ mô tả, không phải khuyến nghị mua bán.
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ExportLink,
  GroupTotal,
  ManualSell,
  RuleChips,
  SELL_FIELD,
  SIDE_TEXT,
  SORTS,
  SaleBlock,
  SoldComparison,
  browserPref,
  rulesOf,
  signColor,
  sortRows,
  type Sort,
} from "@/components/forward/ForwardTestView";
import { DisciplineCard } from "@/components/forward/DisciplineCard";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { parseQuantity } from "@/components/portfolio/HoldingDialog";
import { ApiError, EXPORT_HREF, closeHolding, reopenClosed, setClosedNote } from "@/lib/api";
import { fmtDate, fmtInt, fmtMillion, fmtPct2, fmtPrice } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { ClosedHoldings, ForwardRow, HoldingOk } from "@/lib/types";

export type CloseSide = "profit" | "loss";

/** Icon mũi tên lên (chốt lãi) hoặc xuống (chốt lỗ), cùng nét với các icon khác của trang. */
function SideIcon({ side }: { side: CloseSide }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {side === "profit" ? (
        <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>
      ) : (
        <><path d="M3 7l6 6 4-4 8 8" /><path d="M15 17h6v-6" /></>
      )}
    </svg>
  );
}

/** Hai nút Chốt lãi / Chốt lỗ đặt cạnh ô Quy tắc của một mã đang giữ; bấm thì mở hộp thoại chốt. */
export function CloseButtons({ symbol, onPick }: { symbol: string; onPick: (side: CloseSide) => void }) {
  return (
    <span className="flex flex-none items-center gap-1.5">
      {(["profit", "loss"] as const).map((side) => (
        <button
          key={side}
          type="button"
          onClick={() => onPick(side)}
          aria-label={`${SIDE_TEXT[side]} ${symbol}`}
          title={`${SIDE_TEXT[side]} ${symbol}: ghi lệnh đã bán, mã chuyển sang thẻ Đã chốt`}
          className={cx(
            "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-[13px] whitespace-nowrap transition-colors hover:border-muted",
            side === "profit" ? "text-pos" : "text-neg",
          )}
        >
          <SideIcon side={side} />
          {SIDE_TEXT[side]}
        </button>
      ))}
    </span>
  );
}

/** Hộp thoại chốt toàn bộ số lượng một mã: ngày bán, giá bán; xong thì mã rời Nắm giữ và vào thẻ Đã chốt. */
export function CloseDialog({ row, side, onClose, onDone }: { row: HoldingOk; side: CloseSide; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [qtyText, setQtyText] = useState(fmtInt(row.quantity));
  const qty = parseQuantity(qtyText);
  const valid = qty !== null && qty <= row.quantity;
  const all = valid && qty === row.quantity;
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={`${SIDE_TEXT[side]} ${row.symbol}`}
      onClose={onClose}
      className="m-auto w-[480px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3">
        <ManualSell
          title={`${SIDE_TEXT[side]} ${row.symbol} · đang giữ ${fmtInt(row.quantity)} cp, giá vốn ${fmtPrice(row.cost)}`}
          buyDate={row.bought_on}
          asOf={row.as_of}
          close={row.price}
          side={side}
          submit={(d, p, n) => {
            if (!valid) return Promise.reject(new ApiError(`Số lượng bán từ 1 tới ${fmtInt(row.quantity)} cp.`, 422));
            return closeHolding(row.symbol, side, d, p, all ? null : qty, n);
          }}
          onCancel={() => ref.current?.close()}
          onDone={onDone}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="close-qty" className="text-[13px] text-muted">Số lượng bán (cp)</label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40 flex-none">
              <input
                id="close-qty"
                value={qtyText}
                onChange={(e) => setQtyText(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={!valid}
                className={cx(SELL_FIELD, !valid && "border-neg!")}
              />
              </div>
              <Button variant="ghost" onClick={() => setQtyText(fmtInt(Math.max(1, Math.floor(row.quantity / 2))))} className="h-11 px-3 text-[13px]">
                Một nửa
              </Button>
              <Button variant="ghost" onClick={() => setQtyText(fmtInt(row.quantity))} className="h-11 px-3 text-[13px]">
                Toàn bộ
              </Button>
            </div>
            <p className={cx("m-0 text-xs", valid ? "text-faint" : "text-neg")}>
              {!valid
                ? `Nhập số nguyên từ 1 tới ${fmtInt(row.quantity)} cp.`
                : all
                  ? "Bán toàn bộ: mã rời Nắm giữ, thôi cảnh báo; quy tắc của mã được lưu kèm để Bỏ lệnh chốt trả về như cũ."
                  : `Còn lại sau khi bán: ${fmtInt(row.quantity - qty)} cp, giá vốn giữ ${fmtPrice(row.cost)}; quy tắc và cảnh báo giữ nguyên.`}
            </p>
          </div>
        </ManualSell>
        <p className="m-0 text-xs text-faint">Lệnh chốt chuyển sang thẻ Đã chốt để so với giữ tiếp và với bán theo quy tắc.</p>
      </div>
    </dialog>
  );
}

function ClosedCard({ row, onChanged }: { row: ForwardRow; onChanged: () => void }) {
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function undo() {
    setUndoing(true);
    setError(null);
    try {
      await reopenClosed(row.id);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không bỏ được lệnh chốt. Thử lại sau.");
    } finally {
      setUndoing(false);
    }
  }

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <Link href={symbolHref(row.symbol)} className="font-mono text-base font-semibold hover:text-pos-hover">{row.symbol}</Link>
            <span className="rounded bg-raised px-1.5 py-0.5 text-2xs whitespace-nowrap text-event">
              {row.sale ? `Đã ${SIDE_TEXT[row.sale.side].toLowerCase()}` : "Không tải được dữ liệu"}
            </span>
            {row.partial && (
              <span className="rounded bg-raised px-1.5 py-0.5 text-2xs whitespace-nowrap text-fg-2">
                Một phần {fmtInt(row.partial.sold)}/{fmtInt(row.partial.before)} cp
              </span>
            )}
          </span>
          <span className="text-xs text-faint">
            {fmtInt(row.quantity)} cp · mua {fmtDate(row.buy_date)} giá {fmtPrice(row.buy_price)} · giá vốn {fmtMillion(row.cost_value)}
          </span>
        </div>
        {row.pl != null && (
          <div className="text-right font-mono tabular-nums">
            <div className={cx("text-[15px] font-semibold", signColor(row.pl))}>{fmtMillion(row.pl, true)}</div>
            <div className={cx("text-xs", signColor(row.pl_pct))}>{fmtPct2(row.pl_pct)}</div>
          </div>
        )}
      </div>
      {row.status === "error" && (
        <>
          <p className="m-0 text-event">Không tải được dữ liệu: {row.error}</p>
          <div>
            <Button variant="ghost" disabled={undoing} onClick={() => void undo()}>{undoing ? "Đang bỏ…" : "Bỏ lệnh chốt"}</Button>
          </div>
        </>
      )}
      {row.rules.length > 0 && <RuleChips row={row} />}
      <SaleBlock row={row} undoing={undoing} onUndo={() => void undo()} saveNote={(n) => setClosedNote(row.id, n)} onChanged={onChanged} />
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </article>
  );
}

// Lọc và sắp xếp nhớ ở trình duyệt này, khóa riêng với trang Giả lập mua bán
const sortPref = browserPref<Sort>("wyckoff.portfolio-closed.sort", "added", (v) => SORTS.some((o) => o.key === v));
const queryPref = browserPref<string>("wyckoff.portfolio-closed.symbol", "", (v) => /^[A-Z0-9]{0,10}$/.test(v));
const rulePref = browserPref<string>("wyckoff.portfolio-closed.rule", "", (v) => v.length <= 200);

/** Thẻ Đã chốt của Nắm giữ: tổng lợi nhuận sau chi phí, so với giữ tiếp và với bán theo quy tắc, từng lệnh chốt. */
export function ClosedHistory({ data, onChanged }: { data: ClosedHoldings | null; onChanged: () => void }) {
  const sort = useSyncExternalStore(sortPref.subscribe, sortPref.read, sortPref.server);
  const query = useSyncExternalStore(queryPref.subscribe, queryPref.read, queryPref.server);
  const chosenRule = useSyncExternalStore(rulePref.subscribe, rulePref.read, rulePref.server);
  if (!data) return <p role="alert" className="m-0 py-6 text-center text-event">Không tải được lịch sử chốt. Tải lại trang để thử lại.</p>;
  if (data.rows.length === 0) {
    return (
      <p className="m-0 py-6 text-center text-muted">
        Chưa có lệnh chốt nào. Bấm Chốt lãi hoặc Chốt lỗ ở mã đang giữ để ghi lại lệnh đã bán và so với giữ tiếp.
      </p>
    );
  }
  const q = query.trim().toUpperCase();
  const ruleOptions = [...new Set(data.rows.flatMap((r) => rulesOf(r)))].sort((a, b) => a.localeCompare(b, "vi"));
  const rule = ruleOptions.includes(chosenRule) ? chosenRule : "";
  const shown = sortRows(data.rows.filter((r) => (!q || r.symbol.includes(q)) && (!rule || rulesOf(r).includes(rule))), sort);
  const filtering = !!q || !!rule;
  const total = data.summary.groups.sold;

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex justify-end">
        <ExportLink href={EXPORT_HREF.closed} label="Xuất lịch sử chốt" title="Tải mọi lệnh chốt kèm ghi chú, dạng CSV" />
      </div>
      {total.cost > 0 && <GroupTotal t={total} sold />}
      <DisciplineCard d={data.summary.discipline} />
      {data.summary.sold > 0 && (
        <Card labelledBy="closed-cmp">
          <h2 id="closed-cmp" className="m-0 text-sm font-semibold">So với giữ tiếp và với bán theo quy tắc</h2>
          <SoldComparison s={data.summary} />
          <p className="m-0 text-xs text-faint">
            Cả hai nhánh đều trừ chi phí khứ hồi {fmtPct2(data.cost_pct).replace("+", "")}. Chỉ quy tắc theo giá (lãi, lỗ, đường trung bình,
            khối lượng) so được với bán theo quy tắc. Đây là mô tả kết quả, không phải khuyến nghị mua bán.
          </p>
        </Card>
      )}
      {(data.rows.length > 1 || filtering) && (
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {filtering && (
            <span className="mr-auto flex items-center gap-2 text-[13px] text-muted">
              Đang lọc {fmtInt(shown.length)}/{fmtInt(data.rows.length)} lệnh
              <Button
                variant="ghost"
                onClick={() => {
                  queryPref.write("");
                  rulePref.write("");
                }}
                className="h-8 px-2.5 text-[13px]"
              >
                Xóa bộ lọc
              </Button>
            </span>
          )}
          <label className="flex items-center gap-2 text-[13px] text-muted">
            Mã
            <input
              value={query}
              onChange={(e) => queryPref.write(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
              type="search"
              placeholder="Lọc theo mã"
              autoComplete="off"
              spellCheck={false}
              maxLength={10}
              className="h-9 w-32 rounded-lg border border-line-strong bg-surface px-2 font-mono text-[13px] text-fg outline-none placeholder:font-sans placeholder:text-faint focus:border-pos"
            />
          </label>
          {ruleOptions.length > 0 && (
            <label className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
              Quy tắc
              <select
                value={rule}
                onChange={(e) => rulePref.write(e.target.value)}
                className="h-9 max-w-[260px] min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-pos"
              >
                <option value="">Tất cả quy tắc</option>
                {ruleOptions.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          )}
          <label className="flex items-center gap-2 text-[13px] text-muted">
            Sắp xếp
            <select
              value={sort}
              onChange={(e) => sortPref.write(e.target.value as Sort)}
              className="h-9 rounded-lg border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-pos"
            >
              {SORTS.map((o) => <option key={o.key} value={o.key}>{o.key === "added" ? "Mới chốt trước" : o.label}</option>)}
            </select>
          </label>
        </div>
      )}
      {shown.length === 0 ? (
        <p className="m-0 py-6 text-center text-muted">Không có lệnh chốt nào khớp bộ lọc.</p>
      ) : (
        shown.map((r) => <ClosedCard key={r.id} row={r} onChanged={onChanged} />)
      )}
      <p className="m-0 text-xs text-faint">
        Bỏ lệnh chốt trả mã về Nắm giữ cùng số lượng, giá vốn, quy tắc và bộ quy tắc như trước khi chốt; lệnh bán một phần thì
        cộng lại số lượng vào mã đang giữ (giá vốn bình quân). Lịch sử chốt là dữ liệu riêng
        của tài khoản, không gửi cho AI hay tin cảnh báo.
      </p>
    </div>
  );
}
