"use client";

// Thẻ 4 chỉ số trên tab Bảng giá (#85, docs/paper-trading.md#thẻ-chỉ-số): VNINDEX, VN30, HNX30, HNXINDEX từ
// /api/market/indices-intraday (wyckoff/market_indices.py). Mỗi thẻ: đường điểm 09:00–15:00 (bỏ giờ nghỉ trưa) bằng
// SVG, nét đứt tại tham chiếu, đoạn trên tham chiếu xanh, dưới đỏ (cắt bằng clipPath), cột khối lượng phía dưới; 3 hàng
// số: điểm và thay đổi, khối lượng và giá trị, độ rộng và trạng thái phiên. Bấm tên chỉ số lọc rổ tương ứng ở bảng dưới.
// Chiều cao cố định cả lúc đang tải (Skeleton) để bảng bên dưới không bị đẩy. Trong phiên tự tải lại 30 giây một lần.
import { useEffect, useId, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMarketIndices } from "@/lib/api";
import { fmtCompactShares, fmtCompactVnd, fmtDate, fmtInt, fmtPct2, fmtPrice, fmtSignedDec2 } from "@/lib/format";
import type { MarketIndexCard, MarketIndices, PaperBoardGroup } from "@/lib/types";

const REFRESH_MS = 30_000;
const NBSP = String.fromCharCode(160);
const IDS: MarketIndexCard["id"][] = ["VNINDEX", "VN30", "HNX30", "HNXINDEX"];

// Trục giờ: 09:00–11:30 (150 phút) nối thẳng 13:00–15:00 (120 phút), tổng 270 đơn vị
const MORNING = 150;
const SPAN = 270;
const W = 270;
const H = 96;
const LINE_H = 68;      // vùng đường điểm 0..68
const VOL_TOP = 74;     // vùng cột khối lượng 74..96

function slot(t: string): number {
  const [h, m] = t.split(":").map(Number);
  const min = h * 60 + m - 9 * 60;
  if (min <= MORNING) return Math.max(0, min);
  return Math.min(SPAN, MORNING + Math.max(0, min - 240));
}

const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");

function Chart({ card, bucket }: { card: MarketIndexCard; bucket: number }) {
  const uid = useId().replace(/:/g, "");
  const pts = card.points;
  const ref = card.ref_index;
  if (pts.length === 0) {
    return <div className="flex h-full items-center justify-center text-xs text-faint">Chưa có dữ liệu trong phiên</div>;
  }
  const values = pts.map((p) => p.index);
  if (ref != null) values.push(ref);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const pad = (hi - lo) * 0.1 || Math.max(hi * 0.001, 0.5);
  lo -= pad;
  hi += pad;
  const y = (v: number) => 2 + (1 - (v - lo) / (hi - lo)) * (LINE_H - 4);
  const xs = pts.map((p) => slot(p.t) + bucket / 2);
  const r2 = (v: number) => Math.round(v * 100) / 100;   // tọa độ SVG, không phải số hiển thị
  const line = pts.map((p, i) => `${i ? "L" : "M"}${r2(xs[i])},${r2(y(p.index))}`).join(" ");
  const refY = ref != null ? y(ref) : null;
  const vmax = Math.max(...pts.map((p) => p.volume), 1);
  const barW = Math.max(1, bucket - 1);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
        {refY != null && (
          <defs>
            <clipPath id={`${uid}-up`}><rect x="0" y="0" width={W} height={refY} /></clipPath>
            <clipPath id={`${uid}-dn`}><rect x="0" y={refY} width={W} height={H - refY} /></clipPath>
          </defs>
        )}
        <line x1={MORNING} x2={MORNING} y1="0" y2={H} className="stroke-line" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => {
          const h = Math.max(1, (p.volume / vmax) * (H - VOL_TOP));
          const up = i === 0 ? (ref == null || p.index >= ref) : p.index >= pts[i - 1].index;
          return <rect key={p.t} x={xs[i] - barW / 2} y={H - h} width={barW} height={h} className={up ? "fill-pos-dim" : "fill-neg-dim"} />;
        })}
        {refY != null && (
          <line x1="0" x2={W} y1={refY} y2={refY} className="stroke-ref" strokeDasharray="3 3" strokeOpacity="0.7" vectorEffect="non-scaling-stroke" />
        )}
        {refY != null ? (
          <>
            <path d={line} fill="none" className="stroke-pos" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${uid}-up)`} />
            <path d={line} fill="none" className="stroke-neg" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${uid}-dn)`} />
          </>
        ) : (
          <path d={line} fill="none" className="stroke-fg-2" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {refY != null && (
        // Nhãn tham chiếu bằng HTML để chữ không bị kéo giãn theo SVG; đặt sát mép phải, trên hoặc dưới nét đứt
        <span className="pointer-events-none absolute right-0 rounded-sm bg-surface/80 px-1 font-mono text-[10px] leading-4 text-ref tabular-nums"
          style={{ top: `${Math.min(Math.max((refY / H) * 100, 0), 100)}%`, transform: refY / H > 0.5 ? "translateY(-110%)" : "translateY(10%)" }}>
          {fmtPrice(ref)}
        </span>
      )}
    </>
  );
}

function IndexCard({ card, bucket, active, onPick }: {
  card: MarketIndexCard; bucket: number; active: boolean; onPick: (g: PaperBoardGroup) => void;
}) {
  const b = card.breadth;
  const desc = card.current_index == null ? `${card.id}: chưa có dữ liệu trong phiên`
    : `${card.id} ${fmtPrice(card.current_index)} điểm, ${fmtSignedDec2(card.change)} (${fmtPct2(card.change_pct)}) so với tham chiếu ${fmtPrice(card.ref_index)}`;
  return (
    <article aria-label={card.id} className={cx("flex min-w-0 flex-col gap-2 rounded-xl border bg-surface p-3 transition-colors",
      active ? "border-pos/60" : "border-line")}>
      <div role="img" aria-label={desc} className="relative h-[96px] overflow-hidden">
        <Chart card={card} bucket={bucket} />
      </div>
      <div className="flex flex-col gap-1 font-mono text-xs tabular-nums">
        <div className="flex items-baseline justify-between gap-2">
          <button type="button" onClick={() => onPick(card.group)} aria-pressed={active}
            title={`Lọc bảng giá theo ${card.group === "vn30" ? "rổ VN30" : `sàn ${card.group.toUpperCase()}`}`}
            className={cx("-mx-1 cursor-pointer rounded px-1 max-sm:-my-3 max-sm:py-3 font-sans text-[13px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-pos",
              active ? "text-pos-hover" : "text-fg")}>
            {card.id}
          </button>
          <span className={cx("truncate text-right", tone(card.change))}>
            <span className="text-[13px] font-semibold">{fmtPrice(card.current_index)}</span>
            {" "}{fmtSignedDec2(card.change)}{NBSP}({fmtPct2(card.change_pct)})
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2 text-fg-2">
          <span className="truncate" title="Tổng khối lượng khớp của chỉ số trong phiên (DNSE)">
            {card.total_volume == null ? "—" : `${fmtCompactShares(card.total_volume)}${NBSP}CP`}
          </span>
          <span className="truncate text-right" title="Ước tính: tổng giá đóng cửa × khối lượng các mã trong rổ">
            {card.total_value == null ? "—" : `≈${NBSP}${fmtCompactVnd(card.total_value, true)}`}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 gap-2 truncate">
            <span className="text-pos" title="Số mã tăng (trong đó tăng trần)"><span aria-hidden="true">↑</span><span className="sr-only">Tăng</span>{NBSP}{fmtInt(b.advances)} <span className="text-ceiling">({fmtInt(b.ceilings)})</span></span>
            <span className="text-ref" title="Số mã đứng giá"><span aria-hidden="true">—</span><span className="sr-only">Đứng giá</span>{NBSP}{fmtInt(b.unchanged)}</span>
            <span className="text-neg" title="Số mã giảm (trong đó giảm sàn)"><span aria-hidden="true">↓</span><span className="sr-only">Giảm</span>{NBSP}{fmtInt(b.declines)} <span className="text-floor">({fmtInt(b.floors)})</span></span>
          </span>
          <Status card={card} />
        </div>
      </div>
    </article>
  );
}

function Status({ card }: { card: MarketIndexCard }) {
  if (card.stale) return <span className="shrink-0 font-sans text-[11px] text-muted" title="Chưa tải được số mới từ DNSE, đang hiện số cũ">Chưa cập nhật</span>;
  if (card.session_status === "live") {
    return (
      <span className="flex shrink-0 items-center gap-1 font-sans text-[11px] text-pos">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-pos motion-safe:animate-pulse" />Trực tiếp
      </span>
    );
  }
  return <span className="shrink-0 font-sans text-[11px] text-muted">Đóng cửa</span>;
}

function CardSkeleton({ id, failed }: { id: string; failed: boolean }) {
  if (failed) {
    // Lỗi tải: giữ đúng khung thẻ để bảng bên dưới không nhảy, không nhấp nháy như đang tải
    return (
      <article aria-label={id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface p-3">
        <div className="flex h-[96px] items-center justify-center text-xs text-faint">Chưa có số liệu</div>
        <div className="flex flex-col gap-1 font-mono text-xs tabular-nums">
          <div className="flex items-baseline justify-between gap-2"><span className="font-sans text-[13px] font-semibold text-fg">{id}</span><span className="text-[13px] text-muted">—</span></div>
          <div className="text-muted">—</div>
          <div className="text-muted">—</div>
        </div>
      </article>
    );
  }
  return (
    <article aria-label={id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface p-3">
      <Skeleton className="h-[96px]" />
      <div className="flex flex-col gap-1 text-xs">
        <Skeleton className="my-0.5 h-[15px]" />
        <Skeleton className="my-0.5 h-3" />
        <Skeleton className="my-0.5 h-3" />
      </div>
    </article>
  );
}

export function IndexCards({ group, onPick }: { group: PaperBoardGroup; onPick: (g: PaperBoardGroup) => void }) {
  const [data, setData] = useState<MarketIndices | null>(null);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  const live = data?.session_status === "live";

  useEffect(() => {
    const ctl = new AbortController();
    getMarketIndices(ctl.signal)
      .then((d) => { setData(d); setError(false); })
      .catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
  }, [tick]);

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => { if (document.visibilityState === "visible") setTick((t) => t + 1); }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [live]);

  const cards = data ? IDS.map((id) => data.indices.find((c) => c.id === id)).filter((c): c is MarketIndexCard => !!c) : null;
  const breadthDay = data?.indices[0]?.breadth_session ?? null;
  const differ = data != null && breadthDay !== data.session_day;
  return (
    <section aria-label="Chỉ số thị trường" aria-busy={!data || undefined} className="flex flex-col gap-1.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards ? cards.map((c) => (
          <IndexCard key={c.id} card={c} bucket={data!.bucket_minutes} active={group === c.group} onPick={onPick} />
        )) : IDS.map((id) => <CardSkeleton key={id} id={id} failed={error} />)}
      </div>
      <p className="m-0 flex h-4 items-center gap-1 truncate text-[11px] text-muted">
        {error && !data ? <span className="text-neg">Không tải được chỉ số thị trường.</span> : data ? (
          <>
            <span className="truncate">
              Điểm phiên {fmtDate(data.session_day)}, nến {data.bucket_minutes} phút từ DNSE<span className="max-sm:hidden"> · độ rộng và giá trị
              {differ && breadthDay ? <> theo giá cuối phiên {fmtDate(breadthDay)}</> : null} tính trên các mã của bảng giá</span>
            </span>
            <HelpTip term="Chỉ số thị trường" icon>
              Đường điểm và khối lượng là nến {data.bucket_minutes} phút của chỉ số từ DNSE; khối lượng chỉ số của DNSE thấp
              hơn số của sàn khoảng 7%. Tăng, đứng, giảm (trần, sàn trong ngoặc) đếm trên giá cuối phiên các mã trong bảng giá:
              VNINDEX là sàn HOSE, HNXINDEX là sàn HNX, VN30 và HNX30 là rổ cấu hình sẵn. Giá trị là ước tính (≈) bằng tổng
              giá đóng cửa × khối lượng, giá đã điều chỉnh nên có thể lệch số của sàn. Bấm tên chỉ số để lọc bảng giá.
            </HelpTip>
          </>
        ) : null}
      </p>
    </section>
  );
}
