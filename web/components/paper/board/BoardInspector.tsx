"use client";

// Ngăn chi tiết mã của Bảng giá: giá, nến ngày 60 phiên, thước biên độ, 3 bước giá, thống kê phiên và nút Mua, Bán (sang Đặt
// lệnh). Số trong phiên lấy từ chính dòng của bảng nên luôn khớp với bảng; nến là phiên đã đóng, nét đứt là giá hiện tại.
import { Star, X } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperCandles } from "@/lib/api";
import { fmtBoardChange, fmtBoardPrice, fmtChangePct, fmtCompactShares, fmtCompactVnd, fmtDate, fmtDateShort, fmtInt, fmtNetShares, fmtPctInt } from "@/lib/format";
import type { PaperBoardLevel, PaperBoardRow, PaperCandles } from "@/lib/types";
import { BandTrack, HeldTag } from "./BoardMarks";
import { tone, type Send } from "./boardModel";

type Candle = PaperCandles["candles"][number];
const cache = new Map<string, { at: number; rows: Candle[] }>();     // dữ liệu thị trường, chỉ đổi khi server đồng bộ giá
const CACHE_MS = 10 * 60_000;
const cached = (s: string) => { const hit = cache.get(s); return hit && Date.now() - hit.at < CACHE_MS ? hit.rows : null; };
const WAIT_MS = 120;     // lướt nhanh bằng phím mũi tên thì không tải nến của từng mã đi qua

const W = 320, H = 150, PLOT = 272, VOL = 28;

const Candles = memo(function Candles({ rows, price, symbol }: { rows: Candle[]; price: number | null; symbol: string }) {
  const [at, setAt] = useState<number | null>(null);
  const hi = Math.max(...rows.map((c) => c.h), price ?? -Infinity);
  const lo = Math.min(...rows.map((c) => c.l), price ?? Infinity);
  const vmax = Math.max(...rows.map((c) => c.v), 1);
  const y = (v: number) => 6 + ((hi - v) / (hi - lo || 1)) * (H - VOL - 16);
  const step = PLOT / rows.length;
  const hover = at == null ? null : rows[at];
  const last = rows[rows.length - 1];
  return (
    <figure className="m-0">
      <figcaption className="h-5 truncate font-mono text-xs text-muted tabular-nums">
        {hover ? <>{fmtDateShort(hover.t)} <span className="text-fg-2">M {fmtBoardPrice(hover.o)} C {fmtBoardPrice(hover.h)} T {fmtBoardPrice(hover.l)} Đ {fmtBoardPrice(hover.c)}</span></>
          : <span className="font-sans">{fmtInt(rows.length)} phiên tới {fmtDate(last.t)}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="block h-auto w-full"
        aria-label={`Nến ngày ${symbol}, ${rows.length} phiên tới ${fmtDate(last.t)}: cao nhất ${fmtBoardPrice(Math.max(...rows.map((c) => c.h)))}, thấp nhất ${fmtBoardPrice(Math.min(...rows.map((c) => c.l)))}`}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const i = Math.floor((((e.clientX - b.left) / b.width) * W) / step);
          setAt(i >= 0 && i < rows.length ? i : null);
        }} onPointerLeave={() => setAt(null)}>
        {[hi, (hi + lo) / 2, lo].map((v, i) => (
          <g key={i}>
            <line x1="0" x2={PLOT} y1={y(v)} y2={y(v)} className="stroke-grid" />
            <text x={W} y={y(v) + 3.5} textAnchor="end" className="fill-muted font-mono text-[10px]">{fmtBoardPrice(v)}</text>
          </g>
        ))}
        {rows.map((c, i) => {
          const x = i * step + step / 2;
          const top = y(Math.max(c.o, c.c));
          const vol = (c.v / vmax) * VOL;
          return (
            <g key={c.t} className={c.c > c.o ? "fill-pos stroke-pos" : c.c < c.o ? "fill-neg stroke-neg" : "fill-ref stroke-ref"}>
              <line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} />
              <rect stroke="none" x={x - step * 0.34} width={step * 0.68} y={top} height={Math.max(1, y(Math.min(c.o, c.c)) - top)} />
              <rect stroke="none" opacity="0.35" x={x - step * 0.34} width={step * 0.68} y={H - vol} height={vol} />
            </g>
          );
        })}
        {price != null && <line x1="0" x2={PLOT} y1={y(price)} y2={y(price)} className="stroke-fg-2" strokeDasharray="2 3" />}
        {at != null && <line x1={at * step + step / 2} x2={at * step + step / 2} y1="0" y2={H} className="stroke-faint" />}
      </svg>
    </figure>
  );
});

function useCandles(symbol: string) {
  const [state, setState] = useState<{ symbol: string; rows: Candle[] | null; failed: boolean }>({ symbol, rows: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (cached(symbol)) return;
    const ctl = new AbortController();
    const id = window.setTimeout(() => {
      getPaperCandles(symbol, ctl.signal)
        .then((d) => { cache.set(symbol, { at: Date.now(), rows: d.candles }); setState({ symbol, rows: d.candles, failed: false }); })
        .catch(() => { if (!ctl.signal.aborted) setState({ symbol, rows: null, failed: true }); });
    }, WAIT_MS);
    return () => { window.clearTimeout(id); ctl.abort(); };
  }, [symbol, attempt]);
  const own = state.symbol === symbol ? state : null;
  return { rows: own?.rows ?? cached(symbol), failed: own?.failed ?? false,
    retry: () => { setState({ symbol, rows: null, failed: false }); setAttempt((n) => n + 1); } };
}

function LadderCell({ x, side, max, symbol, onSend }: { x: PaperBoardLevel | undefined; side: "bid" | "offer"; max: number; symbol: string; onSend: Send }) {
  if (!x || x.price == null) return <span className="flex h-7 items-center justify-center rounded bg-sunken text-faint">-</span>;
  const price = <span className={cx("relative font-medium", tone(x.state))}>{fmtBoardPrice(x.price)}</span>;
  const qty = <span className="relative text-fg-2">{x.qty == null ? "-" : fmtInt(x.qty)}</span>;
  return (
    <button type="button" onClick={() => onSend(symbol, undefined, x.price ?? undefined)} title="Đặt lệnh với giá này"
      aria-label={`${side === "bid" ? "Bên mua" : "Bên bán"} giá ${fmtBoardPrice(x.price)}, khối lượng ${x.qty == null ? "chưa có" : fmtInt(x.qty)}. Đặt lệnh với giá này`}
      className="relative flex h-7 cursor-pointer items-center justify-between overflow-hidden rounded bg-sunken px-2 hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos max-wide:h-11">
      <span aria-hidden="true" className={cx("absolute inset-y-0 opacity-15", side === "bid" ? "right-0 bg-pos" : "left-0 bg-neg")} style={{ width: `${((x.qty ?? 0) / max) * 100}%` }} />
      {side === "bid" ? <>{qty}{price}</> : <>{price}{qty}</>}
    </button>
  );
}

const Stat = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className="flex h-7 items-center justify-between gap-2 border-b border-grid">
    <dt className="text-muted">{label}</dt>
    <dd className={cx("m-0 truncate font-mono", className ?? "text-fg-2")}>{children}</dd>
  </div>
);

/** Ô NN mua, NN bán: nền xanh, đỏ; vạch đậm dài theo khối lượng, hai ô chung một thang nên bên dài hơn là bên mạnh hơn. */
function ForeignStat({ label, side, qty, max }: { label: string; side: "buy" | "sell"; qty: number | null | undefined; max: number }) {
  if (qty == null) return <Stat label={label}>{fmtCompactShares(qty)}</Stat>;
  const buy = side === "buy";
  return (
    <div className={cx("relative -mx-1.5 flex h-7 items-center justify-between gap-2 overflow-hidden rounded border-b border-surface px-1.5", buy ? "bg-pos-soft" : "bg-neg-soft")}>
      <span aria-hidden="true" className={cx("absolute inset-y-0 opacity-25", buy ? "right-0 bg-pos" : "left-0 bg-neg")} style={{ width: `${(qty / max) * 100}%` }} />
      <dt className="relative text-fg-2">{label}</dt>
      <dd className="relative m-0 truncate font-mono text-fg">{fmtCompactShares(qty)}</dd>
    </div>
  );
}

export function BoardInspector({ r, watched, onWatch, onSend, onClose }: {
  r: PaperBoardRow; watched: boolean; onWatch: (symbol: string) => void; onSend: Send; onClose?: () => void;
}) {
  const { rows, failed, retry } = useCandles(r.symbol);
  const max = Math.max(1, ...[...r.bid, ...r.offer].map((x) => x.qty ?? 0));
  const foreignMax = Math.max(1, r.foreign?.buy ?? 0, r.foreign?.sell ?? 0);
  const cls = tone(r.price_state);
  const depth = r.bid.length > 0 || r.offer.length > 0;
  return (
    <div className="flex h-full min-h-0 flex-col tabular-nums">
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 [scrollbar-width:thin]">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-lg leading-6 font-bold text-fg">{r.symbol}{r.held && <HeldTag className="ml-2 align-middle" />}</h2>
            <p className="m-0 truncate text-xs leading-5 text-muted" title={r.name ?? undefined}>{r.name ?? "—"}</p>
            <p className="m-0 truncate text-xs leading-5 text-muted">{[r.exchange, r.sector].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          <button type="button" onClick={() => onWatch(r.symbol)} aria-pressed={watched} aria-label={`${watched ? "Bỏ theo dõi" : "Theo dõi"} ${r.symbol}`}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-ref focus-visible:outline-2 focus-visible:outline-pos max-wide:size-11">
            <Star aria-hidden="true" className={cx("size-4", watched && "fill-current text-ref")} />
          </button>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Đóng chi tiết"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
              <X aria-hidden="true" className="size-5" />
            </button>
          )}
        </div>
        <p className={cx("m-0 mt-1.5 flex items-baseline gap-2.5 font-mono", cls)}>
          <span className="text-[28px] leading-9 font-semibold tracking-tight">{fmtBoardPrice(r.price)}</span>
          <span className="text-[13px]">{fmtBoardChange(r.change)}</span>
          <span className="text-[13px]">{fmtChangePct(r.change_pct)}</span>
        </p>
        <p className="m-0 h-5 truncate text-xs">
          {r.stale ? <span className="text-sev-warn">Giá phiên {fmtDate(r.session)}, chưa có giá phiên mới</span>
            : <span className="text-muted">{r.live ? (r.price == null ? "Chưa khớp lệnh trong phiên" : "Trực tiếp trong phiên") : `Đóng cửa phiên ${fmtDate(r.session)}`}</span>}
        </p>
        {/* Khung nến giữ đúng tỷ lệ khi tải và khi lỗi để phần bên dưới không nhảy */}
        <div className="mt-1.5">
          {rows ? <Candles rows={rows} price={r.price} symbol={r.symbol} /> : (
            <><div className="h-5" /><div className="aspect-[320/150]">
              {failed ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 rounded-md bg-sunken text-xs text-muted">
                  Chưa tải được biểu đồ
                  <button type="button" onClick={retry} className="h-8 max-wide:h-11 cursor-pointer rounded-md border border-line-strong px-3 text-fg hover:border-muted">Thử lại</button>
                </div>
              ) : <Skeleton className="h-full" />}
            </div></>
          )}
        </div>
        <h3 className="m-0 mt-3 mb-1 text-xs font-semibold text-fg-2">Biên độ trong ngày</h3>
        <BandTrack r={r} />
        <div className="flex justify-between font-mono text-xs">
          <span className="text-floor">{fmtBoardPrice(r.floor)}</span>
          <span className="text-muted">{r.low == null ? "—" : `${fmtBoardPrice(r.low)} – ${fmtBoardPrice(r.high)}`}</span>
          <span className="text-ceiling">{fmtBoardPrice(r.ceiling)}</span>
        </div>
        <h3 className="m-0 mt-3 mb-1.5 text-xs font-semibold text-fg-2">3 bước giá</h3>
        {depth ? (
          <>
            <div className="grid grid-cols-2 gap-x-1.5 gap-y-0.5 font-mono text-[13px]">
              {[0, 1, 2].map((i) => [
                <LadderCell key={`b${i}`} x={r.bid[i]} side="bid" max={max} symbol={r.symbol} onSend={onSend} />,
                <LadderCell key={`o${i}`} x={r.offer[i]} side="offer" max={max} symbol={r.symbol} onSend={onSend} />,
              ])}
            </div>
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>Dư mua <span className="font-mono">{fmtInt(r.bid_total ?? 0)}</span></span>
              <span>Dư bán <span className="font-mono">{fmtInt(r.offer_total ?? 0)}</span></span>
            </div>
          </>
        ) : <p className="m-0 text-xs leading-5 text-muted">Chưa có bước giá của mã này. Bảng giá theo dõi sẵn rổ VN30 và các mã đang được giữ; mã khác xem ở trang Đặt lệnh.</p>}
        <dl className="m-0 mt-2.5 grid grid-cols-2 gap-x-4 text-xs">
          <Stat label="Tổng KL">{fmtCompactShares(r.volume)}</Stat>
          <Stat label="Giá trị ≈">{fmtCompactVnd(r.value, true)}</Stat>
          <Stat label="So TB20">{fmtPctInt(r.volume_pct)}</Stat>
          <Stat label="Tham chiếu" className="text-ref">{fmtBoardPrice(r.ref)}</Stat>
          <ForeignStat label="NN mua" side="buy" qty={r.foreign?.buy} max={foreignMax} />
          <ForeignStat label="NN bán" side="sell" qty={r.foreign?.sell} max={foreignMax} />
          <Stat label="NN ròng" className={!r.foreign_net ? undefined : r.foreign_net > 0 ? "text-pos" : "text-neg"}>{fmtNetShares(r.foreign_net)}</Stat>
          <Stat label="Room">{fmtCompactShares(r.foreign?.room)}</Stat>
        </dl>
      </div>
      <div className="grid flex-none grid-cols-2 gap-2 border-t border-line px-3.5 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <Button onClick={() => onSend(r.symbol, "buy")}>Mua {r.symbol}</Button>
        <Button variant="danger" onClick={() => onSend(r.symbol, "sell")}>Bán {r.symbol}</Button>
        <p className="col-span-2 m-0 text-center text-xs text-muted">Lệnh giả lập bằng tiền ảo, không gửi lên sàn</p>
      </div>
    </div>
  );
}
