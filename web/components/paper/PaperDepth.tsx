"use client";

// Bố cục tab Đặt lệnh và Khớp lệnh (#89, docs/paper-trading.md#bước-giá): hàng tab [Biểu đồ] [Khớp lệnh] [Sổ lệnh] [Quy tắc bán] [Thông tin] dưới
// tiêu đề trang; bảng 3 mức giá, Dư mua/Dư bán, Thấp/TB/Cao nằm trong khung Mua / Bán bên phải (luôn hiện), Khớp, KL, GT,
// nước ngoài ở tab Thông tin, tab Khớp lệnh là Lệnh khớp với tab con [Thời gian] [Mức giá] đọc lệnh khớp đã lưu cả phiên
// (wyckoff/ticks.py). Bấm một giá để điền vào ô Giá của khung Mua / Bán.
// Dữ liệu realtime DNSE chỉ cho admin trên máy chủ đã bật (WYCKOFF_REALTIME=1) tới khi có thỏa thuận dữ liệu (#48):
// tài khoản khác nhận 403, thẻ chỉ còn form Đặt lệnh như trước. Hỏi lại mỗi 2 giây trong giờ giao dịch khi tab đang hiện.
import dynamic from "next/dynamic";
import { createContext, memo, useContext, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Card, cx } from "@/components/ui/Card";
import { getDepthSnapshot, getRealtimeDepth, getRealtimeTrades, sharedRealtimeStatus } from "@/lib/api";
import { useFlash } from "@/lib/useFlash";
import { STALE_MS } from "@/lib/useRealtime";
import { fmtBoardPrice, fmtCompactVnd, fmtDate, fmtInt, fmtTime, fmtBoardVolume } from "@/lib/format";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import type { DepthLevel, DepthTick, RealtimeDepth } from "@/lib/types";
import { Metric, PaperInfo } from "./PaperInfo";
import { usePaperTabsSlot } from "./PaperHeader";
import { PaperOrdersPanel } from "./PaperTabShell";
import { PaperWatchPanel } from "./PaperWatchPanel";

const POLL_MS = 2000;
const STATUS_MS = 60_000;      // ngoài giờ: hỏi lại trạng thái để tự bắt đầu lúc 09:00
const SYNTHETIC = "DEMO";      // dữ liệu tổng hợp, không có trên sàn
const ROWS = 3;

function subscribeVisibility(f: () => void) {
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}
const visibleSnapshot = () => document.visibilityState === "visible";

/** Trạng thái realtime lần hỏi gần nhất, giữ giữa các lần mở thẻ: đổi trang rồi quay lại không phải chờ hỏi lại mới hiện bảng giá (đỡ nhảy form). */
let known: { enabled: boolean; open: boolean; resolved: boolean } = { enabled: false, open: false, resolved: false };

type DepthStatus = typeof known;

/** Quyền và giờ realtime của tài khoản: chỉ đổi khi có quyền hay phiên mở, nên nằm ở thẻ (PaperTradeCard); số bước giá đổi
 *  2 giây một lần nằm ở DepthProvider. */
function useDepthStatus(on: boolean): DepthStatus {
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
const DepthCtx = createContext<{ d: RealtimeDepth | null; stale: boolean; sym: string | null; offline: boolean }>({ d: null, stale: false, sym: null, offline: false });

/** Hỏi bước giá của mã và giao cho các ô đọc DepthCtx. `children` do PaperTradeCard dựng nên giữ nguyên giữa các lần hỏi.
 *  `status.enabled` false (tài khoản hoặc máy chủ không có quyền realtime): số là ảnh chụp cuối phiên. `paused`: tab Đặt lệnh
 *  đang ẩn, giữ số cuối và không hỏi; hiện lại thì hỏi ngay. */
function DepthProvider({ symbol, on, status, paused, children }: { symbol: string; on: boolean; status: DepthStatus; paused: boolean; children: ReactNode }) {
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
    getDepthSnapshot(symbol, ctl.signal).then((d) => setSnap({ symbol, depth: d })).catch(() => undefined);
    return () => ctl.abort();
  }, [snapOn, symbol]);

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
  const value = useMemo(() => ({ d, stale, sym, offline }), [d, stale, sym, offline]);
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

/** Chênh lệch giá khớp so với tham chiếu, kiểu bảng điện: `+0.15`, `-0.15`, `0.00`; server trả `change`, thiếu thì tính lại. */
function changeText(price: number, change: number | null, ref: number | null | undefined): string {
  const c = change ?? (ref != null ? price - ref : null);
  if (c == null) return "—";
  if (Math.abs(c) < 1e-9) return fmtBoardPrice(0);
  return `${c > 0 ? "+" : ""}${fmtBoardPrice(c)}`;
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

function SideBadge({ side }: { side: "buy" | "sell" | null }) {
  if (!side) return <span className="text-faint">—</span>;
  return (
    <span
      title={side === "buy" ? "Mua chủ động" : "Bán chủ động"}
      className={cx("inline-flex h-5 w-5 items-center justify-center rounded text-xs font-bold", side === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg")}
    >
      {side === "buy" ? "M" : "B"}
    </span>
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

/** Bảng 3 mức giá mua, bán tốt nhất và thanh Dư mua / Dư bán; `compact` thu hàng lại cho tab Đặt lệnh. */
function DepthLadder({ d, onPick, compact = false, offline = false }: { d: RealtimeDepth | null; onPick: (p: number) => void; compact?: boolean; offline?: boolean }) {
  const rows = Array.from({ length: ROWS }, (_, i) => ({ bid: d?.bid[i] as DepthLevel | undefined, offer: d?.offer[i] as DepthLevel | undefined }));
  const py = compact ? "py-0.5" : "py-1";
  return (
    <div className={cx("flex flex-col", compact ? "gap-1.5" : "gap-3")}>
      <table className="w-full border-collapse text-sm" aria-label="Ba mức giá mua, bán tốt nhất"
        title={`${statusText(d, offline)}${d?.totals_from_levels ? ". HOSE không công bố dư mua, dư bán: số dư là tổng 3 mức đang hiện" : ""}`}>
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="pb-0.5 text-left font-normal">KL mua</th>
            <th scope="col" className="pb-0.5 text-right font-normal">Giá mua</th>
            <th scope="col" className="pb-0.5 pl-3 text-left font-normal">Giá bán</th>
            <th scope="col" className="pb-0.5 text-right font-normal">KL bán</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            // Bước 1 mua đang ở giá trần (dư mua trần), bước 1 bán đang ở giá sàn (dư bán sàn): nền nhạt cho cả hai ô của bên đó
            const bidCeil = i === 0 && r.bid != null && d?.ceiling != null && same(r.bid.price, d.ceiling);
            const offerFloor = i === 0 && r.offer != null && d?.floor != null && same(r.offer.price, d.floor);
            const bidBg = bidCeil ? "bg-ceiling/10" : "";
            const offerBg = offerFloor ? "bg-floor/10" : "";
            return (
              <tr key={i} className="border-t border-line">
                <td title={bidCeil ? "Dư mua trần" : undefined} className={cx(py, "rounded-l pl-1 text-left font-mono text-fg-2 tabular-nums", bidBg)}><FlashQty qty={r.bid?.qty} /></td>
                <td title={bidCeil ? "Dư mua trần" : undefined} className={cx(py, "pr-1 text-right", bidBg)}><PriceButton price={r.bid?.price} band={d} onPick={onPick} /></td>
                <td title={offerFloor ? "Dư bán sàn" : undefined} className={cx(py, "pl-3 text-left", offerBg)}><PriceButton price={r.offer?.price} band={d} onPick={onPick} /></td>
                <td title={offerFloor ? "Dư bán sàn" : undefined} className={cx(py, "rounded-r pr-1 text-right font-mono text-fg-2 tabular-nums", offerBg)}><FlashQty qty={r.offer?.qty} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="flex flex-col gap-1 text-xs">
        <div className="flex justify-between text-muted">
          <span>Dư mua <span className="font-mono text-pos tabular-nums">{fmtBoardVolume(d?.total_bid)}</span></span>
          <span>Dư bán <span className="font-mono text-neg tabular-nums">{fmtBoardVolume(d?.total_offer)}</span></span>
        </div>
        <SplitBar left={d?.total_bid ?? 0} right={d?.total_offer ?? 0} />
        {!compact && d?.totals_from_levels && <span className="text-faint">HOSE không công bố dư mua, dư bán: số trên là tổng 3 mức đang hiện.</span>}
      </div>
    </div>
  );
}

/** Bảng 3 bước giá của tab Đặt lệnh; mã cũ còn hiện thì mờ và không bấm được (giá thuộc mã khác). Mất kết nối thì giữ số
 *  cuối (mờ, vẫn bấm được để điền giá) và dòng ghi dưới bảng nói rõ giờ của số đó. */
const LadderSlot = memo(function LadderSlot({ onPick }: { onPick: (p: number) => void }) {
  const { d, stale, sym, offline } = useContext(DepthCtx);
  return (
    <div aria-busy={stale} className={cx("border-b border-line pb-3 transition-opacity duration-150", stale && "pointer-events-none opacity-60")}>
      {/* key theo mã đang hiện: đổi mã dựng lại bảng nên KL đổi từ mã này sang mã khác không nháy xanh, đỏ */}
      <div className={cx("transition-opacity duration-150", offline && !stale && "opacity-60")}>
        <DepthLadder key={sym ?? ""} d={d} onPick={onPick} compact offline={offline} />
      </div>
      {/* Chỗ cố định một dòng cho trạng thái: ngoài giờ hoặc không có realtime thì đây là ảnh chụp, không phải số trực
          tiếp; mất kết nối thì báo kèm giờ cập nhật gần nhất */}
      <p role={offline ? "status" : undefined} className={cx("m-0 mt-1 min-h-4 truncate text-right text-xs leading-4", offline ? "text-neg" : "text-faint")}>
        {offline && d ? `Mất kết nối · số liệu lúc ${d.updated ? fmtTime(d.updated) : "—"}`
          : d && d.status !== "live" && d.session_day ? `Chốt phiên ${fmtDate(d.session_day)}` : null}
      </p>
    </div>
  );
});

/** Thấp / TB / Cao của phiên: một hàng dưới Tham chiếu / Trần / Sàn của form, cùng lưới 3 cột và cùng chiều cao ô giá. */
const DayStatsSlot = memo(function DayStatsSlot() {
  const { d, stale } = useContext(DepthCtx);
  const t = d?.trade ?? null;
  return (
    <dl aria-label="Giá thấp, trung bình, cao của phiên" aria-busy={stale}
      className={cx("m-0 grid w-full grid-cols-3 gap-2 text-xs transition-opacity duration-150", stale && "opacity-60")}>
      {([["Thấp", t?.low, "items-start text-left"], ["TB", t?.avg, "items-center text-center"], ["Cao", t?.high, "items-end text-right"]] as const).map(([label, price, align]) => (
        <div key={label} className={cx("flex flex-col gap-0.5", align)}>
          <dt className="text-muted">{label}</dt>
          <dd className={cx("m-0 py-0.5 font-mono text-[13px] font-semibold tabular-nums", price == null ? "text-faint" : tone(price, d))}>{fmtBoardPrice(price)}</dd>
        </div>
      ))}
    </dl>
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

/** Dòng lưu ý ngắn dưới Lệnh khớp; đủ giải thích (giờ bắt đầu nghe, khoảng hở) ở tooltip. */
function footNote(cov: RealtimeDepth["coverage"] | undefined): string {
  return cov && cov.length > 0 ? `Dữ liệu DNSE lưu từ ${fmtTime(cov[0].from)} · chỉ để tham khảo` : "Dữ liệu DNSE · chỉ để tham khảo";
}

/** Một dòng lệnh khớp. Props là giá trị đơn nên `memo` bỏ qua dòng cũ: mỗi lần hỏi lại chỉ dòng mới được vẽ. */
const TapeRow = memo(function TapeRow({ time, side, qty, price, change, refPrice, ceiling, floor, onPick }: {
  time: string; side: DepthTick["side"]; qty: number; price: number; change: number | null;
  refPrice: number | null; ceiling: number | null; floor: number | null; onPick: (p: number) => void;
}) {
  const band = { ref: refPrice, ceiling, floor };
  return (
    <tr className="border-t border-line">
      <td className="py-1 font-mono text-fg-2 tabular-nums">{fmtTime(time)}</td>
      <td className="py-1 text-center"><SideBadge side={side} /></td>
      <td className="py-1 text-right font-mono text-fg tabular-nums">{fmtInt(qty)}</td>
      <td className="py-1 text-right"><PriceButton price={price} band={band} onPick={onPick} plain /></td>
      <td className={cx("py-1 text-right font-mono tabular-nums", tone(price, band))}>{changeText(price, change, refPrice)}</td>
    </tr>
  );
});

/** Một mức giá ở tab con Mức giá; `width` là độ dài thanh KL (% so với mức lớn nhất). */
const LevelRow = memo(function LevelRow({ price, qty, buy, sell, width, refPrice, ceiling, floor, onPick }: {
  price: number; qty: number; buy: number; sell: number; width: number;
  refPrice: number | null; ceiling: number | null; floor: number | null; onPick: (p: number) => void;
}) {
  return (
    <tr className="border-t border-line">
      <td className="py-1 pr-2 text-right"><PriceButton price={price} band={{ ref: refPrice, ceiling, floor }} onPick={onPick} plain /></td>
      {/* Volume profile: số KL rồi thanh mảnh 3px ở mép dưới, từ trái sang phải, dài theo mức có KL lớn nhất;
          trong thanh phần xanh là mua chủ động, phần đỏ là bán chủ động (còn lại là lệnh không rõ bên, màu trung tính) */}
      <td className="px-2 pt-1 pb-0.5 text-right">
        <span className="block font-mono text-fg tabular-nums">{fmtInt(qty)}</span>
        <span aria-hidden="true" className="mt-0.5 flex h-[3px] overflow-hidden rounded-full bg-fg-2/20" style={{ width: `${width}%` }}>
          <span className="h-full bg-pos" style={{ width: `${qty > 0 ? (buy / qty) * 100 : 0}%` }} />
          <span className="h-full bg-neg" style={{ width: `${qty > 0 ? (sell / qty) * 100 : 0}%` }} />
        </span>
      </td>
      <td className={cx("px-2 py-1 text-right font-mono tabular-nums", buy > 0 ? "text-pos" : "text-muted")}>{fmtInt(buy)}</td>
      <td className={cx("py-1 pl-2 text-right font-mono tabular-nums", sell > 0 ? "text-neg" : "text-muted")}>{fmtInt(sell)}</td>
    </tr>
  );
});

function Trades({ d, symbol, onPick, offline = false }: { d: RealtimeDepth | null; symbol: string; onPick: (p: number) => void; offline?: boolean }) {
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
    <section aria-label="Lệnh khớp" className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3">
        <div role="tablist" aria-label="Xem lệnh khớp theo" className="flex gap-4 text-sm">
          {([["time", "Thời gian"], ["price", "Mức giá"]] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`${id}-${k}`}
              aria-selected={tab === k}
              aria-controls={`${id}-panel`}
              onClick={() => setTab(k)}
              className={cx("-mb-px inline-flex min-h-10 cursor-pointer items-center border-b-2 transition-colors", tab === k ? "border-pos font-semibold text-fg" : "border-transparent text-muted hover:text-fg")}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="m-0 truncate pb-1 text-xs text-muted" aria-live="polite">
          <span className={offline ? "text-neg" : d?.status === "live" ? "text-pos" : undefined}>{statusText(d, offline)}</span>
          {d?.updated ? ` · ${offline ? "số liệu lúc " : ""}${fmtTime(d.updated)}` : ""}
        </p>
      </div>

      {/* Dữ liệu chỉ lưu từ giữa phiên (sau 09:05): báo ngay đầu bảng để không đọc nhầm tổng, danh sách là cả phiên */}
      {partialFrom && (
        <p role="note" className="m-0 rounded-md border border-notice-warn/40 bg-notice-warn/10 px-2.5 py-1.5 text-xs text-notice-warn">
          Chỉ có lệnh khớp từ {partialFrom}: tổng khối lượng, giá trị và danh sách bên dưới không gồm phần đầu phiên.
        </p>
      )}

      {d?.active && (
        <div className="flex flex-col gap-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5"><SideBadge side="buy" /><span className="font-mono text-fg tabular-nums">{fmtInt(d.active.buy)}</span></span>
            <span className="text-muted">Khớp chủ động</span>
            <span className="flex items-center gap-1.5"><span className="font-mono text-fg tabular-nums">{fmtInt(d.active.sell)}</span><SideBadge side="sell" /></span>
          </div>
          <SplitBar left={d.active.buy} right={d.active.sell} />
        </div>
      )}

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="relative max-h-[28rem] overflow-y-auto pr-2">
        {!d || rows.length === 0 ? (
          <p className="m-0 py-2 text-xs text-muted">{d ? "Chưa có lệnh khớp nào trong phiên." : "Đang tải…"}</p>
        ) : tab === "time" ? (
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr className="text-muted">
                <th scope="col" className="py-1 text-left font-normal">Thời gian</th>
                <th scope="col" title="Bên chủ động của lệnh khớp: M là mua chủ động, B là bán chủ động" className="py-1 text-center font-normal">Chủ động</th>
                <th scope="col" className="py-1 text-right font-normal">KL khớp</th>
                <th scope="col" className="py-1 text-right font-normal">Giá khớp</th>
                <th scope="col" className="py-1 text-right font-normal">+/-</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <TapeRow key={x.seq} time={x.time} side={x.side} qty={x.qty} price={x.price} change={x.change} onPick={onPick}
                  refPrice={d.ref} ceiling={d.ceiling} floor={d.floor} />
              ))}
              {more && (
                <tr className="border-t border-line">
                  <td colSpan={5} className="py-1.5 text-center">
                    <button type="button" disabled={loading} onClick={loadMore}
                      className="cursor-pointer text-xs text-muted hover:text-fg disabled:cursor-default">
                      {loading ? "Đang tải…" : `Xem thêm (${fmtInt(rows.length)}/${fmtInt(d.count)} lệnh)`}
                    </button>
                    {moreError && <span role="alert" className="block text-neg">{moreError}</span>}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr className="text-muted">
                <th scope="col" className="py-1 pr-2 text-right font-normal">Giá</th>
                <th scope="col" className="px-2 py-1 text-right font-normal">KL khớp</th>
                <th scope="col" title="Khối lượng mua chủ động tại mức giá" className="px-2 py-1 text-right font-normal">Mua CĐ</th>
                <th scope="col" title="Khối lượng bán chủ động tại mức giá" className="py-1 pl-2 text-right font-normal">Bán CĐ</th>
              </tr>
            </thead>
            <tbody>
              {d.price_levels.map((x) => (
                <LevelRow key={x.price} price={x.price} qty={x.qty} buy={x.buy} sell={x.sell} width={maxQty > 0 ? (x.qty / maxQty) * 100 : 0}
                  refPrice={d.ref} ceiling={d.ceiling} floor={d.floor} onPick={onPick} />
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="m-0 flex items-center gap-1.5 text-xs text-faint">
        <span>{footNote(d?.coverage)}</span>
        <HelpTip term="Dữ liệu lệnh khớp">
          {coverageNote(d?.coverage, d?.status === "closed" ? d.session_day : null)}
          {" "}Dữ liệu DNSE, chỉ để tham khảo: lệnh giả lập vẫn khớp sau phiên theo giá khớp thật từng phút.
        </HelpTip>
      </p>
    </section>
  );
}

/** Nội dung tab Khớp lệnh: đọc DepthCtx tại đây để mỗi lần hỏi lại không vẽ lại cả thẻ. */
function TradesPane({ symbol, onPick }: { symbol: string; onPick: (p: number) => void }) {
  const { d, stale, sym, offline } = useContext(DepthCtx);
  return (
    <div aria-busy={stale} className={cx("transition-opacity duration-150", stale && "pointer-events-none opacity-60")}>
      {/* Bấm một giá: điền vào ô Giá của khung Mua / Bán bên cạnh */}
      <Trades d={d} symbol={sym ?? symbol} onPick={onPick} offline={offline} />
    </div>
  );
}

const InfoBody = memo(PaperInfo);

/** Nội dung tab Thông tin: chỉ vẽ lại phần thân khi Room ngoại đổi; ô giá, KL tự đọc DepthCtx. */
function InfoPane({ symbol, live }: { symbol: string; live: { lead: ReactNode; foreign: ReactNode } | null }) {
  const { d, stale } = useContext(DepthCtx);
  return <InfoBody symbol={symbol} live={live} liveRoom={stale ? undefined : d?.foreign?.room} />;
}

/** Tab Quy tắc bán ít mở: gói JS riêng, tải khi bấm (hoặc lúc trang rảnh). */
const PaperRulesTab = dynamic(() => import("./PaperRulesTab").then((m) => m.PaperRulesTab), {
  loading: () => <Card aria-busy="true"><div role="status" className="flex flex-col gap-4"><span className="sr-only">Đang tải quy tắc bán…</span><Skeleton className="h-6 w-64" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div></Card>,
});

type MainTab = "order" | "depth" | "info" | "orders" | "rules";

/** Bố cục tab Đặt lệnh (05/12/2026): hàng tab [Biểu đồ] [Khớp lệnh] [Sổ lệnh] [Quy tắc bán] [Thông tin] nằm dưới tiêu đề trang (createPortal vào
 *  chỗ của PaperTabs). Biểu đồ là biểu đồ và danh mục đang nắm giữ (`main`), Khớp lệnh, Thông tin, Sổ lệnh thay chỗ đó ở cột trái; khung
 *  Mua / Bán (`children`) luôn ở cột phải 380px, không còn tab riêng, nên vừa đọc lệnh khớp vừa đặt lệnh được. Không có
 *  nến realtime (#70) thì không có Khớp lệnh. */
export function PaperTradeCard({ symbol, account, onSymbol, live, onPick, focusOrder = 0, rulesVersion = 0, onRulesChanged, onSell, active = true, main, children }: {
  symbol: string;
  /** Tài khoản đang xem (`?tai-khoan=`), cho cột Danh mục và tab Sổ lệnh */
  account: string | null;
  /** Bấm một mã ở cột Danh mục */
  onSymbol: (s: string) => void;
  /** Tăng thì chuyển về tab Biểu đồ (bấm nhãn Chốt lãi / Chốt lỗ ở Danh mục) */
  focusOrder?: number;
  /** Tab Quy tắc bán: tăng khi quy tắc đổi ở nơi khác (tải lại); báo khi tab thêm, sửa, xóa quy tắc */
  rulesVersion?: number;
  onRulesChanged?: () => void;
  /** Tab Quy tắc bán: chọn mã và chuyển khung Đặt lệnh sang chiều Bán */
  onSell?: (s: string) => void;
  /** Tài khoản còn đặt lệnh được (giải đã kết thúc thì không hỏi bước giá) */
  live: boolean;
  /** Hàm ổn định (useCallback): bảng giá và form (`memo`) chỉ vẽ lại khi cần */
  onPick: (price: number) => void;
  /** Tab Đặt lệnh đang hiện; ẩn thì tạm dừng hỏi bước giá và cột Danh mục, không vẽ hàng tab con */
  active?: boolean;
  /** Nội dung tab Biểu đồ ở cột giữa: biểu đồ, danh mục; luôn giữ trong cây (ẩn bằng CSS) để biểu đồ không dựng lại */
  main: ReactNode;
  /** Hàm nhận khối bảng giá (null khi không có realtime) để form đặt nó dưới thanh Mua / Bán */
  children: ReactNode | ((ladder: ReactNode, dayStats: ReactNode) => ReactNode);
}) {
  const status = useDepthStatus(live);
  const enabled = live && symbol !== SYNTHETIC && status.enabled;
  // Có hỏi bước giá (kể cả ảnh chụp cuối phiên) thì khối trong form luôn có chỗ: đổi mã hay sang DEMO không làm form nhảy
  const capable = live;
  // Phần tử ổn định giữa các lần hỏi lại: form đặt lệnh (React.memo) không vẽ lại mỗi 2 giây
  const ladder = useMemo(() => (capable ? <LadderSlot onPick={onPick} /> : null), [capable, onPick]);
  const dayStats = useMemo(() => (capable ? <DayStatsSlot /> : null), [capable]);
  const liveCells = useMemo(() => (enabled ? { lead: <LiveLead />, foreign: <LiveForeign /> } : null), [enabled]);
  const [tab, setTab] = useState<MainTab>("order");
  const id = useId();
  const [prevFocus, setPrevFocus] = useState(focusOrder);
  if (focusOrder !== prevFocus) {
    setPrevFocus(focusOrder);
    setTab("order");
  }
  const tabsSlot = usePaperTabsSlot();

  const tabs: [MainTab, string][] = enabled
    ? [["order", "Biểu đồ"], ["depth", "Khớp lệnh"], ["orders", "Sổ lệnh"], ["rules", "Quy tắc bán"], ["info", "Thông tin"]]
    : [["order", "Biểu đồ"], ["orders", "Sổ lệnh"], ["rules", "Quy tắc bán"], ["info", "Thông tin"]];
  const shown: MainTab = tab === "depth" && !enabled ? "order" : tab;
  const bar = (
    <div role="tablist" aria-label={`Biểu đồ, lệnh khớp, thông tin ${symbol}, sổ lệnh và quy tắc bán`} className="flex min-w-0 gap-6 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          id={`${id}-${k}`}
          aria-selected={shown === k}
          aria-controls={`${id}-panel`}
          onClick={() => setTab(k)}
          className={cx(
            "-mb-px inline-flex h-10 shrink-0 cursor-pointer items-center border-b-2 px-1 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
            shown === k ? "border-pos font-semibold text-fg" : "border-transparent font-medium text-muted hover:border-line-strong hover:text-fg",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <DepthProvider symbol={symbol} on={live} status={status} paused={!active}>
      {tabsSlot && active && createPortal(bar, tabsSlot)}
      {/* Từ 1360px: cột Danh mục 260px bên trái (ghim khi cuộn). Khung Mua / Bán rộng cố định 380px bên phải, cột giữa giãn
          hết phần còn lại; màn hẹp xếp chồng, không có cột Danh mục (đã có ô tìm mã) */}
      <div className="flex flex-col gap-4 sm:gap-5 min-[1360px]:flex-row">
      <aside aria-label="Danh mục cổ phiếu" className="hidden min-[1360px]:block min-[1360px]:w-[260px] min-[1360px]:shrink-0">
        <div className="sticky top-24"><PaperWatchPanel account={account} symbol={symbol} onPick={onSymbol} active={active} /></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5 wide:flex-row">
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${shown}`} className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
          {/* Biểu đồ giữ trong cây khi chuyển tab (ẩn bằng CSS): biểu đồ, danh mục không dựng lại */}
          <div className={cx("flex min-w-0 flex-col gap-4 sm:gap-5", shown !== "order" && "hidden")}>{main}</div>
          {shown === "depth" && (
            <Card labelledBy={`${id}-depth-h`}>
              <h2 id={`${id}-depth-h`} className="sr-only">Khớp lệnh {symbol}</h2>
              <TradesPane symbol={symbol} onPick={onPick} />
            </Card>
          )}
          {shown === "info" && (
            <Card labelledBy={`${id}-info-h`}>
              <h2 id={`${id}-info-h`} className="sr-only">Thông tin {symbol}</h2>
              <InfoPane symbol={symbol} live={liveCells} />
            </Card>
          )}
          {/* Sổ lệnh (trước là mục riêng của menu): mở lại thì tải lại, hiện ngay bản cache nếu có */}
          {shown === "orders" && <PaperOrdersPanel account={account} />}
          {/* Quy tắc bán của mọi mã đang giữ: thêm, sửa, xóa; khung Đặt lệnh bên phải giữ nguyên */}
          {shown === "rules" && (
            <PaperRulesTab account={account} symbol={symbol} version={rulesVersion} onChanged={onRulesChanged}
              onSymbol={onSymbol} onSell={onSell ?? onSymbol} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5 wide:w-[380px] wide:shrink-0">
          <Card labelledBy="paper-ticket-h">
            <h2 id="paper-ticket-h" className="sr-only">Đặt lệnh {symbol}</h2>
            {typeof children === "function" ? children(ladder, dayStats) : children}
          </Card>
        </div>
      </div>
      </div>
    </DepthProvider>
  );
}
