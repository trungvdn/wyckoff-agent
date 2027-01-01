"use client";

// Xem nhanh một mã từ trang VN-Index (bản đồ nhiệt, nhận định, tác động chỉ số, ngành): ngăn bên phải, không rời trang nên
// bộ lọc, vị trí cuộn và khung biểu đồ giữ nguyên. Số liệu là của phiên đã đóng trong `/api/market/breadth` (giá, % thay
// đổi, khối lượng, GTGD ước tính, vốn hóa, 20 phiên đóng cửa); nút Theo dõi gọi `/api/watchlist`. Esc hoặc bấm nền để đóng,
// focus trở lại nút đã mở. Phím ← → (hoặc nút) chuyển sang mã trước, sau trong cùng thẻ đã mở (danh sách lấy theo thứ tự
// các nút mã `data-qv` trong thẻ đó). Màn hẹp là ngăn kéo từ dưới lên.
import { BarChart3, ChevronLeft, ChevronRight, Eye, FileText, Plus, X } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { addWatch, getStockSummary, getWatchedSymbols } from "@/lib/api";
import { fmtChange, fmtChangePct, fmtCompactVnd, fmtDateShort, fmtPrice, fmtRatio, fmtShares } from "@/lib/format";
import { Skeleton } from "@/components/ui/Skeleton";
import type { BreadthState, BreadthStock, MarketBreadth, PerfWindow, StockSummary } from "@/lib/types";
import { DataTag, Spark, STATE_META, tone, type DataScope } from "./parts";

type Ctx = { open: (symbol: string) => void };
const QuickCtx = createContext<Ctx>({ open: () => {} });

/** Mở Xem nhanh từ mọi thẻ của trang. */
export const useQuickView = () => useContext(QuickCtx);

/** Nút mã cổ phiếu mở Xem nhanh: dùng ở nhận định, tác động chỉ số, bảng ngành. */
export function SymbolButton({ symbol, className, children }: { symbol: string; className?: string; children?: ReactNode }) {
  const { open } = useQuickView();
  return (
    <button type="button" data-qv={symbol} onClick={() => open(symbol)} title={`Xem nhanh ${symbol}`}
      className={cx("cursor-pointer rounded font-semibold text-fg underline decoration-line-strong decoration-dotted underline-offset-4 transition-colors duration-150 hover:text-pos hover:decoration-pos focus-visible:outline-2 focus-visible:outline-pos", className)}>
      {children ?? symbol}
    </button>
  );
}

export function QuickViewProvider({ breadth, scope, children }: { breadth: MarketBreadth | null; scope: DataScope | null; children: ReactNode }) {
  const [symbol, setSymbol] = useState<string | null>(null);
  const [list, setList] = useState<string[]>([]);
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback((s: string) => {
    const el = document.activeElement as HTMLElement | null;
    opener.current = el;
    // Danh sách để chuyển mã: các nút mã trong cùng thẻ (section) với nút vừa bấm, theo thứ tự hiển thị
    const box = el?.closest("section");
    const xs = box ? [...new Set([...box.querySelectorAll<HTMLElement>("[data-qv]")].map((b) => b.dataset.qv!))] : [];
    setList(xs.includes(s) ? xs : [s]);
    setSymbol(s);
  }, []);
  const close = useCallback(() => {
    setSymbol(null);
    opener.current?.focus?.();
  }, []);
  const ctx = useMemo(() => ({ open }), [open]);
  const stock = useMemo(() => breadth?.stocks.find((x) => x.s === symbol) ?? null, [breadth, symbol]);
  const sec = breadth?.sectors.find((x) => x.id === stock?.sec) ?? null;
  const idx = symbol ? list.indexOf(symbol) : -1;
  const go = useCallback((step: number) => {
    setSymbol((cur) => {
      const i = cur ? list.indexOf(cur) : -1;
      return i < 0 ? cur : list[(i + step + list.length) % list.length];
    });
  }, [list]);
  return (
    <QuickCtx.Provider value={ctx}>
      {children}
      {symbol && <Drawer symbol={symbol} stock={stock} sector={sec?.label ?? "Khác"} perf={breadth?.perf ?? null} sectorPerf={sec?.perf ?? null}
        days={breadth?.history.map((h) => h.t) ?? []} scope={scope} onClose={close}
        pos={idx >= 0 && list.length > 1 ? { i: idx, n: list.length } : null} onStep={go} />}
    </QuickCtx.Provider>
  );
}

function Drawer({ symbol, stock, sector, perf, sectorPerf, days, scope, onClose, pos, onStep }: {
  symbol: string; stock: BreadthStock | null; sector: string; perf: MarketBreadth["perf"] | null; sectorPerf: Record<PerfWindow, number | null> | null;
  /** Ngày các phiên của bảng độ rộng lịch sử (cũ trước): ngày cho tooltip đường giá nhỏ */
  days: string[];
  scope: DataScope | null; onClose: () => void; pos: { i: number; n: number } | null; onStep: (step: number) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [watch, setWatch] = useState<"unknown" | "no" | "yes" | "saving" | "error" | "limit">("unknown");
  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && pos) { e.preventDefault(); onStep(e.key === "ArrowLeft" ? -1 : 1); return; }
      if (e.key !== "Tab" || !panel.current) return;
      // Giữ focus trong ngăn khi đang mở
      const f = [...panel.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1)!.focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, onStep, pos]);
  useEffect(() => {
    const ac = new AbortController();
    getWatchedSymbols(ac.signal)
      .then((r) => setWatch(r.symbols.includes(symbol) ? "yes" : r.limit != null && r.symbols.length >= r.limit ? "limit" : "no"))
      .catch(() => { if (!ac.signal.aborted) setWatch("unknown"); });
    return () => ac.abort();
  }, [symbol]);
  // Thông tin thêm của mã (biên 52 tuần, hiệu suất 1T, 3T) từ `/api/stocks/{mã}/summary`: một lần mỗi mã, đổi mã thì hủy
  // yêu cầu cũ để phản hồi đến muộn không ghi đè mã mới; lỗi thì ẩn phần này (số chính vẫn là của bảng độ rộng)
  const [sum, setSum] = useState<{ sym: string; data: StockSummary | null; failed: boolean } | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    getStockSummary(symbol, ac.signal)
      .then((data) => setSum({ sym: symbol, data, failed: false }))
      .catch(() => { if (!ac.signal.aborted) setSum({ sym: symbol, data: null, failed: true }); });
    return () => ac.abort();
  }, [symbol]);
  const info = sum?.sym === symbol ? sum : null;
  const add = async () => {
    setWatch("saving");
    try { await addWatch(symbol); setWatch("yes"); } catch { setWatch("error"); }
  };
  const s = stock;
  const change = s ? s.c - s.r : null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end max-sm:items-end" role="presentation">
      <button type="button" aria-label="Đóng Xem nhanh" tabIndex={-1} onClick={onClose}
        className="absolute inset-0 cursor-default bg-bg/70 backdrop-blur-[1px] motion-safe:animate-drawer-fade" />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="quick-h"
        className="relative flex h-full w-full max-w-[440px] flex-col border-l border-line-strong bg-surface shadow-2xl motion-safe:animate-drawer-in max-sm:h-[88dvh] max-sm:max-w-none max-sm:rounded-t-2xl max-sm:border-t max-sm:border-l-0 max-sm:motion-safe:animate-drawer-fade">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-5 pb-3">
        <div className="flex items-start gap-3">
          <div className="mr-auto min-w-0">
            <h2 id="quick-h" className="m-0 text-xl font-bold text-fg">{symbol}</h2>
            <p className="m-0 line-clamp-2 text-sm text-muted" title={s?.n ?? undefined}>{s?.n ?? "—"}</p>
          </div>
          {pos && (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => onStep(-1)} aria-label="Mã trước (phím ←)" title="Mã trước (←)"
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <span className="min-w-10 text-center text-xs text-muted tabular-nums">{pos.i + 1}/{pos.n}</span>
              <button type="button" onClick={() => onStep(1)} aria-label="Mã sau (phím →)" title="Mã sau (→)"
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Đóng (Esc)" title="Đóng (Esc)"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {s?.ex && <span className="rounded-md bg-raised px-2 py-0.5 font-medium text-fg-2">{s.ex}</span>}
          {s?.vn30 && <span className="rounded-md bg-raised px-2 py-0.5 font-medium text-fg-2">VN30</span>}
          <span className="rounded-md bg-raised px-2 py-0.5 text-fg-2">{sector}</span>
          <DataTag scope={scope} />
        </div>
        {!s ? (
          <p className="m-0 rounded-lg border border-dashed border-line p-4 text-sm text-muted">
            Chưa có số liệu phiên gần nhất của {symbol}. Mở trang cổ phiếu để xem phân tích.
          </p>
        ) : (
          <>
            <div className="flex items-end gap-3">
              <span className="text-[32px] leading-none font-bold text-fg tabular-nums">{fmtPrice(s.c)}</span>
              <span className={cx("pb-0.5 text-base font-semibold tabular-nums", STATE_META[s.st].text)}>
                {fmtChange(change)} ({fmtChangePct(s.p)})
              </span>
            </div>
            <PriceSpark k={s.k} days={days} refPrice={s.r} />
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Stat label="Khối lượng" value={fmtShares(s.v)} />
              <Stat label="GTGD (ước tính)" value={fmtCompactVnd(s.val)} />
              <Stat label="KL so TB20" value={s.vr != null ? `×${fmtRatio(s.vr)}` : "—"} hint={s.vr != null && s.vr >= 2 ? "Cao gấp đôi trung bình" : undefined} />
              <Stat label="Vốn hóa" value={fmtCompactVnd(s.cap)} />
              {s.ctb != null && <Stat label="Đóng góp VN-Index (ước tính)" value={`${fmtChange(s.ctb)} điểm`} tone={tone(s.ctb)} />}
            </dl>
            <PerfTable state={s.st} stock={s.pf ?? null} sector={sectorPerf} sectorName={sector} perf={perf} />
            {!info ? (
              <div aria-hidden="true" className="flex flex-col gap-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-10 w-full" /></div>
            ) : info.data ? <More d={info.data} /> : null}
          </>
        )}
        </div>
        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-5 pt-3 pb-4">
          <button type="button" onClick={add} disabled={watch === "yes" || watch === "saving" || watch === "limit"}
            className={cx("inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors duration-150 disabled:cursor-default",
              watch === "yes" ? "border-line text-muted" : "border-pos/50 bg-pos/10 text-fg hover:bg-pos/20")}>
            {watch === "yes" ? <><Eye aria-hidden="true" className="size-4" />Đang theo dõi</>
              : watch === "limit" ? "Danh sách theo dõi đã đủ số mã của gói"
              : <><Plus aria-hidden="true" className="size-4" />{watch === "saving" ? "Đang thêm…" : "Thêm vào danh sách theo dõi"}</>}
          </button>
          {watch === "error" && <p role="alert" className="m-0 text-xs text-neg">Chưa thêm được. Thử lại sau ít phút.</p>}
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/co-phieu/${symbol}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line-strong text-sm text-fg-2 no-underline transition-colors duration-150 hover:text-fg">
              <BarChart3 aria-hidden="true" className="size-4" />Phân tích Wyckoff
            </Link>
            <Link href={`/co-phieu/${symbol}/co-ban`} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line-strong text-sm text-fg-2 no-underline transition-colors duration-150 hover:text-fg">
              <FileText aria-hidden="true" className="size-4" />Chi tiết cổ phiếu
            </Link>
          </div>
          <p className="m-0 text-xs text-muted">Số liệu mô tả phiên đã đóng, không phải khuyến nghị mua bán.</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone: t, hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 font-semibold tabular-nums", t ?? "text-fg")}>{value}</dd>
      {hint && <dd className="m-0 text-xs text-notice-warn">{hint}</dd>}
    </div>
  );
}

/** Biên giá 52 tuần (số server tính từ nến ngày đã đóng); ẩn khi thiếu số. */
function More({ d }: { d: StockSummary }) {
  const span = d.high_52w - d.low_52w;
  const at = span > 0 ? Math.min(100, Math.max(0, ((d.price - d.low_52w) / span) * 100)) : null;
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {at != null && (
        <div className="flex flex-col gap-1.5">
          <span className="flex justify-between text-xs text-muted"><span>Biên giá 52 tuần</span><span className="tabular-nums">tới {fmtDateShort(d.as_of)}</span></span>
          <div className="relative h-2 rounded-full bg-raised" role="img" aria-label={`Giá ${fmtPrice(d.price)} trong biên 52 tuần ${fmtPrice(d.low_52w)} – ${fmtPrice(d.high_52w)}`}>
            <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-fg" style={{ left: `${at}%` }} />
          </div>
          <span className="flex justify-between text-xs text-fg-2 tabular-nums"><span>Thấp {fmtPrice(d.low_52w)}</span><span>Cao {fmtPrice(d.high_52w)}</span></span>
        </div>
      )}
    </div>
  );
}

const PERF_ROWS: { k: PerfWindow; label: string }[] = [{ k: "1", label: "1 phiên" }, { k: "20", label: "20 phiên" }, { k: "60", label: "60 phiên" }];

/** Hiệu suất cùng kỳ: mã, ngành, VN-Index cùng ngày đầu, ngày cuối và cùng công thức (server tính trong `/api/market/breadth`,
 *  giá đã điều chỉnh). Thiếu số ở ô nào thì ô đó là "—". */
function PerfTable({ state, stock, sector, sectorName, perf }: {
  state: BreadthState; stock: Record<PerfWindow, number | null> | null; sector: Record<PerfWindow, number | null> | null; sectorName: string; perf: MarketBreadth["perf"] | null;
}) {
  if (!perf || !stock) return null;
  const cell = (v: number | null | undefined, cls?: string) => <td className={cx("py-1.5 pl-2 text-right font-medium", v == null ? "text-muted" : cls ?? tone(v))}>{fmtChangePct(v ?? null)}</td>;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex justify-between text-xs text-muted"><span>Hiệu suất cùng kỳ</span><span className="tabular-nums">tới {fmtDateShort(perf.to)}</span></span>
      <table className="w-full border-collapse text-[13px] tabular-nums">
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            <th scope="col" className="py-1.5 text-left font-normal">Kỳ</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-normal">Cổ phiếu</th>
            <th scope="col" className="max-w-[120px] truncate py-1.5 pl-2 text-right font-normal" title={`Ngành ${sectorName}, theo vốn hóa`}>Ngành</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-normal">VN-Index</th>
          </tr>
        </thead>
        <tbody>
          {PERF_ROWS.map((r) => {
            const w = perf.windows[r.k];
            return (
              <tr key={r.k} className="border-b border-line/60 last:border-b-0">
                <th scope="row" className="py-1.5 text-left font-normal text-fg-2" title={w ? `Từ đóng cửa ${fmtDateShort(w.from)} tới đóng cửa ${fmtDateShort(perf.to)}` : undefined}>{r.label}</th>
                {cell(stock[r.k], r.k === "1" ? STATE_META[state].text : undefined)}{cell(sector?.[r.k])}{cell(perf.index[r.k])}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Đường giá nhỏ 5 hoặc 20 phiên có tooltip ngày, giá; cao, thấp của khoảng đang chọn. Ngày lấy từ các phiên của bảng độ
 *  rộng lịch sử khi đủ khớp số điểm, không thì tooltip chỉ ghi số phiên trước. */
function PriceSpark({ k, days, refPrice }: { k: number[]; days: string[]; refPrice: number }) {
  const [span, setSpan] = useState<5 | 20>(20);
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const vals = k.slice(-span);
  const dts = days.length >= k.length ? days.slice(-k.length).slice(-span) : null;
  if (vals.length < 2) {
    return <div className="rounded-lg border border-line bg-sunken p-3"><p className="m-0 py-6 text-center text-sm text-muted">Chưa đủ dữ liệu để vẽ.</p></div>;
  }
  const hi = Math.max(...vals), lo = Math.min(...vals);
  const move = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return;
    setAt(Math.max(0, Math.min(vals.length - 1, Math.round(((e.clientX - r.left) / r.width) * (vals.length - 1)))));
  };
  const i = at ?? vals.length - 1;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-sunken p-3">
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <div role="radiogroup" aria-label="Khoảng đường giá" className="inline-flex rounded-md border border-line-strong p-0.5">
          {([5, 20] as const).map((n) => (
            <button key={n} type="button" role="radio" aria-checked={span === n} onClick={() => { setSpan(n); setAt(null); }}
              className={cx("h-6 cursor-pointer rounded px-2 tabular-nums transition-colors duration-150 max-sm:h-8", span === n ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>{n} phiên</button>
          ))}
        </div>
        <span className="tabular-nums">Tham chiếu {fmtPrice(refPrice)}</span>
      </div>
      <div className="flex justify-between text-xs text-fg-2 tabular-nums">
        <span>{dts ? fmtDateShort(dts[i]) : `${vals.length - 1 - i} phiên trước`}: <span className="font-semibold text-fg">{fmtPrice(vals[i])}</span></span>
        <span>Cao {fmtPrice(hi)} · Thấp {fmtPrice(lo)}</span>
      </div>
      <div ref={box} className="relative cursor-crosshair" onPointerMove={move} onPointerLeave={() => setAt(null)}>
        <Spark values={vals} className="h-20 w-full" tone={tone((vals.at(-1) ?? 0) - vals[0])} fill />
        {at != null && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-fg-2/60" style={{ left: `${(at / (vals.length - 1)) * 100}%` }} />}
      </div>
    </div>
  );
}
