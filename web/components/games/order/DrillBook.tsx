// Sổ lệnh 3 bước giá của tình huống (Bản Lĩnh Vào Lệnh, #103), cùng cách đọc khung Bước giá của Đầu tư giả lập: dư mua
// bên trái, dư bán bên phải, màu giá theo tham chiếu (tăng, giảm, đứng giá, trần, sàn), thanh nền theo khối lượng để thấy
// ngay bên nào dày. Bấm một mức giá thì điền vào ô Giá (`onPick`), như bấm giá ở khung Bước giá.
"use client";

import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtInt, fmtVolume } from "@/lib/format";
import type { DrillBrief, DrillLevel } from "@/lib/games/order";

function tone(p: number, b: DrillBrief) {
  if (p >= b.ceiling) return "text-ceiling";
  if (p <= b.floor) return "text-floor";
  if (p > b.ref) return "text-pos";
  return p < b.ref ? "text-neg" : "text-ref";
}

export function DrillBook({ brief, onPick, disabled }: { brief: DrillBrief; onPick: (price: number) => void; disabled?: boolean }) {
  const { bids, asks } = brief.book;
  const max = Math.max(1, ...bids.map((l) => l.qty), ...asks.map((l) => l.qty));
  const sum = (ls: DrillLevel[]) => ls.reduce((s, l) => s + l.qty, 0);
  const rows = [0, 1, 2];
  const cell = (l: DrillLevel | undefined, side: "bid" | "ask") => {
    if (!l) return <td colSpan={2} className="px-2 py-1.5 text-center text-faint">—</td>;
    const bar = (
      <span aria-hidden className={cx("absolute inset-y-0.5 rounded-sm", side === "bid" ? "right-0 bg-pos/15" : "left-0 bg-neg/15")}
        style={{ width: `${Math.max(4, (l.qty / max) * 100)}%` }} />
    );
    const price = (
      <button type="button" disabled={disabled} onClick={() => onPick(l.price)} aria-label={`Điền giá ${fmtBoardPrice(l.price)}`}
        className={cx("relative cursor-pointer rounded px-1 font-mono font-semibold tabular-nums hover:bg-raised disabled:cursor-default disabled:hover:bg-transparent", tone(l.price, brief))}>
        {fmtBoardPrice(l.price)}
      </button>
    );
    const qty = <span className="relative font-mono text-fg-2 tabular-nums" title={`${fmtInt(l.qty)} cổ phiếu`}>{fmtVolume(l.qty)}</span>;
    return side === "bid"
      ? <><td className="relative px-2 py-1.5 text-right">{bar}{qty}</td><td className="px-1 py-1.5 text-right">{price}</td></>
      : <><td className="px-1 py-1.5 text-left">{price}</td><td className="relative px-2 py-1.5 text-left">{bar}{qty}</td></>;
  };
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-sunken">
      <table className="w-full table-fixed border-collapse text-[13px] tabular-nums">
        <caption className="sr-only">Sổ lệnh 3 bước giá của {brief.symbol}</caption>
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            <th scope="col" className="px-2 py-1.5 text-right font-medium">KL mua</th>
            <th scope="col" className="px-1 py-1.5 text-right font-medium">Giá mua</th>
            <th scope="col" className="px-1 py-1.5 text-left font-medium">Giá bán</th>
            <th scope="col" className="px-2 py-1.5 text-left font-medium">KL bán</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i} className="border-b border-line/60 last:border-b-0">
              {cell(bids[i], "bid")}
              {cell(asks[i], "ask")}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line text-xs text-muted">
            <td colSpan={2} className="px-2 py-1.5 text-right">Tổng dư mua <b className="font-mono text-fg-2">{fmtInt(sum(bids))}</b></td>
            <td colSpan={2} className="px-2 py-1.5 text-left">Tổng dư bán <b className="font-mono text-fg-2">{fmtInt(sum(asks))}</b></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
