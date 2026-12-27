"use client";

// Ngăn "Cách tính" của một dòng trong bảng Dòng tiền từng năm (docs/dividend-deposit.md#ngăn-cách-tính): từng đợt cổ tức tiền mặt (số cổ
// phiếu × cổ tức mỗi cổ phiếu, trừ thuế), cổ phiếu được chia, số cổ phiếu tăng ra sao, tiền lãi của sổ. Các bước do máy chủ trả
// (`periods[].moves`), ở đây chỉ nhân với số vốn đang nhập (`periodSteps`) nên cộng lại đúng bằng số ở bảng.
import type { ReactNode } from "react";
import { Drawer } from "@/components/macro/world/Drawer";
import { cx } from "@/components/ui/Card";
import { periodSteps, type DividendCompare } from "@/lib/dividends";
import { fmtDate, fmtGrowth, fmtMoney, fmtNum2, fmtNum3, fmtPnl, fmtRate, fmtRate3 } from "@/lib/format";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";

const cp = (n: number) => `${fmtNum2(n)}\u00a0cp`;

/** Một phép tính: bên trái là cách tính, bên phải là kết quả */
function Line({ children, value, note, tone, strong = false }: { children: ReactNode; value: string; note?: ReactNode; tone?: string; strong?: boolean }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-4", strong && "border-t border-line pt-2 font-semibold text-fg")}>
      <dt className="min-w-0">{children}{note && <span className="block text-[13px] font-normal text-muted">{note}</span>}</dt>
      <dd className={cx("m-0 text-right font-semibold whitespace-nowrap", tone ?? "text-fg")}>{value}</dd>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="m-0 text-[15px] font-semibold text-fg">{title}</h3>
      <div className="mt-2 flex flex-col gap-2 text-sm text-fg-2">{children}</div>
    </section>
  );
}

export function PeriodDrawer({ view, capital, index, onIndex }: { view: DividendCompare; capital: number; index: number; onIndex: (index: number | null) => void }) {
  const s = periodSteps(view, index, capital), p = view.periods[index], last = view.periods.length - 1;
  const fee = fmtNum3(view.fee_pct), stock = s.moves.filter((m) => m.kind === "stock");
  const figure = (name: string, value: string, tone: string) => (
    <div className="min-w-0"><dt className="text-[13px] text-muted">{name}</dt><dd className={cx("m-0 text-base font-semibold whitespace-nowrap", tone)}>{value}</dd></div>
  );
  return (
    <Drawer open title={`${view.symbol}, kỳ kết thúc ${fmtDate(s.to)}`} subtitle={`${fmtDate(s.from)} – ${fmtDate(s.to)} · Vốn ban đầu ${fmtMoney(capital)}`} onClose={() => onIndex(null)}
      nav={{ index: index + 1, count: last + 1, onPrev: index > 0 ? () => onIndex(index - 1) : null, onNext: index < last ? () => onIndex(index + 1) : null }}
      head={(
        <dl className={cx("m-0 grid grid-cols-3 gap-3 tabular-nums max-sm:flex max-sm:flex-wrap max-sm:gap-x-6", WORKSPACE_FONT_CLASS)}>
          {figure("Cổ tức tiền mặt", fmtMoney(s.dividend), "text-dividend-stock")}
          {figure("Lãi tiết kiệm", fmtMoney(s.interest), "text-dividend-bank")}
          {figure("Cổ tức trừ lãi", fmtPnl(s.gap), s.gap > 0 ? "text-pos" : s.gap < 0 ? "text-neg" : "text-ref")}
        </dl>
      )}>
      {/* nhận focus để PageDown, End cuộn được bằng bàn phím: ↑ ↓ đã dùng để chuyển kỳ */}
      <div role="group" aria-label="Các phép tính" tabIndex={0} className={cx("flex flex-col gap-6 rounded tabular-nums focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dividend-stock", WORKSPACE_FONT_CLASS)}>
        <Block title="Cổ tức tiền mặt">
          {s.cash.length === 0 && <p className="m-0">Kỳ này {view.symbol} không chốt đợt cổ tức tiền mặt nào.</p>}
          {s.cash.map((c) => (
            <dl key={c.day} className="m-0 grid gap-2 rounded-[10px] bg-sunken px-3.5 py-3">
              <Line value={fmtMoney(c.gross)} note={`Ngày không hưởng quyền ${fmtDate(c.day)}, ${c.waiting ? "chờ trả" : "trả"} ngày ${fmtDate(c.pay_day)}`}>
                {cp(c.held)} × {fmtMoney(c.per_share)}/cp
              </Line>
              {view.tax && <Line value={fmtPnl(-c.tax)}>Thuế cổ tức {fmtRate(view.tax_pct)}</Line>}
              {view.tax && <Line value={fmtMoney(c.net)} tone="text-dividend-stock" strong>{c.waiting ? "Sẽ nhận" : "Thực nhận"}</Line>}
            </dl>
          ))}
          {s.cash.length > 1 && <dl className="m-0 px-3.5"><Line value={fmtMoney(s.dividend)} tone="text-dividend-stock" strong>Cộng {s.cash.length} đợt</Line></dl>}
        </Block>

        <Block title="Cổ tức cổ phiếu">
          {stock.length === 0 && <p className="m-0">Kỳ này {view.symbol} không chia cổ phiếu.</p>}
          {stock.length > 0 && (
            <dl className="m-0 grid gap-2 rounded-[10px] bg-sunken px-3.5 py-3">
              {stock.map((m) => <Line key={m.day} value={`+${cp(m.shares)}`} tone="text-dividend-stock" note={`Ngày không hưởng quyền ${fmtDate(m.day)}`}>{cp(m.held)} × {fmtRate(m.ratio_pct)}</Line>)}
              {stock.length > 1 && <Line value={fmtGrowth(p.stock_pct)} tone="text-dividend-stock" strong>Cộng dồn cả kỳ</Line>}
            </dl>
          )}
        </Block>

        <Block title="Số cổ phiếu trong kỳ">
          <dl className="m-0 grid gap-2 rounded-[10px] bg-sunken px-3.5 py-3">
            {index > 0 && <Line value={cp(s.start)}>Đầu kỳ</Line>}
            {s.moves.map((m) => m.kind === "buy" ? (
              <Line key="buy" value={cp(m.shares)} note={`${fmtMoney(capital)} ÷ (giá ${fmtMoney(m.price)} + phí mua ${fee}%)`}>Mua ngày {fmtDate(m.day)}</Line>
            ) : m.kind === "stock" ? (
              <Line key={`s${m.day}`} value={`+${cp(m.shares)}`}>Cổ tức cổ phiếu {fmtDate(m.day)}</Line>
            ) : m.kind === "rights" ? (
              <Line key={`r${m.day}`} value={`+${cp(m.shares)}`} note={`${cp(m.held)} × ${fmtRate(m.ratio_pct)} × (giá tham chiếu ${fmtMoney(m.reference)} − giá mua theo quyền ${fmtMoney(m.price)}) ÷ ${fmtMoney(m.reference)}`}>Bán quyền mua, mua lại cổ phiếu {fmtDate(m.day)}</Line>
            ) : (
              <Line key={`i${m.day}${m.ex_day}`} value={`+${cp(m.shares)}`} note={`${fmtMoney(m.amount)} ÷ (giá ${fmtMoney(m.price)} + phí mua ${fee}%)${m.ex_day <= s.from ? `. Cổ tức chốt từ kỳ trước, ${fmtDate(m.ex_day)}` : ""}`}>Mua thêm bằng cổ tức {fmtDate(m.day)}</Line>
            ))}
            <Line value={cp(s.end)} strong>Cuối kỳ</Line>
          </dl>
          {!view.reinvest && <p className="m-0 text-[13px] text-muted">Đang tắt Tái đầu tư nên cổ tức tiền mặt được giữ lại, không mua thêm cổ phiếu.</p>}
        </Block>

        <Block title="Lãi tiết kiệm">
          <dl className="m-0 grid gap-2 rounded-[10px] bg-sunken px-3.5 py-3">
            <Line value={fmtMoney(s.interest)} tone="text-dividend-bank"
              note={`${index > 0 && view.reinvest ? "Gốc gồm lãi các kỳ trước. " : ""}${view.fixed_rate_pct == null ? "Lãi suất Big4" : "Lãi suất cố định"}, chốt lúc mở sổ ${fmtDate(s.from)}${p.estimated ? ", tạm lấy mức cuối năm 2016" : ""}`}>
              {fmtMoney(s.principal)} × {fmtRate3(p.rate_pct)}
            </Line>
          </dl>
        </Block>

        <p className="m-0 text-[13px] text-muted">Số cổ phiếu hiện hai số lẻ nên nhân tay có thể lệch chút ít. Mô phỏng cho mua cổ phiếu lẻ.</p>
      </div>
    </Drawer>
  );
}
