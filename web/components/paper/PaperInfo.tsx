"use client";

// Tab Thông tin ở khung Đặt lệnh của Đầu tư giả lập: tên công ty, sàn, ngành; lưới 2x3 chỉ số; thanh biên độ 52 tuần.
// Mọi con số do API tính (`/api/stocks/{mã}/summary`), giao diện chỉ định dạng; vị trí trên thanh là phép chia để vẽ.
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { getStockSummary } from "@/lib/api";
import { fmtBoardPrice, fmtCompactVnd, fmtDate, fmtDec2, fmtMoney, fmtPct2, fmtVolume } from "@/lib/format";
import type { StockSummary } from "@/lib/types";

/** Kết quả đã tải theo mã: chuyển qua lại giữa các mã không hỏi lại API trong phiên trang. */
const cache = new Map<string, StockSummary>();

const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");

function Metric({ label, help, wrap = false, sub, children }: {
  label: string; help: string; /** hai số trong một ô: xuống dòng thay vì cắt khi khung hẹp */ wrap?: boolean;
  /** dòng nhỏ dưới số chính */ sub?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg bg-sunken px-3 py-2.5">
      <dt className="flex items-center gap-1 text-xs text-muted">
        {label}
        <HelpTip term={label}>{help}</HelpTip>
      </dt>
      <dd className={cx("m-0 font-mono text-base font-semibold text-fg tabular-nums",
        wrap ? "flex flex-wrap items-baseline gap-x-3" : "truncate")}>
        {children}
        {sub && <span className="block truncate text-xs font-normal text-muted">{sub}</span>}
      </dd>
    </div>
  );
}

function RangeBar({ s }: { s: StockSummary }) {
  const span = s.high_52w - s.low_52w;
  const pos = span > 0 ? Math.min(100, Math.max(0, ((s.price - s.low_52w) / span) * 100)) : 50;
  return (
    <section aria-label="Biên độ giá 52 tuần" className="flex flex-col gap-2">
      <div className="flex items-center gap-1 text-xs text-muted">
        Biên độ giá 52 tuần
        <HelpTip term="Biên độ giá 52 tuần">
          Giá thấp nhất và cao nhất trong phiên của 52 tuần gần nhất (giá đã điều chỉnh). Chấm tròn là giá đóng cửa gần nhất.
        </HelpTip>
      </div>
      <div className="relative h-1.5 rounded-full bg-sunken">
        <div className="absolute inset-y-0 left-0 rounded-full bg-line-strong" style={{ width: `${pos}%` }} aria-hidden="true" />
        <span
          role="img"
          aria-label={`Giá hiện tại ${fmtBoardPrice(s.price)}`}
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-fg"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="flex justify-between font-mono text-xs tabular-nums">
        <span><span className="text-faint">Thấp </span><span className="text-fg-2">{fmtBoardPrice(s.low_52w)}</span></span>
        <span className="font-semibold text-fg">{fmtBoardPrice(s.price)}</span>
        <span><span className="text-faint">Cao </span><span className="text-fg-2">{fmtBoardPrice(s.high_52w)}</span></span>
      </div>
    </section>
  );
}

export function PaperInfo({ symbol }: { symbol: string }) {
  const [data, setData] = useState<StockSummary | null>(() => cache.get(symbol) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [prev, setPrev] = useState(symbol);
  if (prev !== symbol) {
    setPrev(symbol);
    setError(null);
    const hit = cache.get(symbol);
    if (hit) setData(hit);       // không có thì giữ số của mã cũ, làm mờ tới khi có số mới
  }

  useEffect(() => {
    if (cache.has(symbol)) return;
    const ctl = new AbortController();
    getStockSummary(symbol, ctl.signal)
      .then((s) => { cache.set(symbol, s); setData(s); })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setData(null);
        setError(e instanceof Error ? e.message : "Không tải được thông tin mã.");
      });
    return () => ctl.abort();
  }, [symbol]);

  const s = data;
  const stale = s != null && s.symbol !== symbol;
  return (
    <div aria-busy={s == null || stale} className="flex h-full flex-col gap-4">
      {error ? (
        <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg">{error}</p>
      ) : s == null ? (
        <p className="m-0 text-sm text-muted">Đang tải thông tin {symbol}…</p>
      ) : (
        <div className={cx("flex flex-col gap-4 transition-opacity duration-150", stale && "opacity-60")}>
          <header className="flex flex-col gap-1.5">
            <h3 className="m-0 line-clamp-2 text-sm font-semibold text-fg">{s.name ?? s.symbol}</h3>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-md bg-raised px-2 py-0.5 font-semibold text-fg-2">{s.symbol}</span>
              {s.exchange && <span className="rounded-md bg-raised px-2 py-0.5 font-medium text-fg-2">{s.exchange}</span>}
              <span className="rounded-md bg-raised px-2 py-0.5 text-muted">Ngành: {s.industry ?? "—"}</span>
            </div>
          </header>
          <dl aria-label={`Chỉ số ${s.symbol}`} className="m-0 grid grid-cols-2 gap-2">
            <Metric label="P/E" help="Giá hiện tại chia EPS 4 quý gần nhất: trả bao nhiêu đồng cho 1 đồng lợi nhuận một năm. EPS âm hoặc chưa có số thì không tính.">
              {fmtDec2(s.pe)}
            </Metric>
            <Metric label="EPS" help={`Lợi nhuận sau thuế 4 quý gần nhất chia số cổ phiếu lưu hành, đồng mỗi cổ phiếu${s.eps_period ? ` (đến ${s.eps_period})` : ""}.`}>
              {fmtMoney(s.eps_ttm)}
            </Metric>
            <Metric label="Vốn hóa" help="Số cổ phiếu lưu hành nhân giá đóng cửa gần nhất: quy mô công ty trên thị trường.">
              {fmtCompactVnd(s.market_cap, true)}
            </Metric>
            <Metric label="KLTB 20 phiên" help="Khối lượng khớp trung bình 20 phiên gần nhất (cổ phiếu): càng lớn thì càng dễ mua bán mà ít làm xê dịch giá.">
              {fmtVolume(s.avg_vol_20d)}
            </Metric>
            <Metric label="Biên độ phiên (ATR)" help="Dao động trung bình một phiên trong 14 phiên (ATR): theo % giá và theo giá (nghìn đồng). 2% nghĩa là giá thường đi lên xuống khoảng 2% mỗi phiên."
              sub={s.atr == null ? undefined : `±${fmtBoardPrice(s.atr)} / phiên`}>
              {s.atr_pct == null ? "—" : `${fmtDec2(s.atr_pct)}%`}
            </Metric>
            <Metric label="Hiệu suất 1T / 3T" wrap help="Thay đổi giá đóng cửa so với 21 phiên (khoảng 1 tháng) và 63 phiên (khoảng 3 tháng) trước.">
              <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">1T </span><span className={tone(s.perf_1m)}>{fmtPct2(s.perf_1m)}</span></span>
              <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">3T </span><span className={tone(s.perf_3m)}>{fmtPct2(s.perf_3m)}</span></span>
            </Metric>
          </dl>
          <RangeBar s={s} />
        </div>
      )}
      {s && !error && (
        <p className="m-0 mt-auto text-[11px] text-faint">
          Giá đóng cửa đến {fmtDate(s.as_of)}. Số liệu để tham khảo, không phải khuyến nghị mua bán.
        </p>
      )}
    </div>
  );
}
