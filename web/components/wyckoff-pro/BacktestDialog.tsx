"use client";

// Hộp Kiểm chứng lịch sử (mockup Wyckoff Pro V4): giá sau mỗi sự kiện trong nhật ký của engine (`/after-events`), luôn đặt cạnh cùng
// phép đo ở mọi phiên để người đọc biết sự kiện có nói thêm gì không. Trung vị, phân phối, mức giảm sâu nhất do server tính trên toàn bộ mẫu.
import Link from "next/link";
import { useEffect, useState } from "react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/Card";
import { getAfterEvents } from "@/lib/api";
import { fmtDate, fmtGrowth, fmtInt, fmtPct2, fmtPctInt, fmtPrice } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { AfterEvents } from "@/lib/types";
import { signTone } from "@/lib/wyckoffPro";
import { ProDialog } from "./ProDialog";
import css from "./Pro.module.css";

type Bin = NonNullable<NonNullable<AfterEvents["spread"]>["bins"]>[number];

/** Nhóm gồm mút phải nên phiên đứng giá nằm ở nhóm "… tới 0%". */
function binName({ from, to }: Bin): string {
  if (from === null) return `≤ ${fmtGrowth(to)}`;
  return to === null ? `> ${fmtGrowth(from)}` : `${fmtGrowth(from)} tới ${fmtGrowth(to)}`;
}

/** Phân phối: mỗi nhóm lợi suất hai thanh, sau sự kiện và ở mọi phiên, cùng một thang đo. */
function Distribution({ bins }: { bins: Bin[] }) {
  const top = Math.max(...bins.flatMap((b) => [b.pct, b.base_pct]), 1);
  return (
    <section aria-label="Phân phối biến động" className={css.spread}>
      <div className={css.between}>
        <b className="text-fg">Phân phối biến động <span className={css.small}>% số mẫu</span></b>
        <span className={css.keys}><span><i className="bg-pro" />Sau sự kiện</span><span><i className="bg-line-strong" />Mọi phiên</span></span>
      </div>
      <table>
        <thead className="sr-only"><tr><th>Biến động</th><th>Sau sự kiện, % số mẫu</th><th>Mọi phiên, % số mẫu</th></tr></thead>
        <tbody>
          {bins.map((b) => (
            <tr key={`${b.from}`} title={`${fmtInt(b.n)} mẫu`}>
              <th scope="row">{binName(b)}</th>
              <td><div><span className={css.pair} aria-hidden="true"><i className="bg-pro" style={{ width: `${(b.pct / top) * 100}%` }} /><i className="bg-line-strong" style={{ width: `${(b.base_pct / top) * 100}%` }} /></span><b>{fmtPctInt(b.pct)}</b></div></td>
              <td>{fmtPctInt(b.base_pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function BacktestDialog({ symbol, onLocate, onClose }: { symbol: string; onLocate: (date: string) => void; onClose: () => void }) {
  const [scope, setScope] = useState<AfterEvents["scope"]>("symbol");
  const [kind, setKind] = useState<string | null>(null);
  const [sessions, setSessions] = useState(10);
  const [data, setData] = useState<AfterEvents | null>(null);
  const [done, setDone] = useState<{ key: string; error: string | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  const key = [symbol, kind, sessions, scope, nonce].join("|");
  useEffect(() => {
    const ctrl = new AbortController();
    getAfterEvents(symbol, { kind, sessions, scope }, ctrl.signal)
      .then((r) => { setData(r); setDone({ key, error: null }); })
      .catch((err: Error) => { if (err.name !== "AbortError") setDone({ key, error: err.message }); });
    return () => ctrl.abort();
  }, [symbol, kind, sessions, scope, key]);
  // Đang tính lại thì giữ số cũ (mờ đi) để hộp không nhảy cỡ
  const loading = done?.key !== key;
  const error = loading ? null : done.error;

  const s = data?.stats, base = data?.baseline, more = data?.spread;
  return (
    <ProDialog title="Kiểm chứng lịch sử" variant="wide" onClose={onClose} sub="Giá thay đổi sau mỗi sự kiện, luôn theo khung ngày. Chỉ tính các kỳ đã đủ phiên. Kết quả quá khứ không bảo đảm cho tương lai.">
      <div className={cx(css.controls, css.three)}>
        <select value={scope} onChange={(e) => setScope(e.target.value as AfterEvents["scope"])} aria-label="Phạm vi">
          <option value="symbol">{symbol}</option>
          <option value="watchlist" disabled={data ? !data.can_watchlist : false}>Watchlist của bạn</option>
        </select>
        <select value={data?.kind ?? ""} onChange={(e) => setKind(e.target.value)} disabled={!data?.kinds.length} aria-label="Loại sự kiện">
          {data?.kinds.length ? data.kinds.map((k) => <option key={k.kind} value={k.kind}>{k.kind} · {k.name} ({k.count})</option>) : <option value="">{data ? "Chưa có sự kiện" : error ? "Loại sự kiện" : "Đang tải…"}</option>}
        </select>
        <select value={sessions} onChange={(e) => setSessions(Number(e.target.value))} aria-label="Số phiên sau sự kiện">
          {(data?.horizons ?? [1, 5, 10, 20]).map((n) => <option key={n} value={n}>Sau {n} phiên</option>)}
        </select>
        {data && !data.can_watchlist && <span className={css.small}>Cả Watchlist cần gói cao hơn. <UpgradeLink /></span>}
      </div>
      {error ? (
        <p role="alert"><span className="text-neg">{error}</span> <button type="button" onClick={() => setNonce((n) => n + 1)} className={css.link}>Thử lại</button></p>
      ) : !data || !s || !base ? (
        <div aria-busy="true"><div className={css.stats}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[86px]" />)}</div><Skeleton className="h-52" /></div>
      ) : (
        <div aria-busy={loading || undefined} className={cx("transition-opacity", loading && "opacity-50")}>
          {s.n === 0 ? (
            <p className="my-8 text-center">{data.symbols === 0 ? "Watchlist của bạn chưa có mã nào." : data.pending > 0 ? "Chưa đủ phiên sau sự kiện. Hãy chọn kỳ ngắn hơn." : "Chưa ghi nhận sự kiện nào trong dữ liệu đang có."}</p>
          ) : (
            <>
              <div className={css.stats}>
                <div className={css.mini}><span className={css.small}>Số mẫu</span><strong>{fmtInt(s.n)}</strong><span className={css.small}>{data.pending > 0 ? `${fmtInt(data.pending)} mẫu chưa đủ phiên` : "Đủ phiên"}</span></div>
                <div className={css.mini}><span className={css.small}>Trung bình</span><strong className={signTone(s.avg)}>{fmtPct2(s.avg)}</strong><span className={css.small}>Mọi phiên {fmtPct2(base.avg)}</span></div>
                {more && <div className={css.mini}><span className={css.small}>Trung vị</span><strong className={signTone(more.events.median)}>{fmtPct2(more.events.median)}</strong><span className={css.small}>Mọi phiên {fmtPct2(more.baseline?.median)}</span></div>}
                <div className={css.mini}><span className={css.small}>Tỷ lệ tăng</span><strong>{fmtPctInt(s.up_pct)}</strong><span className={css.small}>Mọi phiên {fmtPctInt(base.up_pct)}</span></div>
                {more && <div className={css.mini} title={`Sâu nhất trong các mẫu: ${fmtPct2(more.events.mae_worst)}`}><span className={css.small}>Giảm sâu nhất trong kỳ</span><strong className={signTone(more.events.mae)}>{fmtPct2(more.events.mae)}</strong><span className={css.small}>Mọi phiên {fmtPct2(more.baseline?.mae)}</span></div>}
              </div>
              {s.small && <p className="mb-3 text-[13px] text-pro">Số mẫu ít, một vài lần tăng giảm đã đổi hẳn kết quả. Không dùng để dự đoán.</p>}
              {more && (more.bins ? <Distribution bins={more.bins} /> : <p className={cx(css.small, "mb-3!")}>Cần từ {fmtInt(more.min_n)} mẫu để xem phân phối. Một nửa số mẫu nằm trong khoảng {fmtPct2(more.events.q1)} tới {fmtPct2(more.events.q3)}.</p>)}
              {more?.bins && <p className={cx(css.small, "mb-3!")}>Một nửa số mẫu nằm trong khoảng {fmtPct2(more.events.q1)} tới {fmtPct2(more.events.q3)}; thấp nhất {fmtPct2(more.events.min)}, cao nhất {fmtPct2(more.events.max)}.</p>}
              <details className="mb-3">
                <summary className={css.link}>Cách tính</summary>
                <p className={cx(css.small, "my-2!")}>
                  Biến động = giá đóng cửa sau N phiên chia giá đóng cửa phiên hệ thống ghi nhận sự kiện, trừ 1; chưa trừ phí, thuế. Phiên ghi nhận có thể sau phiên sự kiện vì lúc xảy ra chưa đủ dữ liệu để biết.
                  Giảm sâu nhất trong kỳ = giá thấp nhất trong N phiên sau đó so với giá đóng cửa phiên ghi nhận; ô ở trên là trung vị của các mẫu. Mọi phiên = cùng phép đo ở mọi phiên của chính các mã đó, từ sự kiện đầu tiên.
                  Hai sự kiện gần nhau có kỳ đo chồng lên nhau nên các mẫu không hoàn toàn độc lập. Sự kiện lấy theo nhật ký tại từng thời điểm nên có thể khác nhãn đang hiện trên biểu đồ.
                </p>
              </details>
              <div className={cx(css.scroll, css.free)} tabIndex={0} role="region" aria-label="Từng lần xuất hiện">
                <table className={css.table}>
                  <thead><tr><th>Mã</th><th>Phiên ghi nhận</th><th>Giá đầu</th><th>Giá cuối</th><th>Biến động</th>{more && <th>Giảm sâu nhất</th>}<th><span className="sr-only">Mở</span></th></tr></thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={`${r.symbol}-${r.date}-${r.noted}`}>
                        <td>{r.symbol}</td>
                        <td title={r.noted !== r.date ? `Phiên sự kiện ${fmtDate(r.date)}` : undefined}>{fmtDate(r.noted)}</td>
                        <td>{fmtPrice(r.from)}</td>
                        <td title={`Phiên ${fmtDate(r.end)}`}>{fmtPrice(r.to)}</td>
                        <td className={signTone(r.pct)}>{fmtPct2(r.pct)}</td>
                        {more && <td>{fmtPct2(r.mae)}</td>}
                        <td>{r.symbol === symbol
                          ? <button type="button" onClick={() => onLocate(r.date)} className={css.link}>Định vị <span aria-hidden="true">→</span></button>
                          : <Link href={`${symbolHref(r.symbol, "1D")}?phien=${r.date}`} scroll={false} onClick={onClose} className={css.link}>Định vị <span aria-hidden="true">→</span></Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {s.n > data.rows.length && <p className={cx(css.small, "mt-2!")}>Bảng hiện {fmtInt(data.rows.length)} lần mới nhất; các số ở trên tính đủ {fmtInt(s.n)} mẫu.</p>}
            </>
          )}
          {data.failed.length > 0 && <p className={css.small}>Chưa tính được: {data.failed.join(", ")}.</p>}
        </div>
      )}
    </ProDialog>
  );
}
