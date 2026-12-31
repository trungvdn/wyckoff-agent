"use client";

// Dải 4 chỉ số trên tab Bảng giá (#85, docs/paper-trading.md#thẻ-chỉ-số): VNINDEX, VN30, VN100, UPCOMINDEX từ
// /api/market/indices-intraday (wyckoff/market_indices.py). Mỗi ô: điểm và thay đổi, đường điểm 09:00–15:00 (bỏ giờ nghỉ
// trưa) bằng SVG với nét đứt tại tham chiếu và cột khối lượng, hàng dưới là độ rộng (thanh trần, tăng, đứng, giảm, sàn),
// giá trị, trạng thái phiên và công tắc Phút | Ngày (nến ngày 60 phiên từ `/api/market/indices-daily`). Bấm tên chỉ số
// lọc rổ tương ứng ở bảng dưới. Chiều cao cố định cả lúc tải và lỗi để bảng bên dưới không bị đẩy.
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMarketIndexDaily, getMarketIndices } from "@/lib/api";
import { memoryMarketIndices, rememberMarketIndices, storedMarketIndices } from "@/lib/marketIntradayCache";
import { fmtCompactShares, fmtCompactVnd, fmtDate, fmtInt, fmtPct2, fmtPrice, fmtSignedDec2 } from "@/lib/format";
import type { MarketIndexCard, MarketIndexDaily, MarketIndexDailyCandle, MarketIndices, PaperBoardGroup } from "@/lib/types";

const REFRESH_MS = 30_000;
// Có thẻ lấy số từ luồng WebSocket DNSE (`source: "realtime"`): server cập nhật 5 giây một lần trong RAM, gọi 10 giây
const LIVE_REFRESH_MS = 10_000;
// Trước giờ mở cửa (08:30–09:00 thứ 2 – thứ 6, theo `as_of` của server): gọi lại 60 giây một lần để thẻ tự sang phiên
// mới lúc 09:00 mà không cần tải lại trang
const PRE_OPEN_MS = 60_000;

function preOpen(asOf: string | undefined): boolean {
  const m = asOf?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return false;
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  const minute = +m[4] * 60 + +m[5];
  return day >= 1 && day <= 5 && minute >= 8 * 60 + 30 && minute < 9 * 60;
}
/** Một ô của dải chỉ số: biểu đồ 64px và hàng độ rộng 20px, cao cố định cả khi đang tải hay lỗi. */
const CELL = "flex w-[336px] shrink-0 snap-start flex-col gap-1.5 border-l border-line px-3 py-2.5 first:border-l-0 xl:w-auto xl:min-w-0";
const NBSP = String.fromCharCode(160);
// Khung biểu đồ của từng thẻ, chọn bằng công tắc Phút | Ngày (mặc định Phút)
type ChartMode = "minute" | "day";
const IDS: MarketIndexCard["id"][] = ["VNINDEX", "VN30", "VN100", "UPCOMINDEX"];

// Trục giờ: 09:00–11:30 (150 phút) nối thẳng 13:00–15:00 (120 phút), tổng 270 đơn vị
export const MORNING = 150;
export const SPAN = 270;
const W = 270;
const H = 96;
const LINE_H = 68;      // vùng đường điểm 0..68
const VOL_TOP = 74;     // vùng cột khối lượng 74..96

export function slot(t: string): number {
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
    // Không có cả nến hôm nay lẫn nến phiên trước (server đã lùi về phiên liền trước khi hôm nay chưa có nến): chỉ còn
    // nét đứt tham chiếu giữa khung kèm nhãn điểm
    if (ref == null) {
      return <div className="flex h-full items-center justify-center text-xs text-faint">Chưa có dữ liệu trong phiên</div>;
    }
    const mid = LINE_H / 2;
    return (
      <>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
          <line x1={MORNING} x2={MORNING} y1="0" y2={H} className="stroke-line" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2={W} y1={mid} y2={mid} className="stroke-ref" strokeDasharray="3 3" strokeOpacity="0.7" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="pointer-events-none absolute right-0 rounded-sm bg-surface/80 px-1 font-mono text-[10px] leading-4 text-ref tabular-nums"
          style={{ top: `${(mid / H) * 100}%`, transform: "translateY(-110%)" }}>
          {fmtPrice(ref)}
        </span>
      </>
    );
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
    </>
  );
}

// Chế độ Ngày: nến OHLC từng phiên (thân và bấc), cột khối lượng phía dưới. Tăng `text-pos`, giảm `text-neg`, đứng `text-ref`.
// Class viết đủ (không ghép chuỗi) để Tailwind quét được.
const CANDLE_TONE = {
  up: { line: "stroke-pos", body: "fill-pos", vol: "fill-pos-dim" },
  down: { line: "stroke-neg", body: "fill-neg", vol: "fill-neg-dim" },
  flat: { line: "stroke-ref", body: "fill-ref", vol: "fill-ref/40" },
} as const;

function DayChart({ candles, failed }: { candles: MarketIndexDailyCandle[] | null; failed: boolean }) {
  if (candles == null) {
    // Đang tải: giữ khung cao 96px để bảng bên dưới không bị đẩy
    return failed ? <div className="flex h-full items-center justify-center text-xs text-faint">Chưa có dữ liệu ngày</div>
      : <Skeleton className="h-full w-full" />;
  }
  if (candles.length === 0) {
    return <div className="flex h-full items-center justify-center text-xs text-faint">Chưa có dữ liệu ngày</div>;
  }
  const n = candles.length;
  const slot = W / n;
  const bodyW = Math.max(1, slot * 0.6);
  let lo = Math.min(...candles.map((c) => c.low));
  let hi = Math.max(...candles.map((c) => c.high));
  const pad = (hi - lo) * 0.1 || Math.max(hi * 0.001, 0.5);
  lo -= pad;
  hi += pad;
  const y = (v: number) => 2 + (1 - (v - lo) / (hi - lo)) * (LINE_H - 4);
  const vmax = Math.max(...candles.map((c) => c.volume), 1);
  const r2 = (v: number) => Math.round(v * 100) / 100;   // tọa độ SVG, không phải số hiển thị
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
      {candles.map((c, i) => {
        const cx = r2(slot * (i + 0.5));
        const tone = c.close > c.open ? CANDLE_TONE.up : c.close < c.open ? CANDLE_TONE.down : CANDLE_TONE.flat;
        const top = y(Math.max(c.open, c.close));
        const bodyH = Math.max(1, y(Math.min(c.open, c.close)) - top);
        const volH = Math.max(1, (c.volume / vmax) * (H - VOL_TOP));
        return (
          <g key={c.date}>
            <title>{`${fmtDate(c.date)} · Mở ${fmtPrice(c.open)} · Cao ${fmtPrice(c.high)} · Thấp ${fmtPrice(c.low)} · Đóng ${fmtPrice(c.close)} · KL ${fmtCompactShares(c.volume)}${NBSP}CP`}</title>
            <line x1={cx} x2={cx} y1={r2(y(c.high))} y2={r2(y(c.low))} className={tone.line} strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <rect x={r2(cx - bodyW / 2)} y={r2(top)} width={r2(bodyW)} height={r2(bodyH)} className={tone.body} />
            <rect x={r2(cx - bodyW / 2)} y={r2(H - volH)} width={r2(bodyW)} height={r2(volH)} className={tone.vol} />
          </g>
        );
      })}
    </svg>
  );
}

function IndexCard({ card, bucket, active, onPick, mode, onMode, candles, dailyFailed }: {
  card: MarketIndexCard; bucket: number; active: boolean; onPick: (g: PaperBoardGroup) => void;
  mode: ChartMode; onMode: (m: ChartMode) => void; candles: MarketIndexDailyCandle[] | null; dailyFailed: boolean;
}) {
  const b = card.breadth;
  const lastDay = candles && candles.length > 0 ? candles[candles.length - 1] : undefined;
  // Chưa có điểm trong phiên mà có tham chiếu (đóng cửa phiên trước): hiện điểm tham chiếu màu vàng, ghi rõ "TC"
  const atRef = card.current_index == null && card.ref_index != null;
  // Đầu phiên nến hôm nay chưa về: server trả đường điểm của phiên liền trước, số là đóng cửa phiên đó (TC hôm nay)
  const prev = card.previous_session;
  const desc = card.current_index != null
    ? `${card.id}${prev ? ` phiên trước ${fmtDate(card.points_day)}` : ""} ${fmtPrice(card.current_index)} điểm, ${fmtSignedDec2(card.change)} (${fmtPct2(card.change_pct)}) so với tham chiếu ${fmtPrice(card.ref_index)}`
    : atRef ? `${card.id}: chưa có điểm trong phiên, tham chiếu ${fmtPrice(card.ref_index)} điểm`
      : `${card.id}: chưa có dữ liệu trong phiên`;
  // Nhãn chữ (Chưa cập nhật, Phiên trước, Đóng cửa) nằm góc biểu đồ: đặt ở hàng dưới thì đẩy nút Phút, Ngày sang thẻ bên cạnh
  const liveDot = !card.stale && !card.previous_session && card.session_status === "live";
  const counted = card.breadth_session != null;   // chưa có số mã tăng giảm (luồng mới có nến phút): hiện "—", không hiện 0
  const span = { advances: b.advances - b.ceilings, declines: b.declines - b.floors };   // số tăng, giảm đã gồm trần, sàn
  return (
    <article aria-label={card.id} className={cx(CELL, active && "shadow-[inset_0_2px_0_var(--color-attn)]")}>
      <div className="flex min-w-0 items-stretch gap-3">
        <div className="flex w-[148px] shrink-0 flex-col font-mono tabular-nums">
          <div className="flex items-baseline justify-between gap-2">
          <button type="button" onClick={() => onPick(card.group)} aria-pressed={active}
            title={`Lọc bảng giá theo ${card.group.startsWith("vn") ? "rổ" : "sàn"} ${card.group.toUpperCase()}`}
            className="relative w-fit cursor-pointer rounded font-sans text-[13px] leading-5 font-semibold text-fg-2 underline-offset-4 before:absolute before:-inset-x-2 before:-inset-y-1.5 before:content-[''] max-sm:before:-inset-y-3 hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-pos">
            {card.id}
          </button>
          {!atRef && card.ref_index != null && <span className="text-xs text-ref" title="Tham chiếu: đóng cửa phiên trước"><span className="sr-only">Tham chiếu </span>{fmtPrice(card.ref_index)}</span>}
          </div>
          {atRef ? (
            <span className="truncate text-ref" title="Chưa có điểm khớp trong phiên: đang hiện điểm tham chiếu (đóng cửa phiên trước)">
              <span className="block text-lg leading-6 font-semibold">{fmtPrice(card.ref_index)}</span>
              <span className="font-sans text-xs text-muted">Tham chiếu</span>
            </span>
          ) : (
            <span className={cx("truncate", tone(card.change))}
              title={prev ? `Đóng cửa phiên ${fmtDate(card.points_day)} (tham chiếu hôm nay); nến phút hôm nay của DNSE chưa về` : undefined}>
              <span className="block text-lg leading-6 font-semibold">{fmtPrice(card.current_index)}</span>
              <span className="block truncate text-xs leading-5">{fmtSignedDec2(card.change)}{NBSP}({fmtPct2(card.change_pct)})</span>
            </span>
          )}
        </div>
        <div role="img" aria-label={mode === "day"
          ? (lastDay ? `${card.id} ${candles?.length ?? 0} phiên gần nhất, đến ${fmtDate(lastDay.date)}: đóng cửa ${fmtPrice(lastDay.close)}` : `${card.id}: chưa có dữ liệu ngày`)
          : desc} className="relative h-16 min-w-0 flex-1 overflow-hidden">
          {mode === "day" ? <DayChart candles={candles} failed={dailyFailed} /> : <Chart card={card} bucket={bucket} />}
          {!liveDot && <span className="absolute top-0 right-0 flex rounded bg-surface/85 leading-4"><Status card={card} /></span>}
        </div>
      </div>
      <div className="flex h-5 items-center gap-2 font-mono text-xs whitespace-nowrap tabular-nums"
        title={card.source === "realtime" && card.breadth_session
          ? "Số mã tăng, đứng, giảm trong phiên (DNSE)" : `Đếm trên giá cuối phiên${card.breadth_session ? ` ${fmtDate(card.breadth_session)}` : ""} các mã của bảng`}>
        <span className="text-pos" title={counted ? `${fmtInt(b.advances)} mã tăng, trong đó ${fmtInt(b.ceilings)} mã trần` : "Chưa có số mã tăng"}><span aria-hidden="true">▲</span><span className="sr-only">Tăng </span>{counted ? fmtInt(b.advances) : "—"}</span>
        <span aria-hidden="true" className="flex h-1 min-w-6 flex-1 gap-px overflow-hidden rounded-full bg-line">
          {([["bg-ceiling", b.ceilings], ["bg-pos", span.advances], ["bg-ref", b.unchanged], ["bg-neg", span.declines], ["bg-floor", b.floors]] as const)
            .map(([cls, n]) => n > 0 && <span key={cls} className={cls} style={{ flexGrow: n, flexBasis: 0 }} />)}
        </span>
        {counted && <span className="sr-only">Đứng giá {fmtInt(b.unchanged)}, trần {fmtInt(b.ceilings)}, sàn {fmtInt(b.floors)}</span>}
        <span className="text-neg" title={counted ? `${fmtInt(b.declines)} mã giảm, trong đó ${fmtInt(b.floors)} mã sàn` : "Chưa có số mã giảm"}><span aria-hidden="true">▼</span><span className="sr-only">Giảm </span>{counted ? fmtInt(b.declines) : "—"}</span>
        <span className="text-fg-2" title={`${card.value_estimated ? "Giá trị ước tính: tổng giá đóng cửa × khối lượng các mã trong rổ" : "Tổng giá trị giao dịch trong phiên (khớp lệnh và thỏa thuận, DNSE)"}${card.total_volume == null ? "" : `. Khối lượng ${fmtCompactShares(card.total_volume)}${NBSP}CP`}`}>
          {card.total_value == null ? "—" : `${card.value_estimated ? `≈${NBSP}` : ""}${fmtCompactVnd(Math.round(card.total_value / 1e9) * 1e9, true)}`}
        </span>
        {liveDot && <Status card={card} />}
        <span role="group" aria-label={`Khung biểu đồ ${card.id}`} className="flex shrink-0 rounded border border-line font-sans leading-4">
          {(["minute", "day"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => onMode(m)} title={m === "minute" ? "Biểu đồ trong phiên" : "Nến ngày 60 phiên"}
              className={cx("relative cursor-pointer px-1.5 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] max-sm:px-2 max-sm:before:-inset-y-3 focus-visible:outline-2 focus-visible:outline-pos", mode === m ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>
              {m === "minute" ? "Phút" : "Ngày"}
            </button>
          ))}
        </span>
      </div>
    </article>
  );
}

function Status({ card }: { card: MarketIndexCard }) {
  if (card.stale) return <span className="shrink-0 font-sans text-[11px] text-muted" title="Chưa tải được số mới từ DNSE, đang hiện số cũ">Chưa cập nhật</span>;
  if (card.previous_session) {
    return (
      <span className="shrink-0 rounded bg-ref/15 px-1 font-sans text-[11px] text-ref"
        title={`Đang hiện phiên ${fmtDate(card.points_day)}: nến phút hôm nay của DNSE chưa về (trễ khoảng 20 phút đầu phiên), thẻ tự chuyển khi có`}>
        Phiên trước
      </span>
    );
  }
  if (card.session_status === "live") {
    return (
      <span className="flex shrink-0 items-center gap-1 font-sans text-[11px] text-pos"
        title={card.source === "realtime" ? "Số trong phiên từ luồng WebSocket DNSE, cập nhật 5 giây một lần" : "Nến phút DNSE (có thể trễ vài chục phút)"}>
        <span aria-hidden="true" className="size-1.5 rounded-full bg-pos motion-safe:animate-pulse" /><span className="sr-only">Trực tiếp</span>
      </span>
    );
  }
  return <span className="shrink-0 font-sans text-[11px] text-muted">Đóng cửa</span>;
}

function CardSkeleton({ id, failed }: { id: string; failed: boolean }) {
  return (
    <article aria-label={id} className={CELL}>
      <div className="flex min-w-0 items-stretch gap-3">
        <div className="flex h-16 w-[148px] shrink-0 flex-col">
          <span className="text-[13px] leading-5 font-semibold text-fg-2">{id}</span>
          {failed ? <span className="text-lg leading-6 text-muted">—</span> : <><Skeleton className="my-1 h-4 w-24" /><Skeleton className="my-1 h-3 w-28" /></>}
        </div>
        {failed ? <div className="flex h-16 flex-1 items-center justify-center text-xs text-muted">Chưa tải được, tự thử lại</div> : <Skeleton className="h-16 flex-1" />}
      </div>
      {failed ? <div className="h-5" /> : <Skeleton className="my-1 h-3" />}
    </article>
  );
}

const noSubscribe = () => () => {};

export function IndexCards({ group, onPick }: { group: PaperBoardGroup; onPick: (g: PaperBoardGroup) => void }) {
  // Vẽ ngay bản đã tải (lib/marketIntradayCache.ts): trong bộ nhớ khi đổi trang trong app; sau khi tải lại trang hoặc
  // đăng nhập lại thì bản của hôm nay trong sessionStorage, đọc lúc gắn (đọc khi vẽ đầu sẽ lệch với bản server dựng)
  const [loaded, setData] = useState<MarketIndices | null>(null);
  // Thanh chỉ số trên cùng có thể tải xong trước khi khung này gắn: lần vẽ đầu vẫn phải trống như bản server dựng
  const memory = useSyncExternalStore(noSubscribe, memoryMarketIndices, () => null);
  const data = loaded ?? memory;
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  const live = data?.session_status === "live";
  // Chế độ Ngày từng thẻ; nến ngày chỉ tải khi có thẻ đang ở Ngày, tải lại mỗi 30 giây khi trong phiên (nến hôm nay đổi)
  const [modes, setModes] = useState<Partial<Record<MarketIndexCard["id"], ChartMode>>>({});
  const [daily, setDaily] = useState<MarketIndexDaily | null>(null);
  const [dailyError, setDailyError] = useState(false);
  const [dailyTick, setDailyTick] = useState(0);
  const anyDay = IDS.some((id) => modes[id] === "day");

  useEffect(() => {
    if (!anyDay) return;
    const ctl = new AbortController();
    getMarketIndexDaily(ctl.signal)
      .then((d) => { setDaily(d); setDailyError(false); })
      .catch(() => { if (!ctl.signal.aborted) setDailyError(true); });
    return () => ctl.abort();
  }, [anyDay, dailyTick]);

  useEffect(() => {
    if (!anyDay || !live) return;
    const id = window.setInterval(() => { if (document.visibilityState === "visible") setDailyTick((t) => t + 1); }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [anyDay, live]);

  useEffect(() => {
    const ctl = new AbortController();
    if (tick === 0) {
      const stored = storedMarketIndices();
      if (stored) queueMicrotask(() => { if (!ctl.signal.aborted) setData((cur) => cur ?? stored); });
    }
    getMarketIndices(ctl.signal)
      .then((d) => { rememberMarketIndices(d); setData(d); setError(false); })
      .catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
  }, [tick]);

  // Trong phiên gọi lại 30 giây một lần (server đệm 60 giây nên DNSE vẫn chỉ bị gọi mỗi phút): đầu phiên nến phút chỉ số
  // về trễ khoảng 20 phút, thẻ giữ tham chiếu và tự hiện điểm khi nến đầu tiên về
  const waitOpen = !live && preOpen(data?.as_of);
  const streaming = live && !!data?.indices.some((c) => c.source === "realtime");
  useEffect(() => {
    if (!live && !waitOpen && !error) return;
    const id = window.setInterval(() => { if (document.visibilityState === "visible") setTick((t) => t + 1); },
      streaming ? LIVE_REFRESH_MS : live ? REFRESH_MS : PRE_OPEN_MS);
    return () => window.clearInterval(id);
  }, [live, waitOpen, streaming, error]);

  const cards = data ? IDS.map((id) => data.indices.find((c) => c.id === id)).filter((c): c is MarketIndexCard => !!c) : null;
  return (
    <section aria-label="Chỉ số thị trường" aria-busy={(!data && !error) || undefined} className="overflow-hidden rounded-lg border border-line bg-surface">
      {/* Dưới 1280px: một hàng vuốt ngang, để bảng giá bên dưới vẫn ở trong màn hình đầu */}
      <div className="relative flex snap-x overflow-x-auto [scrollbar-width:none] xl:grid xl:grid-cols-4">
        {cards ? cards.map((c) => (
          <IndexCard key={c.id} card={c} bucket={data!.bucket_minutes} active={group === c.group} onPick={onPick}
            mode={modes[c.id] ?? "minute"} onMode={(m) => setModes((cur) => ({ ...cur, [c.id]: m }))}
            candles={daily ? (daily.indices.find((x) => x.id === c.id)?.candles ?? []) : null}
            dailyFailed={dailyError && !daily} />
        )) : IDS.map((id) => <CardSkeleton key={id} id={id} failed={error} />)}
      </div>
    </section>
  );
}
