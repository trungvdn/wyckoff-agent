"use client";

// Thanh mã của trang Phương pháp Wyckoff (mockup Wyckoff Pro V4, bản V4.1): mã, sàn, tên công ty, giá, số của phiên; bên phải luôn là một hàng
// năm nút Đa khung, Backtest, Scanner, Ghi chú, Tạo cảnh báo. Hẹp thì cả hàng năm nút xuống dưới giá, không bao giờ tách làm hai hàng.
// Nút Mua, Bán (chỉ tài khoản đã bật đặt lệnh DNSE) ở chỗ riêng cạnh giá.
import { TradeButtons } from "@/components/portfolio/TradeButtons";
import { cx } from "@/components/ui/Card";
import { StarButton, WatchNotice, useWatched } from "@/components/watchlist/WatchButton";
import { fmtDate, fmtInt, fmtPct2, fmtPrice, fmtShares, fmtSignedDec2 } from "@/lib/format";
import type { Analysis, SymbolItem } from "@/lib/types";
import { useFlash } from "@/lib/useFlash";
import { dayTone } from "@/lib/dayTone";
import { weekOpen, type ShownQuote } from "@/lib/wyckoffPro";
import { ProIcon, type ProIconName } from "./ProIcon";
import css from "./Pro.module.css";

export function QuoteBar({ data: d, info, quote: q, alerts, onFrames, onBacktest, onScan, onNote, onAlert }: {
  data: Analysis; info: SymbolItem | null; quote: ShownQuote;
  /** Số cảnh báo đã lưu của mã và số cảnh báo giá đóng cửa đã thỏa */
  alerts: { saved: number; hit: number };
  onFrames: () => void; onBacktest: () => void; onScan: () => void; onNote: () => void; onAlert: () => void;
}) {
  const watch = useWatched();
  const flash = useFlash(q.price);
  const tone = dayTone(q.change, q.state);
  const name = info?.alias || info?.name || (d.symbol === "DEMO" ? "Mã mẫu, dữ liệu tổng hợp" : "");
  const tools: [ProIconName, string, string, () => void][] = [
    ["layers", "Đa khung", "So sánh ngày, tuần, tháng", onFrames], ["history", "Backtest", "Giá sau sự kiện trong quá khứ", onBacktest],
    ["scan", "Scanner", "Quét tín hiệu toàn thị trường", onScan], ["pen", "Ghi chú", "Viết ghi chú cho phiên gần nhất, ngay trên biểu đồ", onNote],
  ];
  const count = alerts.hit || alerts.saved;
  const short = alerts.hit ? "Đã thỏa" : count ? "Cảnh báo" : "Tạo cảnh báo";
  const label = count ? `${short} · ${fmtInt(count)}` : short;

  return (
    <section aria-label={`Giá ${d.symbol}`} className={css.quote}>
      <div className={css.symbol}>
        <div className="min-w-0">
          <div className={css.row}>
            <h1>{d.symbol}</h1>
            {info?.exchange && <span className={css.badge}>{info.exchange}</span>}
            <StarButton symbol={d.symbol} compact watched={watch.symbols?.has(d.symbol) ?? false} disabled={!watch.symbols || watch.busy === d.symbol}
              onClick={() => void watch.toggle(d.symbol)} className={cx(css.star, "size-10")} />
          </div>
          <span title={info?.name ?? undefined} className={css.company}>{name || "\u00a0"}</span>
          <WatchNotice notice={watch.notice} onClose={watch.clearNotice} className={css.watchNotice} />
        </div>
      </div>
      <span aria-hidden="true" className={css.divider} />
      <div>
        <span key={flash.key} className={cx(css.price, "rounded-md", tone, flash.cls)}>{fmtPrice(q.price)}</span>
        <span className={cx(css.change, tone)}>{q.change == null ? "—" : `${fmtSignedDec2(q.change)} (${fmtPct2(q.pct)})`}</span>
      </div>
      <span aria-hidden="true" className={cx(css.divider, css.metrics)} />
      <dl className={css.metrics}>
        <div className={css.metric}><dt>Cao / Thấp</dt><dd>{fmtPrice(q.high)} / {fmtPrice(q.low)}</dd></div>
        <div className={css.metric}><dt>Khối lượng</dt><dd>{fmtShares(q.volume)}</dd></div>
        {/* Khối lượng của phiên, tuần chưa xong không so được với trung bình cả phiên, cả tuần */}
        <div className={cx(css.metric, css.metricAvg)}><dt>So với {d.pro.avg_label}</dt><dd>{q.live ? "Chờ hết phiên" : weekOpen(d) ? "Chờ hết tuần" : fmtPct2(d.pro.quote.vol_vs_avg_pct)}</dd></div>
        <div className={cx(css.metric, css.metricDay)}><dt>{d.timeframe === "1W" ? "Tuần gần nhất" : "Phiên gần nhất"}</dt><dd>{fmtDate(d.as_of)}</dd></div>
      </dl>
      <div className={css.trade}><TradeButtons symbol={d.symbol} /></div>
      <div role="group" aria-label="Công cụ Wyckoff" className={css.actions}>
        {tools.map(([icon, name, hint, go]) => (
          <button key={name} type="button" aria-haspopup={go === onNote ? undefined : "dialog"} title={hint} onClick={go}><ProIcon name={icon} size={18} /><span>{name}</span></button>
        ))}
        <button type="button" aria-haspopup="dialog" aria-label={label} title={alerts.hit ? "Giá đóng cửa đã thỏa cảnh báo của bạn" : "Báo khi giá đóng cửa qua một mức, lưu trên máy"} data-hit={alerts.hit > 0 || undefined} onClick={onAlert} className={css.primary}>
          <ProIcon name="bell" size={18} filled={alerts.hit > 0} />
          <span className={css.wideLabel}>{label}</span><span className={css.shortLabel}>{count ? short : "Cảnh báo"}</span>
          {count > 0 && <span aria-hidden="true" className={css.count}>{fmtInt(count)}</span>}
        </button>
      </div>
    </section>
  );
}
