"use client";

// Phần trong phiên của thẻ Thị trường ở trang Hôm nay: đường VN-Index 09:00–15:00 dạng vùng, độ rộng sàn HOSE và ba thẻ
// chỉ số nhỏ (HNX-Index, VN30, HNX30), cùng nguồn /api/market/indices-intraday với thẻ chỉ số ở Bảng giá. Chưa có điểm
// trong phiên thì vẽ đóng cửa 20 phiên gần nhất. Chiều cao cố định cả lúc tải để thẻ không giật.
import { useEffect, useId, useState, type ReactNode } from "react";
import { MORNING, SPAN, slot } from "@/components/paper/IndexCards";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMarketIndices } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2, fmtPrice, fmtSignedDec2 } from "@/lib/format";
import type { MarketIndexCard, MarketIndices } from "@/lib/types";

const REFRESH_MS = 30_000;
const TILES: { id: MarketIndexCard["id"]; name: string }[] = [
  { id: "HNXINDEX", name: "HNX-Index" },
  { id: "VN30", name: "VN30" },
  { id: "HNX30", name: "HNX30" },
];

const W = 300;
const H = 100;

const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");
const arrow = (x: number | null) => (x == null || x === 0 ? "" : x > 0 ? "▲ " : "▼ ");

/** Đường vùng: `xs` 0..W, giá trị theo thang riêng; `ref` vẽ nét đứt (tham chiếu). */
function Area({ xs, ys, refValue, label, up }: { xs: number[]; ys: number[]; refValue: number | null; label: string; up: boolean }) {
  const uid = useId().replace(/:/g, "");
  const all = refValue != null ? [...ys, refValue] : ys;
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const pad = (hi - lo) * 0.12 || Math.max(hi * 0.001, 0.5);
  lo -= pad;
  hi += pad;
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * (H - 8);
  const r2 = (v: number) => Math.round(v * 100) / 100;   // tọa độ SVG, không phải số hiển thị
  const line = ys.map((v, i) => `${i ? "L" : "M"}${r2(xs[i])},${r2(y(v))}`).join(" ");
  const area = `${line} L${r2(xs.at(-1)!)},${H} L${r2(xs[0])},${H} Z`;
  const color = up ? "text-pos" : "text-neg";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className={cx("absolute inset-0 size-full", color)}>
      <defs>
        <linearGradient id={`${uid}-fill`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {refValue != null && (
        <line x1="0" x2={W} y1={y(refValue)} y2={y(refValue)} className="stroke-ref" strokeOpacity="0.6" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      )}
      <path d={area} fill={`url(#${uid}-fill)`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Axis({ labels }: { labels: { at: number; text: string }[] }) {
  return (
    <div aria-hidden="true" className="relative h-4 font-mono text-[11px] text-muted tabular-nums">
      {labels.map((l, i) => (
        <span key={l.text} className="absolute top-0 whitespace-nowrap"
          style={{ left: `${(l.at / W) * 100}%`, transform: i === 0 ? "none" : i === labels.length - 1 ? "translateX(-100%)" : "translateX(-50%)" }}>
          {l.text}
        </span>
      ))}
    </div>
  );
}

function IntradayChart({ card, sessionDay, fallback }: { card: MarketIndexCard | null; sessionDay: string | null; fallback: { t: string; c: number }[] }) {
  const pts = card?.points ?? [];
  if (card && pts.length >= 2) {
    const xs = pts.map((p) => (slot(p.t) / SPAN) * W);
    const last = pts.at(-1)!.index;
    const up = card.ref_index == null ? last >= pts[0].index : last >= card.ref_index;
    return (
      <>
        <div className="relative h-24 sm:h-28">
          <Area xs={xs} ys={pts.map((p) => p.index)} refValue={card.ref_index} up={up}
            label={`VN-Index trong phiên ${fmtDate(sessionDay)}: ${fmtPrice(pts[0].index)} lúc ${pts[0].t}, ${fmtPrice(last)} lúc ${pts.at(-1)!.t}; nét đứt là tham chiếu ${fmtPrice(card.ref_index)}`} />
        </div>
        <Axis labels={[{ at: 0, text: "09:00" }, { at: (MORNING / SPAN) * W, text: "11:30" }, { at: W, text: "15:00" }]} />
      </>
    );
  }
  if (fallback.length >= 2) {
    const xs = fallback.map((_, i) => (i / (fallback.length - 1)) * W);
    const cs = fallback.map((b) => b.c);
    return (
      <>
        <div className="relative h-24 sm:h-28">
          <Area xs={xs} ys={cs} refValue={null} up={cs.at(-1)! >= cs[0]}
            label={`VN-Index đóng cửa ${fallback.length} phiên từ ${fmtDate(fallback[0].t)} tới ${fmtDate(fallback.at(-1)!.t)}: ${fmtPrice(cs[0])} tới ${fmtPrice(cs.at(-1))}`} />
        </div>
        <Axis labels={[{ at: 0, text: fmtDateShort(fallback[0].t) }, { at: W, text: `${fmtDateShort(fallback.at(-1)!.t)} · ${fmtInt(fallback.length)} phiên` }]} />
      </>
    );
  }
  return <div className="flex h-[112px] items-center justify-center text-xs text-faint sm:h-[128px]">Chưa có dữ liệu để vẽ</div>;
}

/** Một chỉ số phụ dưới đồ thị: tên, điểm, thay đổi; chiều cao cố định cả lúc tải. Điện thoại hẹp: một dòng ngang
 *  (tên trái, số phải) để số không bị cắt; từ 480px: ba cột cạnh nhau. */
function Tile({ name, card }: { name: string; card: MarketIndexCard | null | undefined }) {
  return (
    <div className="grid h-12 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 min-[480px]:h-[68px] min-[480px]:grid-cols-1 min-[480px]:content-center min-[480px]:gap-y-0.5 min-[480px]:px-4 min-[480px]:first:pl-0">
      <dt className="row-span-2 truncate text-[13px] text-fg-2 min-[480px]:row-span-1 min-[480px]:text-xs min-[480px]:text-muted">{name}</dt>
      {card === undefined ? (
        <>
          <dd className="m-0 justify-self-end min-[480px]:justify-self-start"><Skeleton className="h-4 w-20" /></dd>
          <dd className="m-0 justify-self-end min-[480px]:justify-self-start"><Skeleton className="h-3 w-24" /></dd>
        </>
      ) : (
        <>
          <dd className="m-0 text-right font-mono text-[15px] font-semibold text-fg tabular-nums min-[480px]:text-left min-[480px]:text-base">{fmtPrice(card?.current_index)}</dd>
          <dd className={cx("m-0 truncate text-right font-mono text-xs tabular-nums min-[480px]:text-left", tone(card?.change ?? null))}>
            {card?.change == null ? "Chưa có số trong phiên" : <>{arrow(card.change)}{fmtSignedDec2(card.change)} ({fmtPct2(card.change_pct)})</>}
          </dd>
        </>
      )}
    </div>
  );
}

/** `summary`: số VN-Index, thay đổi và nhãn xu hướng do server dựng; phần này thêm độ rộng bên dưới, đồ thị bên phải và
 *  hàng thẻ chỉ số. */
export function TodayMarketLive({ summary, fallback }: { summary: ReactNode; fallback: { t: string; c: number }[] }) {
  // undefined: đang tải; null: không tải được
  const [data, setData] = useState<MarketIndices | null | undefined>(undefined);
  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      getMarketIndices(ctrl.signal).then((d) => {
        setData(d);
        if (d.session_status === "live") timer = setTimeout(load, REFRESH_MS);
      }).catch(() => { if (!ctrl.signal.aborted) setData((prev) => prev ?? null); });
    };
    load();
    return () => { ctrl.abort(); clearTimeout(timer); };
  }, []);
  const byId = (id: MarketIndexCard["id"]) => (data === undefined ? undefined : data?.indices.find((c) => c.id === id) ?? null);
  const vn = byId("VNINDEX");
  const b = vn?.breadth;
  return (
    <>
      <div className="grid grid-cols-1 items-center gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          {summary}
          <p className="m-0 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-fg-2">
            {vn === undefined ? <Skeleton className="h-3.5 w-56" /> : b && vn?.breadth_session ? (
              <>
                <span><span className="font-mono font-semibold text-pos tabular-nums">{fmtInt(b.advances)}</span> mã tăng</span>
                <span aria-hidden="true" className="text-faint">•</span>
                <span><span className="font-mono font-semibold text-neg tabular-nums">{fmtInt(b.declines)}</span> mã giảm</span>
                <span aria-hidden="true" className="text-faint">•</span>
                <span><span className="font-mono font-semibold text-ref tabular-nums">{fmtInt(b.unchanged)}</span> mã tham chiếu</span>
                <span className="text-xs text-muted">(HOSE, phiên {fmtDate(vn.breadth_session)})</span>
              </>
            ) : (
              <span className="text-muted">Chưa có độ rộng thị trường trong phiên.</span>
            )}
          </p>
        </div>
        <div className="min-w-0">
          {vn === undefined ? <Skeleton className="h-[112px] w-full rounded-lg sm:h-[128px]" /> : <IntradayChart card={vn} sessionDay={data?.session_day ?? null} fallback={fallback} />}
        </div>
      </div>
      <dl aria-label="Chỉ số khác" className="m-0 grid grid-cols-1 divide-y divide-line border-t border-line min-[480px]:grid-cols-3 min-[480px]:divide-x min-[480px]:divide-y-0 min-[480px]:pt-1">
        {TILES.map((t) => <Tile key={t.id} name={t.name} card={byId(t.id)} />)}
      </dl>
    </>
  );
}
