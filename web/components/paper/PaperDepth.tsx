"use client";

// Bước giá và lệnh khớp của trang Đặt lệnh (#89, docs/paper-trading.md#bước-giá): cột giữa biểu đồ và phiếu lệnh có 3 mức bán,
// giá khớp, 3 mức mua xếp dọc, tổng dư mua, dư bán; dưới là Lệnh khớp (theo thời gian, theo mức giá) đọc lệnh khớp đã lưu cả
// phiên (wyckoff/ticks.py). Bấm một giá để điền vào ô Giá của phiếu lệnh.
// Dữ liệu realtime DNSE chỉ cho admin trên máy chủ đã bật (WYCKOFF_REALTIME=1) tới khi có thỏa thuận dữ liệu (#48): tài khoản
// khác thấy ảnh chụp cuối phiên và khối Phiên gần nhất. Hỏi lại mỗi 2 giây trong giờ giao dịch khi tab đang hiện.
import { createContext, memo, useContext, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { getDepthSnapshot, getRealtimeDepth, getRealtimeTrades, sharedRealtimeStatus } from "@/lib/api";
import { useFlash } from "@/lib/useFlash";
import { STALE_MS } from "@/lib/useRealtime";
import { fmtBoardPrice, fmtCompactVnd, fmtDate, fmtInt, fmtTime, fmtBoardVolume } from "@/lib/format";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import type { DepthLevel, DepthTick, RealtimeDepth } from "@/lib/types";
import { LoadError } from "./LoadError";
import { Metric, PaperInfo } from "./PaperInfo";

const POLL_MS = 2000;
const STATUS_MS = 60_000;      // ngoài giờ: hỏi lại trạng thái để tự bắt đầu lúc 09:00
export const SYNTHETIC = "DEMO";      // dữ liệu tổng hợp, không có trên sàn
const ROWS = 3;

function subscribeVisibility(f: () => void) {
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}
const visibleSnapshot = () => document.visibilityState === "visible";

/** Trạng thái realtime lần hỏi gần nhất, giữ giữa các lần mở thẻ: đổi trang rồi quay lại không phải chờ hỏi lại mới hiện bảng giá (đỡ nhảy form). */
let known: { enabled: boolean; open: boolean; resolved: boolean } = { enabled: false, open: false, resolved: false };

export type DepthStatus = typeof known;

/** Quyền và giờ realtime của tài khoản: chỉ đổi khi có quyền hay phiên mở, nên nằm ở trang (PaperOverviewView); số bước giá đổi
 *  2 giây một lần nằm ở DepthProvider. */
export function useDepthStatus(on: boolean): DepthStatus {
  const [status, setStatus] = useState<DepthStatus>(known);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      sharedRealtimeStatus()
        .then((s) => {
          if (!alive) return;
          known = { enabled: s.enabled, open: s.market_open, resolved: true };
          setStatus(known);
          if (s.enabled && !s.market_open) timer = setTimeout(check, STATUS_MS);
        })
        .catch(() => {
          if (alive) setStatus({ enabled: false, open: false, resolved: true });   // 403: không phải admin, chưa bật
        });
    };
    check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [on]);
  return status;
}

/** Bước giá đang hiện và cờ `stale` (đang chờ mã mới, số còn của mã cũ): các ô realtime đọc từ đây, nên mỗi lần hỏi lại
 *  (2 giây) chỉ các ô này vẽ lại, không kéo theo cả thẻ và form đặt lệnh. */
interface DepthState { d: RealtimeDepth | null; stale: boolean; sym: string | null; offline: boolean; error: boolean; retry: () => void }
const DepthCtx = createContext<DepthState>({ d: null, stale: false, sym: null, offline: false, error: false, retry: () => {} });

/** Bước giá đang hiện, cho các ô lá ngoài file này (dải giá ở phiếu lệnh). */
export const useDepth = () => useContext(DepthCtx);

/** Hỏi bước giá của mã và giao cho các ô đọc DepthCtx. `children` do trang dựng nên giữ nguyên giữa các lần hỏi.
 *  `status.enabled` false (tài khoản hoặc máy chủ không có quyền realtime): số là ảnh chụp cuối phiên. `paused`: tab Đặt lệnh
 *  đang ẩn, giữ số cuối và không hỏi; hiện lại thì hỏi ngay. */
export function DepthProvider({ symbol, on, status, paused, children }: { symbol: string; on: boolean; status: DepthStatus; paused: boolean; children: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);     // mã không tải được ảnh chụp cuối phiên
  const [attempt, setAttempt] = useState(0);
  const [snap, setSnap] = useState<{ symbol: string; depth: RealtimeDepth } | null>(null);
  const [result, setResult] = useState<{ symbol: string; depth: RealtimeDepth } | null>(null);
  // Mã đang mất kết nối: lần hỏi gần nhất lỗi hoặc quá STALE_MS chưa có kết quả mới; về null khi hỏi lại thành công
  const [offlineSym, setOfflineSym] = useState<string | null>(null);
  const visible = useSyncExternalStore(subscribeVisibility, visibleSnapshot, () => true);
  const allowed = on && symbol !== SYNTHETIC;

  // Không có realtime: một lần ảnh chụp cuối phiên của mã (mọi tài khoản đọc được)
  const snapOn = allowed && status.resolved && !status.enabled;
  useEffect(() => {
    if (!snapOn) return;
    const ctl = new AbortController();
    getDepthSnapshot(symbol, ctl.signal).then((d) => { setSnap({ symbol, depth: d }); setFailed(null); })
      .catch(() => { if (!ctl.signal.aborted) setFailed(symbol); });
    return () => ctl.abort();
  }, [snapOn, symbol, attempt]);

  // Trong phiên: hỏi đều; ngoài phiên: hỏi một lần để xem ảnh chụp cuối ngày
  const active = allowed && status.enabled && visible && !paused;
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let okAt = Date.now();
    let polling = true;
    // Yêu cầu treo không báo lỗi: quá STALE_MS không có kết quả mới thì đánh dấu số đang hiện là số cũ
    const watch = setInterval(() => { if (polling && Date.now() - okAt > STALE_MS) setOfflineSym(symbol); }, 2000);
    const poll = () => {
      getRealtimeDepth(symbol, ctl.signal)
        .then((d) => {
          okAt = Date.now();
          setResult({ symbol, depth: d });
          setOfflineSym(null);
          if (d.status !== "closed" && status.open) timer = setTimeout(poll, POLL_MS);
          else polling = false;     // ngoài giờ: hỏi một lần, không phải mất kết nối
        })
        .catch(() => {
          if (ctl.signal.aborted) return;
          setOfflineSym(symbol);
          timer = setTimeout(poll, POLL_MS * 5);
        });
    };
    poll();
    return () => {
      ctl.abort();
      clearTimeout(timer);
      clearInterval(watch);
    };
  }, [active, symbol, status.open]);

  // Đổi mã: giữ bước giá của mã cũ (làm mờ) tới khi mã mới về, không về trống (Zero-Reset on Symbol Change); DEMO không có.
  const shown = allowed ? (status.enabled ? result : snap) : null;
  const d = shown?.depth ?? null;
  const sym = shown?.symbol ?? null;
  const stale = sym != null && sym !== symbol;
  const offline = active && result != null && offlineSym === symbol;
  // Chưa có số nào của mã này để hiện mà lần tải gần nhất lỗi
  const error = allowed && sym !== symbol && (snapOn ? failed === symbol : offlineSym === symbol);
  const value = useMemo(() => ({ d, stale, sym, offline, error, retry: () => { setFailed(null); setAttempt((n) => n + 1); } }), [d, stale, sym, offline, error]);
  return <DepthCtx.Provider value={value}>{children}</DepthCtx.Provider>;
}

/** Giá tham chiếu, trần, sàn của mã để tô màu giá. */
type Band = Pick<RealtimeDepth, "ref" | "ceiling" | "floor"> | null | undefined;

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** Màu giá theo bảng điện: trần tím, sàn xanh lơ, trên tham chiếu xanh, dưới đỏ, bằng vàng (money.md). */
function tone(price: number | null | undefined, band: Band): string {
  if (price == null || band?.ref == null) return "text-fg";
  if (band.ceiling != null && same(price, band.ceiling)) return "text-ceiling";
  if (band.floor != null && same(price, band.floor)) return "text-floor";
  if (same(price, band.ref)) return "text-ref";
  return price > band.ref ? "text-pos" : "text-neg";
}

function PriceButton({ price, band, onPick, className, plain = false }: {
  price: number | null | undefined;
  band: Band;
  onPick: (p: number) => void;
  className?: string;
  /** Trong khối Giá: cùng độ đậm, lề với các ô số khác, rê chuột thì gạch chân */
  plain?: boolean;
}) {
  if (price == null) return <span className={cx("px-1 font-mono text-faint tabular-nums", plain && "px-0", className)}>—</span>;
  return (
    <button
      type="button"
      onClick={() => onPick(price)}
      aria-label={`Điền giá ${fmtBoardPrice(price)} vào form`}
      className={cx("cursor-pointer rounded font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-pos",
        plain ? "text-left hover:underline" : "px-1 font-semibold hover:bg-sunken", tone(price, band), className)}
    >
      {fmtBoardPrice(price)}
    </button>
  );
}

/** KL ở một mức giá: nền nháy xanh khi tăng, đỏ khi giảm. */
function FlashQty({ qty }: { qty: number | undefined }) {
  const flash = useFlash(qty);
  if (qty == null) return <>—</>;
  return <span key={flash.key} className={cx("-mx-1 rounded px-1", flash.cls === "animate-flash-up" ? "animate-ladder-up" : flash.cls === "animate-flash-down" ? "animate-ladder-down" : undefined)}>{fmtInt(qty)}</span>;
}

/** Thanh hai màu: phần xanh theo tỷ lệ `left` trên tổng. */
function SplitBar({ left, right }: { left: number; right: number }) {
  const sum = left + right;
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
      {sum > 0 && <><div className="bg-pos" style={{ width: `${(left / sum) * 100}%` }} /><div className="flex-1 bg-neg" /></>}
    </div>
  );
}

const STATUS_TEXT: Record<RealtimeDepth["status"], string> = {
  live: "Trực tiếp",
  waiting: "Chờ dữ liệu đầu phiên",
  closed: "Ngoài giờ giao dịch",
};

/** Dòng trạng thái: ngoài giờ có ảnh chụp thì ghi "Chốt phiên 26/11/2026" thay "Ngoài giờ giao dịch"; mất kết nối thì
 *  không bao giờ ghi "Trực tiếp" (số đang hiện là số cuối nhận được). */
function statusText(d: RealtimeDepth | null, offline = false): string {
  if (!d) return "Đang tải…";
  if (offline) return "Mất kết nối, đang thử lại";
  if (d.status === "closed" && d.session_day) return `Chốt phiên ${fmtDate(d.session_day)}`;
  return STATUS_TEXT[d.status];
}

/** Một mức giá: cả dòng là nút điền giá, nền là thanh khối lượng so với mức lớn nhất đang hiện. */
function LadderRow({ level, side, max, band, onPick }: {
  level: DepthLevel | undefined; side: "bid" | "offer"; max: number; band: Band; onPick: (p: number) => void;
}) {
  const row = "relative grid h-[27px] w-full grid-cols-2 items-center px-3 font-mono text-[13px] tabular-nums short:h-[23px] max-wide:h-9";
  if (!level) return <li className={cx(row, "text-faint")}><span>—</span><span className="text-right">—</span></li>;
  return (
    <li>
      <button type="button" onClick={() => onPick(level.price)} aria-label={`Điền giá ${fmtBoardPrice(level.price)} vào form, khối lượng ${side === "bid" ? "mua" : "bán"} ${fmtInt(level.qty)}`}
        className={cx(row, "cursor-pointer hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos")}>
        <span aria-hidden="true" className={cx("absolute inset-y-0.5 right-0 opacity-15 transition-[width] duration-300", side === "bid" ? "bg-pos" : "bg-neg")}
          style={{ width: `${max > 0 ? (level.qty / max) * 100 : 0}%` }} />
        <span className={cx("relative text-left font-semibold", tone(level.price, band))}>{fmtBoardPrice(level.price)}</span>
        <span className="relative text-right text-fg-2"><FlashQty qty={level.qty} /></span>
      </button>
    </li>
  );
}

/** Sổ giá dọc: bán trên (giá tốt nhất sát giá khớp), giá khớp và chênh lệch mua bán ở giữa, mua dưới. Mã chưa về thì giữ mã cũ,
 *  làm mờ và không bấm được; mất kết nối thì mờ nhưng vẫn bấm được. */
function Ladder({ onPick }: { onPick: (p: number) => void }) {
  const { d, stale, sym, offline } = useContext(DepthCtx);
  const bids = Array.from({ length: ROWS }, (_, i) => d?.bid[i]);
  const offers = Array.from({ length: ROWS }, (_, i) => d?.offer[ROWS - 1 - i]);
  const max = Math.max(0, ...[...bids, ...offers].map((x) => x?.qty ?? 0));
  const spread = d?.bid[0] && d.offer[0] ? d.offer[0].price - d.bid[0].price : null;
  const flash = useFlash(stale ? undefined : d?.trade?.price);
  return (
    // key theo mã đang hiện: đổi mã dựng lại nên KL đổi từ mã này sang mã khác không nháy xanh, đỏ
    <div key={sym ?? ""} aria-busy={stale} className={cx("flex-none transition-opacity duration-150", stale && "pointer-events-none", (stale || offline) && "opacity-60")}>
      <div className="flex justify-between px-3 pt-1.5 pb-0.5 text-xs text-muted"><span>Giá bán</span><span>Khối lượng</span></div>
      <ul aria-label="Ba mức giá bán tốt nhất" className="m-0 list-none p-0">{offers.map((x, i) => <LadderRow key={i} level={x} side="offer" max={max} band={d} onPick={onPick} />)}</ul>
      <div className="flex h-[42px] items-center justify-between border-y border-line bg-sunken px-3 short:h-[34px]">
        <span key={flash.key} className={cx("rounded font-mono text-[19px] font-semibold tabular-nums", tone(d?.trade?.price, d), flash.cls)}>{fmtBoardPrice(d?.trade?.price)}</span>
        <span className="text-xs text-muted">Chênh mua bán <span className="font-mono text-fg-2 tabular-nums">{fmtBoardPrice(spread)}</span></span>
      </div>
      <ul aria-label="Ba mức giá mua tốt nhất" className="m-0 list-none p-0">{bids.map((x, i) => <LadderRow key={i} level={x} side="bid" max={max} band={d} onPick={onPick} />)}</ul>
      <div className="flex flex-col gap-1 px-3 pt-1.5 pb-2 text-xs" title={d?.totals_from_levels ? "HOSE không công bố dư mua, dư bán: đây là tổng 3 mức đang hiện" : undefined}>
        <div className="flex justify-between font-mono tabular-nums">
          <span className="text-pos">{fmtBoardVolume(d?.total_bid)}</span>
          <span className="font-sans text-muted">{d?.totals_from_levels ? "Dư 3 mức" : "Dư mua · Dư bán"}</span>
          <span className="text-neg">{fmtBoardVolume(d?.total_offer)}</span>
        </div>
        <SplitBar left={d?.total_bid ?? 0} right={d?.total_offer ?? 0} />
      </div>
    </div>
  );
}

/** Tài khoản không có luồng trực tiếp: số của phiên gần nhất từ ảnh chụp cuối phiên, thay chỗ Lệnh khớp. */
function LastSession() {
  const { d, stale } = useContext(DepthCtx);
  const t = d?.trade;
  const rows: [string, ReactNode][] = [
    ["Khối lượng", fmtBoardVolume(t?.volume)],
    ["Cao nhất", <span key="h" className={tone(t?.high, d)}>{fmtBoardPrice(t?.high)}</span>],
    ["Trung bình", <span key="a" className={tone(t?.avg, d)}>{fmtBoardPrice(t?.avg)}</span>],
    ["Thấp nhất", <span key="l" className={tone(t?.low, d)}>{fmtBoardPrice(t?.low)}</span>],
    ["Nước ngoài mua", fmtBoardVolume(d?.foreign?.buy)],
    ["Nước ngoài bán", fmtBoardVolume(d?.foreign?.sell)],
  ];
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto border-t border-line">
      <h3 className="m-0 px-3 pt-2.5 text-[13px] font-semibold">Phiên gần nhất</h3>
      <dl aria-busy={stale} className={cx("m-0 flex flex-col gap-1.5 px-3 py-2 text-[13px] transition-opacity duration-150", stale && "opacity-60")}>
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="m-0 font-mono tabular-nums">{v}</dd></div>
        ))}
      </dl>
      <p className="m-0 px-3 pb-3 text-xs text-muted">Lệnh khớp trực tiếp chưa mở cho tài khoản này.</p>
    </div>
  );
}

/** Cột Bước giá của bàn giao dịch. `live`: tài khoản có luồng trực tiếp; `on`: tài khoản còn đặt lệnh được. */
export const DepthColumn = memo(function DepthColumn({ symbol, live, on, status, onPick }: {
  symbol: string; live: boolean; on: boolean; status: DepthStatus; onPick: (p: number) => void;
}) {
  const { d, stale, sym, offline, error, retry } = useContext(DepthCtx);
  const none = !on || symbol === SYNTHETIC;
  const loading = !none && !d && !error;
  return (
    <section aria-labelledby="paper-depth-h" className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 flex-none items-center justify-between gap-2 border-b border-line px-3 short:h-9">
        <h2 id="paper-depth-h" className="m-0 text-[13px] font-semibold">Bước giá</h2>
        <span role={offline ? "status" : undefined} className={cx("truncate text-xs", offline ? "text-neg" : d?.status === "live" ? "text-pos" : "text-muted")}>
          {none ? "" : offline && d ? `Mất kết nối · ${d.updated ? fmtTime(d.updated) : "—"}` : error ? "" : statusText(d)}
        </span>
      </div>
      {none ? (
        <p className="m-0 px-4 py-8 text-center text-[13px] text-muted">{on ? `${symbol} là mã tập dùng dữ liệu tổng hợp, không có bước giá trên sàn.` : "Tài khoản chỉ còn xem nên không tải bước giá."}</p>
      ) : error ? (
        <div className="p-3"><LoadError message="Chưa tải được bước giá." className="text-xs" onRetry={retry} /></div>
      ) : loading || !status.resolved ? (
        <div role="status" className="flex flex-col gap-1.5 p-3"><span className="sr-only">Đang tải bước giá…</span>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-5" />)}</div>
      ) : (
        <>
          <Ladder onPick={onPick} />
          {live ? (
            <div aria-busy={stale} className={cx("flex min-h-0 flex-1 flex-col border-t border-line transition-opacity duration-150", stale && "pointer-events-none opacity-60")}>
              <Trades d={d} symbol={sym ?? symbol} onPick={onPick} />
            </div>
          ) : <LastSession />}
        </>
      )}
    </section>
  );
});

/** Ô Khớp, Tổng KL, Tổng GT ở đầu lưới tab Thông tin. */
function LiveLead() {
  const { d } = useContext(DepthCtx);
  const t = d?.trade ?? null;
  // Bảng lệnh khớp chỉ có từ lúc bắt đầu nghe: số này có thể khác giá đóng cửa, khối lượng cả phiên ở biểu đồ, bảng giá.
  // Ghi rõ mốc để người dùng không đọc nhầm là số cả phiên.
  const from = d?.coverage && d.coverage.length > 0 ? fmtTime(d.coverage[0].from) : null;
  const since = from ? `Lệnh khớp từ ${from}` : undefined;
  return (
    <>
      <Metric label="Khớp" sub={since}
        help="Giá của lệnh khớp gần nhất trong dữ liệu đã lưu, màu theo so sánh với giá tham chiếu. Có thể khác giá đóng cửa ở biểu đồ nếu dữ liệu chỉ lưu từ giữa phiên.">
        <span className={cx("font-mono tabular-nums", tone(t?.price, d))}>{fmtBoardPrice(t?.price)}</span>
      </Metric>
      <Metric label="Tổng KL" sub={since} help="Tổng khối lượng khớp trong dữ liệu đã lưu (cổ phiếu); chỉ tính từ lúc bắt đầu lưu, có thể thấp hơn cả phiên.">{fmtBoardVolume(t?.volume)}</Metric>
      <Metric label="Tổng GT" sub={since} help="Tổng giá trị khớp trong dữ liệu đã lưu; chỉ tính từ lúc bắt đầu lưu, có thể thấp hơn cả phiên.">{fmtCompactVnd(t?.value, true)}</Metric>
    </>
  );
}

/** Ô NN mua / bán trước Room ngoại của tab Thông tin. */
function LiveForeign() {
  const { d } = useContext(DepthCtx);
  return (
    <Metric label="NN mua / bán" wrap help="Khối lượng nước ngoài mua và bán trong phiên (cổ phiếu).">
      <span className="flex flex-col gap-0.5 text-sm">
        <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">M </span>{fmtBoardVolume(d?.foreign?.buy)}</span>
        <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">B </span>{fmtBoardVolume(d?.foreign?.sell)}</span>
      </span>
    </Metric>
  );
}

type TapeTab = "time" | "price";

const GAP_SECONDS = 15;    // hai khoảng nghe cách nhau hơn mức này thì báo phần hở

function secondsOf(iso: string): number {
  return new Date(iso).getTime() / 1000;
}

/** Ghi chú phần đã lưu: từ giờ bắt đầu nghe, kèm các khoảng hở giữa hai lần nghe (server trả các khoảng). */
function coverageNote(cov: RealtimeDepth["coverage"] | undefined, day?: string | null): string {
  if (!cov || cov.length === 0) return day ? `Máy chủ không nghe lệnh khớp mã này trong phiên ${fmtDate(day)}.` : "Máy chủ chưa nghe mã này trong phiên hôm nay.";
  const gaps = cov.slice(1).filter((r, i) => secondsOf(r.from) - secondsOf(cov[i].to) > GAP_SECONDS)
    .map((r, i) => `${fmtTime(cov[i].to)}–${fmtTime(r.from)}`);
  return `Lưu từ ${fmtTime(cov[0].from)}${gaps.length ? `, hở ${gaps.join(", ")}` : ""}; DNSE không gửi lại lệnh khớp trước đó.`;
}

/** Một dòng lệnh khớp. Props là giá trị đơn nên `memo` bỏ qua dòng cũ: mỗi lần hỏi lại chỉ dòng mới được vẽ. */
const TapeRow = memo(function TapeRow({ time, side, qty, price, refPrice, ceiling, floor, onPick }: {
  time: string; side: DepthTick["side"]; qty: number; price: number;
  refPrice: number | null; ceiling: number | null; floor: number | null; onPick: (p: number) => void;
}) {
  return (
    <tr>
      <td className="py-0.5 pl-3 text-muted">{fmtTime(time)}</td>
      <td className="px-1 py-0.5"><PriceButton price={price} band={{ ref: refPrice, ceiling, floor }} onPick={onPick} /></td>
      <td title={side ? (side === "buy" ? "Mua chủ động" : "Bán chủ động") : undefined}
        className={cx("py-0.5 pr-3 text-right whitespace-nowrap", side === "buy" ? "text-pos" : side === "sell" ? "text-neg" : "text-fg-2")}>
        {fmtInt(qty)} <span className="font-semibold">{side === "buy" ? "M" : side === "sell" ? "B" : "·"}</span>
      </td>
    </tr>
  );
});

/** Một mức giá ở tab Theo mức giá; `width` là độ dài thanh KL (% so với mức lớn nhất): xanh mua chủ động, đỏ bán chủ động. */
const LevelRow = memo(function LevelRow({ price, qty, buy, sell, width, refPrice, ceiling, floor, onPick }: {
  price: number; qty: number; buy: number; sell: number; width: number;
  refPrice: number | null; ceiling: number | null; floor: number | null; onPick: (p: number) => void;
}) {
  return (
    <tr title={`Mua chủ động ${fmtInt(buy)}, bán chủ động ${fmtInt(sell)}`}>
      <td className="py-0.5 pl-2"><PriceButton price={price} band={{ ref: refPrice, ceiling, floor }} onPick={onPick} /></td>
      <td className="w-full px-1 py-0.5">
        <span aria-hidden="true" className="flex h-2 overflow-hidden rounded-sm bg-fg-2/20" style={{ width: `${width}%` }}>
          <span className="h-full bg-pos" style={{ width: `${qty > 0 ? (buy / qty) * 100 : 0}%` }} />
          <span className="h-full bg-neg" style={{ width: `${qty > 0 ? (sell / qty) * 100 : 0}%` }} />
        </span>
      </td>
      <td className="py-0.5 pr-3 text-right text-fg">{fmtBoardVolume(qty)}</td>
    </tr>
  );
});

function Trades({ d, symbol, onPick }: { d: RealtimeDepth | null; symbol: string; onPick: (p: number) => void }) {
  const [tab, setTab] = useState<TapeTab>("time");
  const [older, setOlder] = useState<{ symbol: string; rows: DepthTick[] }>({ symbol, rows: [] });
  const [loading, setLoading] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const id = useId();
  const maxQty = Math.max(0, ...(d?.price_levels ?? []).map((x) => x.qty));
  // 50 lệnh mới nhất hỏi lại mỗi 2 giây; trang cũ hơn nối sau, bỏ phần đã có trong 50 lệnh đầu
  const head = d?.trades ?? [];
  const last = head.length ? head[head.length - 1].seq : Infinity;
  const rows = [...head, ...(older.symbol === symbol ? older.rows.filter((x) => x.seq < last) : [])];
  const more = rows.length > 0 && rows.length < (d?.count ?? 0);
  const covFrom = d?.coverage && d.coverage.length > 0 ? fmtTime(d.coverage[0].from) : null;
  const partialFrom = covFrom && covFrom > "09:05" ? covFrom : null;

  async function loadMore() {
    setLoading(true);
    setMoreError(null);
    try {
      const page = await getRealtimeTrades(symbol, rows[rows.length - 1].seq);
      setOlder((cur) => ({ symbol, rows: [...(cur.symbol === symbol ? cur.rows : []), ...page.trades] }));
    } catch {
      setMoreError("Không tải được lệnh khớp cũ hơn.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <section aria-label="Lệnh khớp" className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 flex-none items-center justify-between border-b border-line pr-3 pl-1.5">
        <div role="tablist" aria-label="Xem lệnh khớp theo" className="flex text-xs">
          {([["time", "Lệnh khớp"], ["price", "Theo mức giá"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" id={`${id}-${k}`} aria-selected={tab === k} aria-controls={`${id}-panel`} onClick={() => setTab(k)}
              className={cx("h-7 cursor-pointer rounded px-1.5 font-medium whitespace-nowrap transition-colors", tab === k ? "bg-raised text-fg" : "text-muted hover:text-fg")}>
              {label}
            </button>
          ))}
        </div>
        {/* Dữ liệu chỉ lưu từ giữa phiên thì dấu (?) thành cảnh báo để không đọc nhầm là số cả phiên */}
        <span className={cx("inline-flex items-center gap-1 text-xs", partialFrom && "text-notice-warn")}>
          {partialFrom && `từ ${partialFrom.slice(0, 5)}`}
          <HelpTip term="Dữ liệu lệnh khớp" float>
            {partialFrom && `Chỉ có lệnh khớp từ ${partialFrom}, không gồm phần đầu phiên. `}
            {coverageNote(d?.coverage, d?.status === "closed" ? d.session_day : null)} Dữ liệu DNSE, chỉ để tham khảo.
          </HelpTip>
        </span>
      </div>
      {d?.active && (
        <div className="flex flex-none flex-col gap-1 px-3 pt-2 pb-1 text-xs" title="Tổng khối lượng mua chủ động và bán chủ động">
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span className="text-pos">{fmtBoardVolume(d.active.buy)}</span>
            <span className="font-sans text-muted">Chủ động</span>
            <span className="text-neg">{fmtBoardVolume(d.active.sell)}</span>
          </div>
          <SplitBar left={d.active.buy} right={d.active.sell} />
        </div>
      )}
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="scroll-thin min-h-0 flex-1 overflow-y-auto py-1 max-wide:max-h-[420px] max-wide:min-h-[180px]">
        {!d || rows.length === 0 ? (
          <p className="m-0 px-3 py-2 text-xs text-muted">Chưa có lệnh khớp nào trong phiên.</p>
        ) : (
          <table className="w-full border-collapse font-mono text-xs tabular-nums">
            <thead className="sr-only">
              {tab === "time" ? <tr><th scope="col">Giờ</th><th scope="col">Giá khớp</th><th scope="col">Khối lượng, bên chủ động</th></tr>
                : <tr><th scope="col">Giá</th><th scope="col">Mua, bán chủ động</th><th scope="col">Khối lượng</th></tr>}
            </thead>
            <tbody>
              {tab === "time" ? rows.map((x) => (
                <TapeRow key={x.seq} time={x.time} side={x.side} qty={x.qty} price={x.price} onPick={onPick}
                  refPrice={d.ref} ceiling={d.ceiling} floor={d.floor} />
              )) : d.price_levels.map((x) => (
                <LevelRow key={x.price} price={x.price} qty={x.qty} buy={x.buy} sell={x.sell} width={maxQty > 0 ? (x.qty / maxQty) * 100 : 0}
                  refPrice={d.ref} ceiling={d.ceiling} floor={d.floor} onPick={onPick} />
              ))}
              {tab === "time" && more && (
                <tr>
                  <td colSpan={3} className="px-3 py-1.5 text-center font-sans">
                    <button type="button" disabled={loading} onClick={loadMore} className="min-h-6 cursor-pointer text-muted hover:text-fg disabled:cursor-default">
                      {loading ? "Đang tải…" : `Xem thêm (${fmtInt(rows.length)}/${fmtInt(d.count)} lệnh)`}
                    </button>
                    {moreError && <span role="alert" className="block text-neg">{moreError}</span>}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

const InfoBody = memo(PaperInfo);

/** Nội dung tab Thông tin: chỉ vẽ lại phần thân khi Room ngoại đổi; ô giá, KL tự đọc DepthCtx. */
export function InfoPane({ symbol, live: on }: { symbol: string; live: boolean }) {
  const { d, stale } = useContext(DepthCtx);
  const live = useMemo(() => (on ? { lead: <LiveLead />, foreign: <LiveForeign /> } : null), [on]);
  return <InfoBody symbol={symbol} live={live} liveRoom={stale ? undefined : d?.foreign?.room} />;
}
