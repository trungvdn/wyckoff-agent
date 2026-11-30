"use client";

// Thẻ Đặt lệnh và Bước giá (#89, docs/paper-trading.md#bước-giá): hàng tab [Đặt lệnh] [Bước giá]; tab Bước giá có 3 mức giá
// mua, bán tốt nhất kèm khối lượng, Dư mua/Dư bán, Sàn/TC/Trần, Thấp/TB/Cao, KL, GT, nước ngoài, cuối tab là Lệnh khớp với
// tab con [Thời gian] [Mức giá] đọc lệnh khớp đã lưu cả phiên (wyckoff/ticks.py); tab Đặt lệnh chỉ có form. Bấm một giá để điền vào ô Giá và chuyển sang tab Đặt lệnh.
// Dữ liệu realtime DNSE chỉ cho admin trên máy chủ đã bật (WYCKOFF_REALTIME=1) tới khi có thỏa thuận dữ liệu (#48):
// tài khoản khác nhận 403, thẻ chỉ còn form Đặt lệnh như trước. Hỏi lại mỗi 2 giây trong giờ giao dịch khi tab đang hiện.
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { Card, cx } from "@/components/ui/Card";
import { getRealtime, getRealtimeDepth, getRealtimeTrades } from "@/lib/api";
import { useFlash } from "@/lib/useFlash";
import { fmtBoardPrice, fmtCompactVnd, fmtDate, fmtInt, fmtTime, fmtBoardVolume } from "@/lib/format";
import { HelpTip } from "@/components/ui/HelpTip";
import type { DepthLevel, DepthTick, RealtimeDepth } from "@/lib/types";
import { PaperInfo } from "./PaperInfo";

const POLL_MS = 2000;
const STATUS_MS = 60_000;      // ngoài giờ: hỏi lại trạng thái để tự bắt đầu lúc 09:00
const SYNTHETIC = "DEMO";      // dữ liệu tổng hợp, không có trên sàn
const ROWS = 3;

function subscribeVisibility(f: () => void) {
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}
const visibleSnapshot = () => document.visibilityState === "visible";

/** Bước giá của mã; `enabled` false khi tài khoản hoặc máy chủ không có quyền. */
function useDepth(symbol: string, on: boolean): { enabled: boolean; data: RealtimeDepth | null } {
  const [status, setStatus] = useState<{ enabled: boolean; open: boolean }>({ enabled: false, open: false });
  const [result, setResult] = useState<{ symbol: string; depth: RealtimeDepth } | null>(null);
  const visible = useSyncExternalStore(subscribeVisibility, visibleSnapshot, () => true);
  const allowed = on && symbol !== SYNTHETIC;

  useEffect(() => {
    if (!on) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      getRealtime(ctl.signal)
        .then((s) => {
          setStatus({ enabled: s.enabled, open: s.market_open });
          if (s.enabled && !s.market_open) timer = setTimeout(check, STATUS_MS);
        })
        .catch(() => {
          if (!ctl.signal.aborted) setStatus({ enabled: false, open: false });   // 403: không phải admin, chưa bật
        });
    };
    check();
    return () => {
      ctl.abort();
      clearTimeout(timer);
    };
  }, [on]);

  // Trong phiên: hỏi đều; ngoài phiên: hỏi một lần để xem ảnh chụp cuối ngày
  const active = allowed && status.enabled && visible;
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = () => {
      getRealtimeDepth(symbol, ctl.signal)
        .then((d) => {
          setResult({ symbol, depth: d });
          if (d.status !== "closed" && status.open) timer = setTimeout(poll, POLL_MS);
        })
        .catch(() => {
          if (!ctl.signal.aborted) timer = setTimeout(poll, POLL_MS * 5);
        });
    };
    poll();
    return () => {
      ctl.abort();
      clearTimeout(timer);
    };
  }, [active, symbol, status.open]);

  return { enabled: allowed && status.enabled, data: result?.symbol === symbol ? result.depth : null };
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
  if (price == null) return <span className={cx("font-mono text-faint tabular-nums", className)}>—</span>;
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
  return <span key={flash.key} className={cx("-mx-1 rounded px-1", flash.cls)}>{fmtInt(qty)}</span>;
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
      className={cx("inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold", side === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg")}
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

/** Dòng trạng thái: ngoài giờ có ảnh chụp thì ghi "Chốt phiên 26/11/2026" thay "Ngoài giờ giao dịch". */
function statusText(d: RealtimeDepth | null): string {
  if (!d) return "Đang tải…";
  if (d.status === "closed" && d.session_day) return `Chốt phiên ${fmtDate(d.session_day)}`;
  return STATUS_TEXT[d.status];
}

function Book({ d, onPick }: { d: RealtimeDepth | null; onPick: (p: number) => void }) {
  const rows = Array.from({ length: ROWS }, (_, i) => ({ bid: d?.bid[i] as DepthLevel | undefined, offer: d?.offer[i] as DepthLevel | undefined }));
  const t = d?.trade ?? null;
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-xs text-muted" aria-live="polite">
        <span className={d?.status === "live" ? "text-pos" : undefined}>{statusText(d)}</span>
        {d?.updated ? ` · ${fmtTime(d.updated)}` : ""}
      </p>

      <table className="w-full border-collapse text-sm" aria-label="Ba mức giá mua, bán tốt nhất">
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="pb-1 text-left font-normal">KL mua</th>
            <th scope="col" className="pb-1 text-right font-normal">Giá mua</th>
            <th scope="col" className="pb-1 pl-3 text-left font-normal">Giá bán</th>
            <th scope="col" className="pb-1 text-right font-normal">KL bán</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              <td className="py-1 text-left font-mono text-fg-2 tabular-nums"><FlashQty qty={r.bid?.qty} /></td>
              <td className="py-1 text-right"><PriceButton price={r.bid?.price} band={d} onPick={onPick} /></td>
              <td className="py-1 pl-3 text-left"><PriceButton price={r.offer?.price} band={d} onPick={onPick} /></td>
              <td className="py-1 text-right font-mono text-fg-2 tabular-nums"><FlashQty qty={r.offer?.qty} /></td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-col gap-1 text-xs">
        <div className="flex justify-between text-muted">
          <span>Dư mua <span className="font-mono text-pos tabular-nums">{fmtBoardVolume(d?.total_bid)}</span></span>
          <span>Dư bán <span className="font-mono text-neg tabular-nums">{fmtBoardVolume(d?.total_offer)}</span></span>
        </div>
        <SplitBar left={d?.total_bid ?? 0} right={d?.total_offer ?? 0} />
        {d?.totals_from_levels && <span className="text-faint">HOSE không công bố dư mua, dư bán: số trên là tổng 3 mức đang hiện.</span>}
      </div>

      <StatGroup title="Giá">
        {([["Sàn", d?.floor], ["TC", d?.ref], ["Trần", d?.ceiling]] as const).map(([label, price]) => (
          <Stat key={label} label={label}><PriceButton price={price} band={d} onPick={onPick} plain /></Stat>
        ))}
        {([["Thấp", t?.low], ["TB", t?.avg], ["Cao", t?.high]] as const).map(([label, price]) => (
          <Stat key={label} label={label} className={cx("font-mono tabular-nums", tone(price, d))}>{fmtBoardPrice(price)}</Stat>
        ))}
      </StatGroup>

      <StatGroup title="Giao dịch">
        <Stat label="Khớp" className={cx("font-mono tabular-nums", tone(t?.price, d))}>{fmtBoardPrice(t?.price)}</Stat>
        <Stat label="Tổng KL" className="font-mono text-fg tabular-nums">{fmtBoardVolume(t?.volume)}</Stat>
        <Stat label="Tổng GT" className="font-mono text-fg tabular-nums">{fmtCompactVnd(t?.value, true)}</Stat>
        {d?.foreign && ([["NN mua", d.foreign.buy], ["NN bán", d.foreign.sell], ["Room NN", d.foreign.room]] as const).map(([label, v]) => (
          <Stat key={label} label={label} className="font-mono text-fg tabular-nums">{fmtBoardVolume(v)}</Stat>
        ))}
      </StatGroup>
    </div>
  );
}

// Khối 3 cột gom các ô cùng nhóm vào một khung nền `sunken`, không viền, không vạch chia.
function StatGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="m-0 text-xs text-muted">{title}</p>
      <dl aria-label={title} className="m-0 grid grid-cols-3 rounded-md bg-sunken text-xs">
        {children}
      </dl>
    </div>
  );
}

function Stat({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-2 py-1.5 sm:px-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className={cx("m-0 truncate text-[13px] sm:text-sm", className)}>{children}</dd>
    </div>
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

function Trades({ d, symbol, onPick }: { d: RealtimeDepth | null; symbol: string; onPick: (p: number) => void }) {
  const [tab, setTab] = useState<TapeTab>("time");
  const [older, setOlder] = useState<{ symbol: string; rows: DepthTick[] }>({ symbol, rows: [] });
  const [loading, setLoading] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const id = useId();
  const ref = d?.ref;
  const maxQty = Math.max(0, ...(d?.price_levels ?? []).map((x) => x.qty));
  // 50 lệnh mới nhất hỏi lại mỗi 2 giây; trang cũ hơn nối sau, bỏ phần đã có trong 50 lệnh đầu
  const head = d?.trades ?? [];
  const last = head.length ? head[head.length - 1].seq : Infinity;
  const rows = [...head, ...(older.symbol === symbol ? older.rows.filter((x) => x.seq < last) : [])];
  const more = rows.length > 0 && rows.length < (d?.count ?? 0);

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
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 id={`${id}-h`} className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Lệnh khớp</h3>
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
            className={cx("-mb-px cursor-pointer border-b-2 pb-1 transition-colors", tab === k ? "border-pos font-semibold text-fg" : "border-transparent text-muted hover:text-fg")}
          >
            {label}
          </button>
        ))}
      </div>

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

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="relative max-h-72 overflow-y-auto pr-2">
        {!d || rows.length === 0 ? (
          <p className="m-0 py-2 text-xs text-muted">Chưa có lệnh khớp nào trong phiên.</p>
        ) : tab === "time" ? (
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-surface">
              <tr className="text-muted">
                <th scope="col" className="py-1 text-left font-normal">Thời gian</th>
                <th scope="col" className="py-1 text-center font-normal">M/B</th>
                <th scope="col" className="py-1 text-right font-normal">KL khớp</th>
                <th scope="col" className="py-1 text-right font-normal">Giá khớp</th>
                <th scope="col" className="py-1 text-right font-normal">+/-</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.seq} className="border-t border-line">
                  <td className="py-1 font-mono text-fg-2 tabular-nums">{fmtTime(x.time)}</td>
                  <td className="py-1 text-center"><SideBadge side={x.side} /></td>
                  <td className="py-1 text-right font-mono text-fg tabular-nums">{fmtInt(x.qty)}</td>
                  <td className="py-1 text-right"><PriceButton price={x.price} band={d} onPick={onPick} plain /></td>
                  <td className={cx("py-1 text-right font-mono tabular-nums", tone(x.price, d))}>{changeText(x.price, x.change, ref)}</td>
                </tr>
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
            <thead className="sticky top-0 bg-surface">
              <tr className="text-muted">
                <th scope="col" className="py-1 pr-2 text-right font-normal">Giá</th>
                <th scope="col" className="px-2 py-1 text-right font-normal">KL khớp</th>
                <th scope="col" className="px-2 py-1 text-right font-normal">M</th>
                <th scope="col" className="py-1 pl-2 text-right font-normal">B</th>
              </tr>
            </thead>
            <tbody>
              {d.price_levels.map((x) => (
                <tr key={x.price} className="border-t border-line">
                  <td className="py-1 pr-2 text-right"><PriceButton price={x.price} band={d} onPick={onPick} plain /></td>
                  {/* Volume profile: số KL rồi thanh mảnh 3px ở mép dưới, từ trái sang phải, dài theo mức có KL lớn nhất;
                      trong thanh phần xanh là mua chủ động, phần đỏ là bán chủ động (còn lại là lệnh không rõ bên, màu trung tính) */}
                  <td className="px-2 pt-1 pb-0.5 text-right">
                    <span className="block font-mono text-fg tabular-nums">{fmtInt(x.qty)}</span>
                    <span aria-hidden="true" className="mt-0.5 flex h-[3px] overflow-hidden rounded-full bg-fg-2/20"
                      style={{ width: `${maxQty > 0 ? (x.qty / maxQty) * 100 : 0}%` }}>
                      <span className="h-full bg-pos" style={{ width: `${x.qty > 0 ? (x.buy / x.qty) * 100 : 0}%` }} />
                      <span className="h-full bg-neg" style={{ width: `${x.qty > 0 ? (x.sell / x.qty) * 100 : 0}%` }} />
                    </span>
                  </td>
                  <td className={cx("px-2 py-1 text-right font-mono tabular-nums", x.buy > 0 ? "text-pos" : "text-muted")}>{fmtInt(x.buy)}</td>
                  <td className={cx("py-1 pl-2 text-right font-mono tabular-nums", x.sell > 0 ? "text-neg" : "text-muted")}>{fmtInt(x.sell)}</td>
                </tr>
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

type MainTab = "order" | "depth" | "info";

/** Thẻ bên phải của tab Đặt lệnh: form Đặt lệnh (`children`), thêm tab Bước giá (kèm Lệnh khớp) khi có realtime. */
export function PaperTradeCard({ symbol, live, onPick, focusOrder = 0, children }: {
  symbol: string;
  /** Tăng thì chuyển về tab Đặt lệnh (bấm nhãn Chốt lãi / Chốt lỗ ở Danh mục) */
  focusOrder?: number;
  /** Tài khoản còn đặt lệnh được (giải đã kết thúc thì không hỏi bước giá) */
  live: boolean;
  onPick: (price: number) => void;
  children: ReactNode;
}) {
  const { enabled, data } = useDepth(symbol, live);
  const [tab, setTab] = useState<MainTab>("order");
  const id = useId();
  const [prevFocus, setPrevFocus] = useState(focusOrder);
  if (focusOrder !== prevFocus) {
    setPrevFocus(focusOrder);
    setTab("order");
  }

  // Không có nến realtime (#70) thì không có tab Bước giá; tab Thông tin luôn có
  const tabs: [MainTab, string][] = enabled
    ? [["order", "Đặt lệnh"], ["depth", "Bước giá"], ["info", "Thông tin"]]
    : [["order", "Đặt lệnh"], ["info", "Thông tin"]];
  const shown: MainTab = tab === "depth" && !enabled ? "order" : tab;
  const pick = (price: number) => {
    onPick(price);
    setTab("order");
  };
  return (
    <Card labelledBy="paper-ticket-h">
      <div id="paper-ticket-h" role="tablist" aria-label={`Đặt lệnh, bước giá và thông tin ${symbol}`} className="-mt-1 flex gap-1 border-b border-line">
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
              "-mb-px inline-flex h-10 cursor-pointer items-center border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
              shown === k ? "border-pos font-semibold text-fg" : "border-transparent font-medium text-muted hover:text-fg",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${shown}`} className="grid grid-cols-[minmax(0,1fr)]">
        {/* Form giữ trạng thái khi chuyển tab: ẩn bằng CSS thay vì bỏ khỏi cây. Chiều cao khung theo nội dung tab đang
            xem (Thông tin, Bước giá co lại, không chừa chỗ cho form); trong tab Đặt lệnh khung vẫn không đổi chiều cao. */}
        <div hidden={shown !== "order"} inert={shown !== "order"} className="min-w-0 [grid-area:1/1]">
          {children}
        </div>
        {shown === "info" && (
          <div className="[grid-area:1/1]">
            <PaperInfo symbol={symbol} />
          </div>
        )}
        {shown === "depth" && (
          <div className="flex flex-col gap-3">
            <Book d={data} onPick={pick} />
            <Trades d={data} symbol={symbol} onPick={pick} />
            <p className="text-xs text-muted">Dữ liệu tham khảo để luyện tập, không phải lời khuyên mua bán.</p>
          </div>
        )}
      </div>
    </Card>
  );
}
