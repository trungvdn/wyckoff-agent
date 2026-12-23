"use client";

// Tài khoản giả lập và đường % của bạn so với VN-Index (`account` của /api/today, kỳ khác lấy từ /api/paper/assets). Vùng giữa
// hai đường tô xanh khi bạn cao hơn chỉ số, đỏ khi thấp hơn. Chưa có lệnh khớp thì vẽ VN-Index và mời đặt lệnh đầu tiên.
import Link from "next/link";
import { useEffect, useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChartTip, linePath, TipRow } from "@/components/market/chartKit";
import { niceRange, Segmented, useSize } from "@/components/market/parts";
import { pnlTone } from "@/components/paper/labels";
import { cx } from "@/components/ui/Card";
import { getPaperAssets } from "@/lib/api";
import { fmtChangePct, fmtDate, fmtDateShort, fmtDec1, fmtDec2, fmtMoney, fmtPnl, fmtRatio } from "@/lib/format";
import { PAPER_ASSETS_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import type { TodayAccount, TodayNav } from "@/lib/today";
import type { PaperAssetPeriod } from "@/lib/types";
import { BUTTON_LINK, MoreLink } from "./parts";

const PERIODS: { id: PaperAssetPeriod; label: string }[] = [
  { id: "7d", label: "7 ngày" }, { id: "1m", label: "1 tháng" }, { id: "3m", label: "3 tháng" }, { id: "all", label: "Tất cả" },
];
const HEIGHT = 280;
export const CHART_BOX = "h-[280px]";
const LABEL_GAP = 36;

type Line = { id: "you" | "index"; name: string; v: (number | null)[]; line: string; dot: string; width: number };

function Chart({ dates, lines, closes }: { dates: string[]; lines: Line[]; closes?: number[] }) {
  const { ref, w: W } = useSize<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const clip = useId();
  const sm = W < 560;
  const m = { l: 44, r: sm ? 66 : 88, t: 10, b: 26 };
  const n = dates.length;
  const iw = Math.max(1, W - m.l - m.r), ih = HEIGHT - m.t - m.b;
  const all = [0, ...lines.flatMap((l) => l.v.filter((x): x is number => x != null))];
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.08 || 0.5;
  const X = (i: number) => m.l + (n > 1 ? i / (n - 1) : 1) * iw;
  const Y = (v: number) => m.t + ((hi + pad - v) / (hi - lo + 2 * pad)) * ih;
  const pts = (l: Line) => l.v.flatMap((v, i) => (v == null ? [] : [[X(i), Y(v)] as const]));
  const lastOf = (l: Line) => l.v.findLast((x) => x != null) ?? 0;
  const [you, index] = [lines.find((l) => l.id === "you"), lines.find((l) => l.id === "index")];
  const band = you && index && pts(index).length > 1;
  const back = (l: Line) => linePath(pts(l).slice().reverse()).replace("M", "L");
  const labels = lines.map((l) => ({ ...l, last: lastOf(l), y: Y(lastOf(l)) })).sort((a, b) => a.y - b.y);
  if (labels.length === 2 && labels[1].y - labels[0].y < LABEL_GAP) {
    const mid = Math.max(m.t + LABEL_GAP / 2 + 6, Math.min((labels[0].y + labels[1].y) / 2, HEIGHT - m.b - LABEL_GAP / 2 - 8));
    labels[0].y = mid - LABEL_GAP / 2;
    labels[1].y = mid + LABEL_GAP / 2;
  }
  // Nhãn trục hoành: đầu, cuối và các mốc giữa cách nhau ít nhất 78px
  const want = Math.max(2, Math.min(5, Math.floor(iw / 96)));
  const marks = [...new Set(Array.from({ length: want }, (_, k) => Math.round((k / (want - 1)) * (n - 1))))];
  const move = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + step)));
  };
  return (
    <div ref={ref} className={cx("relative min-w-0", CHART_BOX)}>
      {W > 0 && (
        <svg width={W} height={HEIGHT} role="img" tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)}
          aria-label={`Thay đổi từ ${fmtDate(dates[0])} tới ${fmtDate(dates[n - 1])}: ${lines.map((l) => `${l.name} ${fmtChangePct(lastOf(l))}`).join(", ")}. Dùng phím mũi tên để xem từng phiên.`}
          className="block overflow-visible rounded-md text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-pos">
          {niceRange(lo, hi, 4).filter((v) => v >= lo - pad && v <= hi + pad).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={m.l + iw} y1={Y(v)} y2={Y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-grid"} />
              <text x={m.l - 9} y={Y(v) + 4} textAnchor="end" className="fill-muted">{fmtDec1(v)}%</text>
            </g>
          ))}
          {marks.map((i, k) => (
            <text key={i} x={X(i)} y={HEIGHT - 4} textAnchor={k === 0 ? "start" : "middle"} className="fill-muted">{fmtDateShort(dates[i])}</text>
          ))}
          {band && (
            <>
              <defs>
                <clipPath id={`${clip}a`}><path d={`${linePath(pts(index))}L${m.l + iw} 0L${m.l} 0Z`} /></clipPath>
                <clipPath id={`${clip}b`}><path d={`${linePath(pts(index))}L${m.l + iw} ${HEIGHT}L${m.l} ${HEIGHT}Z`} /></clipPath>
              </defs>
              <path d={`${linePath(pts(you))}${back(index)}Z`} clipPath={`url(#${clip}a)`} className="fill-pos" opacity={0.16} />
              <path d={`${linePath(pts(you))}${back(index)}Z`} clipPath={`url(#${clip}b)`} className="fill-neg" opacity={0.16} />
            </>
          )}
          {[...lines].reverse().map((l) => (
            <g key={l.id}>
              <path d={linePath(pts(l))} fill="none" strokeWidth={l.width} strokeLinejoin="round" className={l.line} />
              <circle cx={X(n - 1)} cy={Y(lastOf(l))} r={4} strokeWidth={2} className={cx(l.dot, "stroke-bg")} />
            </g>
          ))}
          {labels.map((l) => (
            <g key={l.id}>
              <text x={m.l + iw + 11} y={l.y - 2} className={l.id === "you" ? "fill-fg font-semibold" : "fill-muted"}>{l.name}</text>
              <text x={m.l + iw + 11} y={l.y + 14} className={cx("text-[13px] font-semibold", l.id === "you" ? "fill-fg" : "fill-fg-2")}>{fmtChangePct(l.last)}</text>
            </g>
          ))}
          {at != null && at < n && (
            <g>
              <line x1={X(at)} x2={X(at)} y1={m.t} y2={m.t + ih} className="stroke-muted" />
              {lines.map((l) => l.v[at] != null && <circle key={l.id} cx={X(at)} cy={Y(l.v[at]!)} r={4} strokeWidth={2} className={cx(l.dot, "stroke-bg")} />)}
            </g>
          )}
          <rect x={m.l} y={0} width={iw} height={HEIGHT} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} className="touch-pan-y" />
        </svg>
      )}
      {at != null && at < n && W > 0 && (
        <ChartTip x={X(at)} y={m.t} w={W}>
          <span className="font-semibold text-fg">{fmtDate(dates[at])}</span>
          {lines.map((l) => <TipRow key={l.id} label={l.name} value={fmtChangePct(l.v[at])} />)}
          {closes && <TipRow label="Điểm" value={fmtRatio(closes[at])} />}
        </ChartTip>
      )}
    </div>
  );
}

const INDEX_LINE = { id: "index", name: "VN-Index", line: "stroke-muted", dot: "fill-muted", width: 1.75 } as const;

function gapText(nav: TodayNav): string {
  const gap = nav.kpi.gap_pct;
  const from = nav.series[0] ? fmtDate(nav.series[0].date) : null;
  if (gap == null || !from) return "Chưa đủ số liệu để so với VN-Index.";
  if (gap === 0) return `Từ ${from}, bạn đi ngang với VN-Index.`;
  return `Từ ${from}, bạn ${gap > 0 ? "tốt hơn" : "kém hơn"} VN-Index ${fmtDec2(Math.abs(gap))} điểm %.`;
}

export function NavCompare({ account, asOf }: { account: TodayAccount; asOf: string }) {
  const [period, setPeriod] = useState<PaperAssetPeriod>(account.period);
  const [other, setOther] = useState<{ period: PaperAssetPeriod; nav: TodayNav } | null>(null);
  const [failed, setFailed] = useState<PaperAssetPeriod | null>(null);
  const [retry, setRetry] = useState(0);
  const own = period === account.period;
  useEffect(() => {
    if (own || !account.traded) return;
    const c = new AbortController();
    getPaperAssets(period, null, c.signal)
      .then((a) => { setOther({ period, nav: a }); setFailed(null); })
      .catch(() => { if (!c.signal.aborted) setFailed(period); });
    return () => c.abort();
  }, [period, own, account.traded, asOf, retry]);

  const nav = own ? account.nav : other ? other.nav : account.nav;
  const waiting = !own && other?.period !== period && failed !== period;
  const day = account.day_session && account.day_session !== asOf.slice(0, 10) ? ` phiên ${fmtDateShort(account.day_session)}` : " hôm nay";
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="m-0 text-sm text-muted">Tổng tài sản giả lập</p>
          <p className="m-0 text-[32px] leading-none font-semibold tracking-tight text-fg tabular-nums sm:text-[40px]">{fmtMoney(account.total)}</p>
          <p className="m-0 min-h-5 text-sm text-fg-2 tabular-nums">
            {account.positions > 0 && account.day_pnl_vnd != null
              ? <><span className={cx("font-semibold", pnlTone(account.day_pnl_vnd))}>{fmtPnl(account.day_pnl_vnd, account.day_pnl_pct)}</span>{day}</>
              : "Chưa giữ mã nào."}
            {account.cash_pct != null && account.positions > 0 && <span className="text-muted">, tiền mặt {fmtDec1(account.cash_pct)}%</span>}
          </p>
        </div>
        {account.traded
          ? <div className={cx("max-w-full", waiting && "opacity-80")}><Segmented label="Kỳ so sánh" value={period} onChange={setPeriod} options={PERIODS} /></div>
          : <Link href={PAPER_BOARD_HREF} className={BUTTON_LINK.ghost}>Chọn mã để mua thử</Link>}
      </div>
      {account.traded && nav && nav.series.length > 1 ? (
        <div className={cx("transition-opacity duration-150", waiting && "opacity-50")} aria-busy={waiting}>
          <Chart dates={nav.series.map((p) => p.date)} lines={[
            { id: "you", name: "Bạn", v: nav.series.map((p) => p.pct), line: "stroke-fg", dot: "fill-fg", width: 2.5 },
            { ...INDEX_LINE, v: nav.series.map((p) => p.index_pct) },
          ]} />
        </div>
      ) : account.index.length > 1 ? (
        <Chart dates={account.index.map((p) => p.date)} closes={account.index.map((p) => p.close)} lines={[{ ...INDEX_LINE, v: account.index.map((p) => p.pct) }]} />
      ) : (
        <div className={cx("flex items-center justify-center rounded-lg bg-sunken px-6 text-center text-sm text-fg-2", CHART_BOX)}>
          {account.traded ? "Biểu đồ hiện từ phiên thứ hai sau lệnh khớp đầu tiên." : "Chưa có dữ liệu VN-Index để vẽ."}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4">
        <p role={failed === period ? "alert" : undefined} className="m-0 text-sm text-pretty text-fg-2 tabular-nums">
          {failed === period ? "Chưa tải được kỳ này, biểu đồ đang giữ kỳ trước."
            : account.traded && nav ? gapText(nav)
              : `Đây là VN-Index ${account.index.length} phiên qua. Từ lệnh khớp đầu tiên, đường của bạn hiện cạnh chỉ số.`}
        </p>
        {failed === period && <button type="button" onClick={() => { setFailed(null); setRetry((n) => n + 1); }}
          className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg">Thử lại</button>}
        </div>
        {account.traded && <MoreLink href={PAPER_ASSETS_HREF}>Xem tài sản</MoreLink>}
      </div>
    </div>
  );
}
