"use client";

// Tab Thông tin ở khung Đặt lệnh của Đầu tư giả lập: tên công ty, sàn, ngành; lưới 2 cột chỉ số (thêm ô realtime ở đầu lưới khi có); thanh biên độ 52 tuần.
// Mọi con số do API tính (`/api/stocks/{mã}/summary`), giao diện chỉ định dạng; vị trí trên thanh là phép chia để vẽ.
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { getStockSummary } from "@/lib/api";
import { fmtBoardPrice, fmtCompactShares, fmtCompactVnd, fmtDate, fmtDec2, fmtMoney, fmtPct2, fmtRate, fmtVolume, fmtWeight } from "@/lib/format";
import type { StockSummary } from "@/lib/types";
import { LoadError } from "./LoadError";

/** Kết quả đã tải theo mã: chuyển qua lại giữa các mã không hỏi lại API trong 5 phút; quá hạn thì hỏi lại API (vẫn hiện số
 *  cũ trong lúc chờ), để Room ngoại, Margin không đứng yên theo bản cũ của trang. */
const cache = new Map<string, { at: number; s: StockSummary }>();
const TTL_MS = 5 * 60_000;
const fresh = (symbol: string) => {
  const hit = cache.get(symbol);
  return hit && Date.now() - hit.at < TTL_MS ? hit.s : null;
};

/** Dòng nhỏ dưới ô chỉ số thiếu số: nói rõ là chưa có dữ liệu, không để dấu gạch trơ trọi */
const NO_DATA = "Chưa có dữ liệu";

const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");

export function Metric({ label, help, wrap = false, sub, id, children }: {
  label: string; help: string; /** hai số trong một ô: xuống dòng thay vì cắt khi khung hẹp */ wrap?: boolean;
  /** dòng nhỏ dưới số chính */ sub?: React.ReactNode;
  /** id của ô, để trang Phân tích cơ bản cuộn tới khi mở từ bài học */ id?: string; children: React.ReactNode;
}) {
  return (
    <div id={id} className="flex min-w-0 flex-col gap-1 rounded-lg bg-sunken px-3 py-3">
      <dt className="flex items-center gap-1 text-xs text-muted">
        {label}
        <HelpTip term={label}>{help}</HelpTip>
      </dt>
      <dd className={cx("m-0 font-mono text-base font-semibold text-fg tabular-nums",
        wrap ? "flex flex-wrap items-baseline gap-x-3" : "truncate")}>
        {children}
        {sub && <span title={typeof sub === "string" ? sub : undefined} className="block truncate text-xs font-normal text-muted">{sub}</span>}
      </dd>
    </div>
  );
}

function RangeBar({ s }: { s: StockSummary }) {
  const span = s.high_52w - s.low_52w;
  const pos = span > 0 ? Math.min(100, Math.max(0, ((s.price - s.low_52w) / span) * 100)) : 50;
  return (
    <section aria-label="Biên độ giá 52 tuần" className="flex flex-col gap-2.5 rounded-lg bg-sunken px-3 py-3">
      <div className="flex items-center gap-1 text-xs text-muted">
        Biên độ giá 52 tuần
        <HelpTip term="Biên độ giá 52 tuần">
          Giá thấp nhất và cao nhất trong phiên của 52 tuần gần nhất (giá đã điều chỉnh). Chấm tròn là giá đóng cửa gần nhất.
        </HelpTip>
      </div>
      {/* Thang màu đỏ (gần đáy) → vàng → xanh (gần đỉnh) 52 tuần; chấm trắng là giá đóng cửa gần nhất */}
      <div className="relative h-2 rounded-full bg-linear-to-r from-neg via-ref to-pos">
        <span
          role="img"
          aria-label={`Giá hiện tại ${fmtBoardPrice(s.price)}`}
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sunken bg-fg shadow"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="flex justify-between font-mono text-xs tabular-nums">
        <span><span className="text-faint">Thấp </span><span className="text-fg-2">{fmtBoardPrice(s.low_52w)}</span></span>
        <span className="font-semibold text-fg"><span className="font-normal text-faint">Hiện tại </span>{fmtBoardPrice(s.price)}</span>
        <span><span className="text-faint">Cao </span><span className="text-fg-2">{fmtBoardPrice(s.high_52w)}</span></span>
      </div>
    </section>
  );
}

export function PaperInfo({ symbol, live = null, liveRoom }: {
  symbol: string;
  /** Ô realtime (Khớp, Tổng KL, Tổng GT ở đầu lưới; NN mua / bán trước Room ngoại), null khi không có realtime */
  live?: { lead: React.ReactNode; foreign: React.ReactNode } | null;
  /** Room ngoại realtime (cổ phiếu), thay số ở ảnh chụp phiên trước */
  liveRoom?: number | null;
}) {
  const [data, setData] = useState<StockSummary | null>(() => cache.get(symbol)?.s ?? null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);   // tăng khi bấm Thử lại
  const [prev, setPrev] = useState(symbol);
  if (prev !== symbol) {
    setPrev(symbol);
    setError(null);
    const hit = cache.get(symbol);
    if (hit) setData(hit.s);       // không có thì giữ số của mã cũ, làm mờ tới khi có số mới
  }

  useEffect(() => {
    if (fresh(symbol)) return;
    const ctl = new AbortController();
    getStockSummary(symbol, ctl.signal)
      .then((s) => { cache.set(symbol, { at: Date.now(), s }); setData(s); })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setData(null);
        setError(e instanceof Error ? e.message : "Không tải được thông tin mã.");
      });
    return () => ctl.abort();
  }, [symbol, attempt]);

  const s = data;
  const stale = s != null && s.symbol !== symbol;
  // Không có realtime: Khớp, Tổng KL, Tổng GT lấy từ nến ngày của phiên cuối (ghi rõ ngày), thay cho số trực tiếp
  const eodLead = s && (
    <>
      <Metric label="Đóng cửa" help={`Giá đóng cửa phiên ${fmtDate(s.as_of)} (nến ngày đã điều chỉnh), màu theo so với phiên trước. Không phải giá trực tiếp.`}>
        <span className={s.prev_close == null || s.price === s.prev_close ? "text-ref" : s.price > s.prev_close ? "text-pos" : "text-neg"}>{fmtBoardPrice(s.price)}</span>
      </Metric>
      <Metric label="KL phiên" help={`Khối lượng khớp cả phiên ${fmtDate(s.as_of)} (cổ phiếu).`}>{fmtVolume(s.last_volume)}</Metric>
      <Metric label="GT phiên" help={`Giá trị khớp ước tính phiên ${fmtDate(s.as_of)}: khối lượng nhân giá đóng cửa, không phải tổng giá trị khớp thật.`}>
        {fmtCompactVnd(s.last_value, true)}
      </Metric>
    </>
  );
  const klMetric = s && (
    <Metric label="KLTB 20 phiên" help="Khối lượng khớp trung bình 20 phiên gần nhất (cổ phiếu): càng lớn thì càng dễ mua bán mà ít làm xê dịch giá.">
      {fmtVolume(s.avg_vol_20d)}
    </Metric>
  );
  return (
    <div aria-busy={s == null || stale} className="flex h-full flex-col gap-4">
      {error ? (
        <LoadError message={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />
      ) : s == null ? (
        <p className="m-0 text-sm text-muted">Đang tải thông tin {symbol}…</p>
      ) : (
        <div className={cx("flex flex-1 flex-col gap-4 transition-opacity duration-150", stale && "opacity-60")}>
          <header className="flex flex-col gap-1.5">
            <h3 className="m-0 line-clamp-2 text-sm font-semibold text-fg">{s.name ?? s.symbol}</h3>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-md bg-raised px-2 py-0.5 font-semibold text-fg-2">{s.symbol}</span>
              {s.exchange && <span className="rounded-md bg-raised px-2 py-0.5 font-medium text-fg-2">{s.exchange}</span>}
              <span className="rounded-md bg-raised px-2 py-0.5 text-muted">Ngành: {s.industry ?? "Chưa có dữ liệu"}</span>
            </div>
          </header>
          {/* Lưới chỉ số và thanh 52 tuần cùng khoảng cách 8px, xếp liền từ trên xuống */}
          <div className="flex flex-col gap-2">
            <dl aria-label={`Chỉ số ${s.symbol}`} className="m-0 grid grid-cols-2 gap-2">
              {live ? live.lead : eodLead}
              {klMetric}
              <Metric label="P/E" sub={s.pe == null ? NO_DATA : undefined}
                help="Giá hiện tại chia EPS 4 quý gần nhất: trả bao nhiêu đồng cho 1 đồng lợi nhuận một năm. EPS âm hoặc chưa có số thì không tính.">
                {fmtDec2(s.pe)}
              </Metric>
              <Metric label="EPS" sub={s.eps_ttm == null ? NO_DATA : undefined}
                help={`Lợi nhuận sau thuế 4 quý gần nhất chia số cổ phiếu lưu hành, đồng mỗi cổ phiếu${s.eps_period ? ` (đến ${s.eps_period})` : ""}.`}>
                {fmtMoney(s.eps_ttm)}
              </Metric>
              <Metric label="Vốn hóa" help="Số cổ phiếu lưu hành nhân giá đóng cửa gần nhất: quy mô công ty trên thị trường.">
                {fmtCompactVnd(s.market_cap, true)}
              </Metric>
              <Metric label="Biên độ phiên (ATR)" help="Dao động trung bình một phiên trong 14 phiên (ATR): theo % giá và theo giá (nghìn đồng). 2% nghĩa là giá thường đi lên xuống khoảng 2% mỗi phiên."
                sub={s.atr == null ? undefined : `±${fmtBoardPrice(s.atr)} / phiên`}>
                {s.atr_pct == null ? "—" : fmtWeight(s.atr_pct)}
              </Metric>
              <Metric label="Hiệu suất 1T / 3T" wrap help="Thay đổi giá đóng cửa so với 21 phiên (khoảng 1 tháng) và 63 phiên (khoảng 3 tháng) trước.">
                <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">1T </span><span className={tone(s.perf_1m)}>{fmtPct2(s.perf_1m)}</span></span>
                <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">3T </span><span className={tone(s.perf_3m)}>{fmtPct2(s.perf_3m)}</span></span>
              </Metric>
              <Metric label="Tỷ lệ Margin" help="Phần giá trị lệnh mua được vay khi chọn Margin ở tài khoản Tập luyện (ví dụ 50%: vay một nửa, tự bỏ nửa còn lại). Chỉ rổ VN30 được cấp; mã khác mua bằng 100% tiền mặt. Tài khoản giải đấu không dùng Margin.">
                {s.margin_ratio_pct == null ? "—" : s.margin_ratio_pct > 0 ? fmtRate(s.margin_ratio_pct) : <span className="text-sm font-medium text-muted">Không hỗ trợ</span>}
              </Metric>
              {live?.foreign}
              <Metric label="Room ngoại còn lại"
                help="Số cổ phiếu nước ngoài còn được mua thêm, so với số cổ phiếu lưu hành, theo ảnh chụp Bước giá phiên gần nhất. Không phải tỷ lệ nước ngoài đang sở hữu. Chỉ có với mã sàn đang theo dõi Bước giá."
                sub={(liveRoom ?? s.foreign_room) == null ? undefined : `${fmtCompactShares((liveRoom ?? s.foreign_room) as number)} cp`}>
                {s.foreign_room_pct == null ? "—" : fmtWeight(s.foreign_room_pct)}
              </Metric>
            </dl>
            <RangeBar s={s} />
          </div>
        </div>
      )}
    </div>
  );
}
