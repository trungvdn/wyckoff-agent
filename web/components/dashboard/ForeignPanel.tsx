"use client";

// Khối ngoại của một mã ở tab Tổng quan trang cổ phiếu (#11, `/api/stocks/{mã}/foreign`): giá trị ròng 1, 5, 20, 60 phiên, chuỗi
// phiên cùng chiều, cột ròng 20 phiên. Tải ở trình duyệt vì Dashboard không dựng lại khi đổi mã; đổi mã thì hiện khung chờ cùng
// kích thước, không để số của mã cũ dưới tên mã mới. Chỉ mô tả, không vào pha hay độ tin cậy. Chỉ số không có khối ngoại
// nên API trả 404 và thẻ không hiện.
import { useEffect, useState } from "react";
import { NetBars, netBarsTitle } from "@/components/foreign/NetBars";
import { PanelEmpty, PanelError, tone } from "@/components/market/parts";
import { INDEX_NAME } from "@/components/market/trend";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getStockForeign } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtNetVnd, fmtVndWords } from "@/lib/format";
import type { StockForeign } from "@/lib/types";

const SHOWN = 20;

function Stat({ label, net, gap }: { label: string; net: number | null | undefined; gap?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-sunken px-3.5 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 text-lg leading-tight font-semibold whitespace-nowrap tabular-nums", net == null ? "text-muted" : tone(net))}>{fmtNetVnd(net)}</dd>
      {net == null && <dd className="m-0 text-xs text-muted">{gap ? `thiếu phiên ${fmtDateShort(gap)}` : "chưa đủ phiên"}</dd>}
    </div>
  );
}

function summary(d: StockForeign): string {
  const net = d.last?.net ?? 0;
  if (!d.streak) return `Phiên ${fmtDate(d.session_day)} khối ngoại mua và bán bằng nhau, hoặc không giao dịch.`;
  const word = net > 0 ? "Mua ròng" : "Bán ròng";
  return d.streak.sessions > 1
    ? `${word} ${d.streak.at_least ? "ít nhất " : ""}${fmtInt(d.streak.sessions)} phiên liên tiếp, cộng ${fmtVndWords(Math.abs(d.streak.net))}.`
    : `${word} ${fmtVndWords(Math.abs(net))} phiên ${fmtDate(d.session_day)}.`;
}

type State = { symbol: string; data: StockForeign | null; error: string | null; hidden: boolean };

export function ForeignPanel({ symbol }: { symbol: string }) {
  const [state, setState] = useState<State | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isIndex = symbol in INDEX_NAME;
  useEffect(() => {
    if (isIndex) return;
    const ac = new AbortController();
    getStockForeign(symbol, ac.signal).then(
      (data) => setState({ symbol, data, error: null, hidden: false }),
      (err: unknown) => {
        if (ac.signal.aborted) return;
        const hidden = err instanceof ApiError && err.status === 404;
        setState({ symbol, data: null, error: err instanceof Error && err.message ? err.message : "Không tải được dữ liệu.", hidden });
      },
    );
    return () => ac.abort();
  }, [symbol, isIndex, attempt]);

  const cur = state?.symbol === symbol ? state : null;
  if (isIndex || cur?.hidden) return null;
  const d = cur?.data ?? null;
  const shown = d?.sessions.slice(-SHOWN) ?? [];
  return (
    <section aria-labelledby="foreign-h" className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 id="foreign-h" className="m-0 text-base font-semibold text-fg">Khối ngoại</h2>
        <HelpTip icon float term="Phương pháp tính">
          Giá trị nhà đầu tư nước ngoài mua trừ bán, theo số cộng dồn cuối phiên của DNSE, gồm cả giao dịch thỏa thuận. Là số tiền
          của chính phiên đó nên không đổi khi giá quá khứ được điều chỉnh. Chỉ để tham khảo: không tính vào pha, sự kiện hay độ tin cậy Wyckoff.
        </HelpTip>
        {(d ? d.available : !cur?.error) && <p className="m-0 min-h-5 text-sm text-pretty text-fg-2 tabular-nums max-sm:basis-full sm:ml-auto">{d ? summary(d) : ""}</p>}
      </div>
      {cur?.error ? <PanelError message={cur.error} onRetry={() => { setState(null); setAttempt((n) => n + 1); }} />
        : !d ? (
          <div aria-hidden="true" className="grid grid-cols-1 gap-3 wide:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <Skeleton className="h-[193px] wide:h-[222px]" /><Skeleton className="h-[222px]" />
          </div>
        ) : !d.available ? <PanelEmpty compact>Chưa có số liệu khối ngoại của {symbol}. Số của mỗi phiên có sau 16:30 các ngày giao dịch.</PanelEmpty> : (
          <div className="grid grid-cols-1 gap-3 wide:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] wide:gap-5">
            <div className="flex min-w-0 flex-col justify-between gap-3">
              <dl className="m-0 grid grid-cols-2 gap-2">
                <Stat label={`Phiên ${fmtDateShort(d.session_day)}`} net={d.last?.net} />
                <Stat label="Cộng 5 phiên" net={d.windows["5"]?.net} gap={d.gap} />
                <Stat label="Cộng 20 phiên" net={d.windows["20"]?.net} gap={d.gap} />
                <Stat label="Cộng 60 phiên" net={d.windows["60"]?.net} gap={d.gap} />
              </dl>
              <p className="m-0 text-xs text-muted tabular-nums">
                {d.synthetic ? "Số tổng hợp của mã DEMO, không phải giao dịch thật." : `Số liệu có từ ${fmtDate(d.since)}.`}
              </p>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3 className="m-0 text-xs font-medium text-muted">{netBarsTitle(shown, d.gap)}</h3>
              <NetBars sessions={shown} label={`Khối ngoại mua bán ròng ${symbol} theo phiên`} className="h-[200px]" />
            </div>
          </div>
        )}
    </section>
  );
}
