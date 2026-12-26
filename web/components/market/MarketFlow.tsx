"use client";

// Dòng tiền: thanh khoản trong phiên so cùng giờ (`/api/market/session`), thanh
// khoản 20 phiên và theo sàn, khối ngoại. Số 20 phiên do `/api/market/breadth` tính (phiên đã đóng trong cache/). Khối ngoại toàn thị trường chưa có nguồn: thẻ nói gọn là chưa khả dụng, không thay
// bằng số 0.
import { Droplets } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtDateShort, fmtDec1, fmtInt, fmtRatio, fmtShares, fmtVndWords, fmtVsBase, fmtVsDiff, vsBase } from "@/lib/format";
import type { MarketBreadth, MarketSession, MarketSessionLiquidity } from "@/lib/types";
import type { Load } from "./useMarketData";
import { DataTag, Method, niceTicks, Panel, PanelEmpty, PanelError, PanelSkeleton, Segmented, useSize, type DataScope } from "./parts";

/** Thanh khoản 20 phiên (GTGD HOSE ước tính kèm trung bình), theo sàn, và khối ngoại (chưa khả dụng). */
type LiqTab = "intraday" | "history";
type Cmp = NonNullable<MarketSessionLiquidity["compare"]>;

const signedShares = (x: number | null) => (x == null ? "—" : `${x > 0 ? "+" : ""}${fmtShares(x)}`);

/** Khối lượng lũy kế trong phiên: hôm nay (đường liền, nổi bật; đoạn chấm là khung đang chạy), trung bình 20 phiên cùng
 *  giờ (nét đứt) và phiên trước (chấm). Trục Y theo triệu cổ phiếu. Rê chuột: một đường dọc, cả ba số tại mốc đó. */
function CumulativeChart({ liq }: { liq: MarketSessionLiquidity }) {
  const { ref, w, h } = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = liq.labels.length;
  const all = [...liq.today, ...(liq.prev ?? []), ...(liq.avg ?? [])].filter((v): v is number => v != null);
  const ticks = niceTicks(Math.max(1, ...all));
  const top = ticks.at(-1)!;
  const L = 44, R = 8, T = 22, B = 22;
  const pw = Math.max(1, w - L - R), ph = Math.max(1, h - T - B);
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * pw;
  const y = (v: number) => T + ph - (v / top) * ph;
  const cmpI = liq.compare ? liq.labels.indexOf(liq.compare.t) : -1;
  const liveI = liq.live ? liq.labels.indexOf(liq.live.t) : -1;
  const path = (vals: (number | null)[] | null, from = 0, to = n - 1) => {
    if (!vals) return "";
    let d = "";
    for (let i = from; i <= to; i++) { const v = vals[i]; if (v != null) d += `${d ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; }
    return d;
  };
  const solidTo = cmpI >= 0 ? cmpI : liveI;
  const at = hover;
  // Mốc giờ trục ngang; giờ nghỉ trưa không có khung nên 11:30 và 13:00 sát nhau: bỏ mốc cách mốc trước dưới 40px
  const xTicks = ["09:15", "10:30", "11:30", "13:00", "14:00", "14:45"].map((t) => liq.labels.indexOf(t === "11:30" ? "11:25" : t))
    .filter((i) => i >= 0).reduce<number[]>((acc, i) => (acc.length && x(i) - x(acc.at(-1)!) < (i === n - 1 ? 64 : 40) ? acc : [...acc, i]), []);
  const val = (arr: (number | null)[] | null, i: number) => (arr ? arr[i] : null);
  return (
    <div ref={ref} className="relative min-h-[170px] flex-1" onMouseLeave={() => setHover(null)}>
      {w > 0 && h > 0 && (
        <svg width={w} height={h} className="absolute inset-0 overflow-visible" role="img"
          aria-label={`Khối lượng khớp VN-Index cộng dồn trong phiên${liq.compare ? `, tới ${liq.compare.until}: hôm nay ${fmtShares(liq.compare.volume)}, trung bình ${fmtShares(liq.compare.avg)}, phiên trước ${fmtShares(liq.compare.prev)}` : ""}`}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left - L) / pw) * (n - 1));
            setHover(i < 0 || i >= n ? null : i);
          }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke="var(--color-grid)" strokeWidth={1} />
              <text x={L - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">{fmtInt(t / 1e6)}</text>
            </g>
          ))}
          <text x={L - 6} y={8} textAnchor="end" className="fill-muted text-[11px]">tr CP</text>
          {xTicks.map((i) => (
            <text key={i} x={x(i)} y={h - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="fill-muted text-[11px] tabular-nums">
              {liq.labels[i] === "11:25" ? "11:30" : liq.labels[i]}
            </text>
          ))}
          <path d={path(liq.avg)} fill="none" stroke="var(--color-ref)" strokeWidth={1.5} strokeDasharray="6 4" />
          <path d={path(liq.prev)} fill="none" stroke="var(--color-fg-2)" strokeOpacity={0.75} strokeWidth={1.5} strokeDasharray="2 3" />
          {cmpI >= 0 && at == null && <line x1={x(cmpI)} x2={x(cmpI)} y1={T} y2={T + ph} stroke="var(--color-line-strong)" strokeWidth={1} strokeDasharray="3 3" />}
          {solidTo >= 0 && <path d={path(liq.today, 0, solidTo)} fill="none" stroke="var(--color-pos)" strokeWidth={2.5} strokeLinejoin="round" />}
          {liveI > solidTo && <path d={path(liq.today, solidTo, liveI)} fill="none" stroke="var(--color-pos)" strokeWidth={2} strokeDasharray="2 3" />}
          {cmpI >= 0 && liq.today[cmpI] != null && <circle cx={x(cmpI)} cy={y(liq.today[cmpI]!)} r={3.5} fill="var(--color-pos)" stroke="var(--color-surface)" strokeWidth={1.5} />}
          {at != null && <line x1={x(at)} x2={x(at)} y1={T} y2={T + ph} stroke="var(--color-line-strong)" strokeWidth={1} />}
        </svg>
      )}
      {at != null && (
        <div role="tooltip" className="pointer-events-none absolute top-1 z-10 w-44 rounded-lg border border-line-strong bg-raised p-2.5 text-xs shadow-lg tabular-nums"
          style={{ left: x(at) + 190 > w ? Math.max(0, x(at) - 184) : x(at) + 10 }}>
          <div className="mb-1 font-semibold text-fg">Tới {endOf(liq.labels[at])}{at === liveI && !liq.live?.complete ? " (đang chạy)" : ""}</div>
          {[["Hôm nay", val(liq.today, at), "text-pos"], [`TB${liq.compare?.avg_sessions || liq.sessions}`, val(liq.avg, at), "text-ref"], ["Phiên trước", val(liq.prev, at), "text-fg-2"]].map(([k, v, c]) => (
            <div key={k as string} className="flex justify-between gap-2"><span className="text-muted">{k}</span><span className={c as string}>{fmtShares(v as number | null)}</span></div>
          ))}
          {([["So TB", vsBase(val(liq.today, at), val(liq.avg, at))], ["So phiên trước", vsBase(val(liq.today, at), val(liq.prev, at))]] as const).map(([k, r]) => r && (
            <div key={k} className="mt-1 border-t border-line pt-1 text-fg-2">{k}: {fmtDec1(r.ratio)}%, {fmtVsDiff(Math.round(r.change * 10) / 10)}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Giờ kết thúc khung 5 phút từ giờ đầu khung: "09:15" -> "09:20" (cùng `bucket_end` ở server). */
const endOf = (t: string) => { const [h, m] = t.split(":").map(Number); const e = h * 60 + m + 5; return `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`; };

/** Thanh tỷ lệ so với mốc chuẩn 100% (vạch dọc có nhãn), thang 0–200%; bên phải là tỷ lệ và mức chênh. */
function RatioBar({ label, pct, change, diff }: { label: string; pct: number | null; change: number | null | undefined; diff: number | null }) {
  const pos = pct == null ? 0 : Math.min(100, pct / 2);
  return (
    <div className="grid grid-cols-[108px_minmax(0,1fr)_auto] items-center gap-x-3 text-[13px] tabular-nums">
      <span className="whitespace-nowrap text-fg-2">{label}</span>
      <span className="relative h-2 rounded-full bg-raised" aria-hidden="true">
        <span className={cx("absolute inset-y-0 left-0 rounded-full", pct != null && pct >= 100 ? "bg-pos/70" : "bg-notice-warn/70")} style={{ width: `${pos}%` }} />
        <span className="absolute -top-1 -bottom-1 left-1/2 w-px bg-fg-2" />
        <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] leading-none text-muted">100%</span>
      </span>
      <span className="text-right" title={diff == null ? undefined : `Chênh ${signedShares(diff)} cổ phiếu`}><span className="font-semibold text-fg">{pct == null ? "—" : `${fmtDec1(pct)}%`}</span>
        {pct != null && <span className="ml-1.5 text-xs text-fg-2">{fmtVsDiff(change ?? Math.round((pct - 100) * 10) / 10)}</span>}</span>
    </div>
  );
}

export function LiquidityPanel({ breadth, scope, session, liveScope, onRetry }: {
  breadth: Load<MarketBreadth>; scope: DataScope | null; session: Load<MarketSession>; liveScope: DataScope | null; onRetry: () => void;
}) {
  const b = breadth.data;
  const ses = session.data;
  const liq = ses?.liquidity ?? null;
  const hasIntraday = !!liq && liq.today.some((v) => v != null);
  const [picked, setPicked] = useState<LiqTab | null>(null);
  const tab: LiqTab = picked ?? (hasIntraday ? "intraday" : "history");
  const [hover, setHover] = useState<number | null>(null);
  const hist = (b?.history ?? []).filter((h) => h.value > 0).slice(-20);
  const avg = b?.health?.value_avg20 ?? null;
  const max = Math.max(1, ...hist.map((h) => h.value), avg ?? 0);
  const ex = (["HOSE", "UPCOM"] as const).map((k) => ({ k, v: b?.scopes[k]?.value ?? 0, n: b?.scopes[k]?.total ?? 0 }));
  const sum = ex.reduce((a, x) => a + x.v, 0);
  const cur = hover != null ? hist[hover] : hist.at(-1);
  const cmp: Cmp | null = liq?.compare ?? null;
  const live = liq?.live ?? null;
  const assess = ses?.brief?.assess.find((x) => x.id === "liquidity") ?? null;
  const intradayTag: DataScope | null = ses
    ? (ses.session_status === "live" && liveScope ? liveScope : { kind: ses.session_day < ses.current_day ? "prev" : "eod", day: ses.session_day })
    : null;
  const avgLabel = `TB${cmp?.avg_sessions || liq?.sessions || 20}`;
  return (
    <Panel id="liquidity-h" title="Thanh khoản" icon={<Droplets />} tag={<DataTag scope={tab === "intraday" ? intradayTag : scope} shared />} className="h-full"
      aside={<Segmented label="Kiểu thanh khoản" value={tab} onChange={setPicked}
        options={[{ id: "intraday", label: "Trong phiên", title: "Khối lượng cộng dồn so với cùng giờ" }, { id: "history", label: "20 phiên", title: "Giá trị giao dịch 20 phiên" }]} />}
      method={<Method>{tab === "intraday"
        ? `Khối lượng khớp lệnh của VN-Index (cổ phiếu) theo nến phút chỉ số DNSE, cộng dồn từ 09:15 theo khung 5 phút. Ba số so sánh lấy tại cùng một mốc: khung 5 phút đã chạy xong gần nhất (khung đang chạy chưa đủ khối lượng nên không đem chia). Trung bình là của ${liq?.sessions ?? 20} phiên trước có dữ liệu tại mốc đó (cần ít nhất 10 phiên). "Khối lượng hiện tại" là số mới nhất, gồm khung đang chạy, chỉ để xem. Chưa có giá trị giao dịch theo thời điểm.`
        : "Giá trị khớp lệnh HOSE ước tính = Σ giá đóng cửa × khối lượng khớp của các mã có dữ liệu, chưa gồm thỏa thuận. Đường nét đứt là trung bình 20 phiên trước phiên gần nhất. UPCoM và các mã từ HNX chuyển sang HOSE (28/12/2026) chỉ gồm mã đủ thanh khoản được theo dõi (từ 0,5 tỷ đồng/phiên), nên thấp hơn số của sàn."}</Method>}>
      {tab === "intraday" ? (
        session.loading && !ses ? <PanelSkeleton rows={8} className="flex-1" /> : session.error && !ses ? <PanelError message={session.error} onRetry={onRetry} /> :
        !hasIntraday || !liq ? <PanelEmpty>Chưa có khối lượng trong phiên. Số xuất hiện sau khi phiên mở cửa lúc 09:15; xem tab 20 phiên.</PanelEmpty> : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            {live && (
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] tabular-nums">
                <span className="text-muted">Khối lượng hiện tại</span>
                <span><span className="text-base font-semibold text-fg">{fmtShares(live.volume)}</span>
                  <span className="ml-1.5 text-muted">· {ses!.session_status !== "live" ? `phiên ${fmtDateShort(ses!.session_day)}` : live.complete ? `tới ${live.until}` : `khung ${live.t}–${live.until} đang chạy`}</span></span>
              </div>
            )}
            {cmp ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">So sánh cùng thời điểm · tới {cmp.until}</span>
                <dl className="m-0 grid grid-cols-3 gap-2 rounded-lg bg-sunken px-3 py-2 text-xs tabular-nums">
                  <div><dt className="flex items-center gap-1.5 text-muted"><span aria-hidden="true" className="h-0.5 w-3 rounded bg-pos" />Hôm nay</dt>
                    <dd className="m-0 text-[15px] font-semibold text-fg">{fmtShares(cmp.volume)}</dd></div>
                  <div><dt className="flex items-center gap-1.5 text-muted"><span aria-hidden="true" className="w-3 border-t-2 border-dashed border-ref" />{avgLabel}</dt>
                    <dd className="m-0 text-[15px] font-semibold text-fg-2">{fmtShares(cmp.avg)}</dd></div>
                  <div><dt className="flex items-center gap-1.5 text-muted"><span aria-hidden="true" className="w-3 border-t-2 border-dotted border-muted" />Phiên {ses!.prev_day ? fmtDateShort(ses!.prev_day) : "trước"}</dt>
                    <dd className="m-0 text-[15px] font-semibold text-fg-2">{fmtShares(cmp.prev)}</dd></div>
                </dl>
              </div>
            ) : <p className="m-0 text-[13px] text-muted">Chưa có khung 5 phút nào chạy xong để so sánh cùng giờ.</p>}
            <CumulativeChart liq={liq} />
            {cmp && (
              <div className="flex flex-col gap-2">
                <div className="mt-3 flex flex-col gap-2">
                  <RatioBar label={`So ${avgLabel}`} pct={cmp.ratio_pct} change={cmp.avg_change_pct} diff={cmp.diff_avg} />
                  <RatioBar label="So phiên trước" pct={cmp.vs_prev_pct} change={cmp.prev_change_pct} diff={cmp.diff_prev} />
                </div>
                {assess && cmp.ratio_pct != null ? <p className="m-0 text-[13px] text-fg-2 tabular-nums"><span className="font-medium text-fg">{assess.value}</span>: khối lượng tới {cmp.until} {fmtVsBase(cmp.ratio_pct, cmp.avg_change_pct, `trung bình ${cmp.avg_sessions} phiên cùng giờ`)}.</p>
                  : cmp.ratio_pct == null ? <p className="m-0 text-xs text-muted">Chưa đủ 10 phiên lịch sử có dữ liệu tại mốc này để tính trung bình.</p> : null}
                {liq.sessions < liq.sessions_target && <p className="m-0 text-xs text-muted">Trung bình dùng {liq.sessions}/{liq.sessions_target} phiên có dữ liệu.</p>}
              </div>
            )}
          </div>
        )
      ) : breadth.loading && !b ? <PanelSkeleton rows={8} className="flex-1" /> : breadth.error && !b ? <PanelError message={breadth.error} onRetry={onRetry} /> : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-muted">GTGD HOSE{cur ? ` · ${fmtDateShort(cur.t)}` : ""}</span>
            <span className="text-right">
              <span className="text-lg font-semibold text-fg tabular-nums">{fmtVndWords(cur?.value)}</span>
              {cur && avg ? <span className={cx("ml-2 text-xs tabular-nums", cur.value >= avg ? "text-fg-2" : "text-muted")}>×{fmtRatio(cur.value / avg)} TB20</span> : null}
            </span>
          </div>
          {hist.length > 1 ? (
            <div className="relative mt-4 flex min-h-[150px] flex-1 items-end gap-[3px]" role="img"
              aria-label={`Giá trị giao dịch HOSE ${fmtInt(hist.length)} phiên gần nhất${avg ? `, trung bình 20 phiên ${fmtCompactVnd(avg)}` : ""}`}
              onMouseLeave={() => setHover(null)}>
              {hist.map((h, i) => (
                <span key={h.t} onMouseEnter={() => setHover(i)}
                  className={cx("flex-1 rounded-t-sm transition-colors duration-150", hover === i ? "bg-fg-2" : i === hist.length - 1 ? "bg-pos/80" : "bg-muted/45")}
                  style={{ height: `${(h.value / max) * 100}%` }} />
              ))}
              {avg != null && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ref" style={{ bottom: `${(avg / max) * 100}%` }}>
                  <span className="absolute -top-5 right-0 rounded bg-surface px-1 text-xs text-ref tabular-nums">TB20 {fmtCompactVnd(avg)}</span>
                </span>
              )}
            </div>
          ) : <p className="m-0 text-sm text-muted">Chưa đủ lịch sử để vẽ thanh khoản 20 phiên.</p>}
          <div className="flex flex-col gap-1.5 border-t border-line pt-3">
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>Theo sàn, khớp lệnh ước tính</span>
              <span className="font-medium text-fg tabular-nums">{fmtCompactVnd(sum)}</span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {ex.map((x) => (
                <li key={x.k} className="grid grid-cols-[52px_minmax(0,1fr)_82px_52px] items-center gap-2 text-[13px] tabular-nums">
                  <span className="text-fg-2">{x.k === "UPCOM" ? "UPCoM" : x.k}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                    <span className="block h-full rounded-full bg-notice-info/70" style={{ width: `${sum ? (x.v / sum) * 100 : 0}%` }} />
                  </span>
                  <span className="text-right text-fg">{fmtCompactVnd(x.v)}</span>
                  <span className="text-right text-xs text-muted">{fmtInt(x.n)} mã</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <p className="m-0 border-t border-line pt-2.5 text-[13px] text-muted"><span className="font-medium text-fg-2">Khối ngoại:</span> chưa có nguồn dữ liệu toàn thị trường.</p>
    </Panel>
  );
}
