"use client";

// Khối ngoại toàn HOSE (#11, `/api/market/foreign`): tiêu đề nói phiên cuối mua ròng hay bán ròng bao nhiêu, bốn số của phiên,
// cột ròng 20 phiên, và 5 mã mua ròng, 5 mã bán ròng nhiều nhất trên cùng một thang. Danh sách xếp theo số tiền đã giao
// dịch, không phải đánh giá mã. Số gồm cả thỏa thuận vì nguồn DNSE chỉ trả tổng của mọi bảng giao dịch.
import type { ReactNode } from "react";
import { NetBars, netBarsTitle } from "@/components/foreign/NetBars";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtCompactVnd, fmtDateShort, fmtInt, fmtNetVnd, fmtVndWords } from "@/lib/format";
import type { MarketForeign } from "@/lib/types";
import { Band } from "./chartKit";
import { PanelEmpty, PanelError, tone } from "./parts";
import { SymbolButton } from "./QuickView";
import type { Load } from "./useMarketData";

const SHOWN = 20;
const sideWord = (net: number) => (net > 0 ? "mua ròng" : "bán ròng");

function Stat({ label, value, className, note }: { label: string; value: string; className?: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 text-xl leading-tight font-semibold whitespace-nowrap tabular-nums", className ?? "text-fg")}>{value}</dd>
      {note && <dd className="m-0 text-xs text-muted tabular-nums">{note}</dd>}
    </div>
  );
}

function TopList({ title, rows, max }: { title: string; rows: MarketForeign["top_buy"]; max: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3 className="m-0 text-[13px] font-medium text-muted">{title}</h3>
      {rows.length ? (
        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map((r) => (
            <li key={r.symbol} title={r.name ?? undefined} className="grid min-h-[34px] grid-cols-[52px_minmax(0,1fr)_92px] items-center gap-2.5 border-t border-line text-sm tabular-nums max-sm:min-h-11">
              <SymbolButton symbol={r.symbol} className="justify-self-start max-sm:min-h-11" />
              <span aria-hidden="true" className="h-2.5">
                <span className={cx("block h-full rounded-r-[4px]", r.net > 0 ? "bg-pos" : "bg-neg")} style={{ width: `${Math.max(1, (Math.abs(r.net) / max) * 100)}%` }} />
              </span>
              <span className={cx("text-right font-medium whitespace-nowrap", tone(r.net))}>{fmtNetVnd(r.net)}</span>
            </li>
          ))}
        </ol>
      ) : <p className="m-0 border-t border-line py-2 text-sm text-muted">Không có mã nào trong phiên này.</p>}
    </div>
  );
}

function LoadingBody() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-[157px] sm:h-[97px]" />
      <div className="grid grid-cols-1 gap-8 wide:grid-cols-[minmax(0,1fr)_450px] wide:gap-11">
        <Skeleton className="h-[286px] sm:h-[408px]" />
        <Skeleton className="h-[525px] sm:h-[196px] wide:h-[408px]" />
      </div>
    </div>
  );
}

export function ForeignFlow({ foreign, tag, onRetry }: { foreign: Load<MarketForeign>; tag: ReactNode; onRetry: () => void }) {
  const d = foreign.data;
  const last = d?.last ?? null;
  const shown = d?.sessions.slice(-SHOWN) ?? [];
  const w20 = d?.windows["20"] ?? null;
  const max = Math.max(1, ...[...(d?.top_buy ?? []), ...(d?.top_sell ?? [])].map((r) => Math.abs(r.net)));
  const streak = d?.streak ?? null;
  return (
    <Band id="khoi-ngoai"
      tag={<span className="inline-flex min-h-6 items-center gap-2">{tag}
        <HelpTip icon float term="Phương pháp tính">
          Tổng giá trị nhà đầu tư nước ngoài mua và bán ở mọi cổ phiếu HOSE, theo số cộng dồn cuối phiên của DNSE, chưa gồm chứng chỉ quỹ và chứng quyền.
          Nguồn không tách khớp lệnh với thỏa thuận. Ròng bằng mua trừ bán. Số của phiên có sau 16:30.
          Mua ròng hay bán ròng chỉ mô tả giao dịch đã xảy ra, không cho biết giá sẽ đi hướng nào.
        </HelpTip></span>}
      title={last == null ? "Khối ngoại mua, bán phiên gần nhất ở HOSE" : last.net === 0 ? "Khối ngoại mua và bán bằng nhau ở HOSE" : `Khối ngoại ${sideWord(last.net)} ${fmtVndWords(Math.abs(last.net))} ở HOSE`}
      lead={d && last ? `${fmtInt(d.buyers)} mã được mua ròng, ${fmtInt(d.sellers)} mã bị bán ròng.${streak && streak.sessions > 1 ? ` Đã ${sideWord(last.net)} ${streak.at_least ? "ít nhất " : ""}${fmtInt(streak.sessions)} phiên liên tiếp.` : ""} Gồm cả giao dịch thỏa thuận.`
        : foreign.loading ? "Đang tải số khối ngoại của phiên gần nhất, gồm cả giao dịch thỏa thuận." : undefined}>
      {foreign.error && !d ? <PanelError message={foreign.error} onRetry={onRetry} />
        : foreign.loading && !d ? <LoadingBody />
        : !d || !last ? <PanelEmpty>Chưa có số liệu khối ngoại. Số của mỗi phiên có sau 16:30 các ngày giao dịch.</PanelEmpty> : (
          <div className="flex flex-col gap-6">
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-3.5 sm:grid-cols-4">
              <Stat label="Mua" value={fmtCompactVnd(last.buy)} />
              <Stat label="Bán" value={fmtCompactVnd(last.sell)} />
              <Stat label="Phiên trước" value={fmtNetVnd(d.prev?.net)} className={d.prev ? tone(d.prev.net) : "text-muted"} note={d.prev ? `ròng, ngày ${fmtDateShort(d.prev.day)}` : "chưa có số"} />
              <Stat label="Cộng 20 phiên" value={fmtNetVnd(w20?.net)} className={w20 ? tone(w20.net) : "text-muted"} note={w20 ? "ròng" : d.gap ? `thiếu phiên ${fmtDateShort(d.gap)}` : `mới có ${fmtInt(d.sessions.length)} phiên`} />
            </dl>
            <div className="grid grid-cols-1 items-start gap-8 wide:grid-cols-[minmax(0,1fr)_450px] wide:gap-11">
              <div className="flex min-w-0 flex-col gap-1.5">
                <h3 className="m-0 text-[13px] font-medium text-muted">{netBarsTitle(shown, d.gap)}</h3>
                <NetBars sessions={shown} label="Khối ngoại mua bán ròng ở HOSE theo phiên" className="h-[260px] sm:h-[384px]" />
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-6 sm:max-wide:grid-cols-2 sm:max-wide:gap-10">
                <TopList title="Mua ròng nhiều nhất" rows={d.top_buy} max={max} />
                <TopList title="Bán ròng nhiều nhất" rows={d.top_sell} max={max} />
              </div>
            </div>
            {d.missing > 0 && <p className="m-0 text-xs text-muted">Chưa tải được số của {fmtInt(d.missing)} mã trong phiên này, lần cập nhật sau sẽ bổ sung.</p>}
          </div>
        )}
    </Band>
  );
}
