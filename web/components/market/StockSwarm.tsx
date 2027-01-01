"use client";

// Mọi cổ phiếu HOSE phía sau chỉ số: mỗi mã một hình tròn, vị trí ngang là % thay đổi (1 phiên: từ sàn tới trần), diện tích
// theo vốn hóa, màu theo trạng thái giá của bảng điện. Xếp tất định: mã lớn trước, mỗi mã vào chỗ trống gần trục giữa nhất.
// Số đếm, trung vị theo kỳ lấy từ `/api/market/structure`, từng mã từ `/api/market/breadth` (cùng phiên đã đóng).
// Mốc 1 phiên trong giờ giao dịch: vị trí, số đếm, trung vị lấy từ giá trong phiên (`useLiveStocks`), hình tròn trượt tới giá
// mới và có vòng loang khi mã vừa đổi giá. Tài khoản không xem được realtime thì giữ phiên đã đóng.
import { Search } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getWatchedSymbols } from "@/lib/api";
import { fmtChange, fmtChangePct, fmtClockVN, fmtCompactVnd, fmtDateShort, fmtInt, fmtPrice, fmtSignedInt } from "@/lib/format";
import type { BreadthState, BreadthStock, MarketBreadth, MarketStructure, PerfWindow } from "@/lib/types";
import { Band, ChartTip, TipRow } from "./chartKit";
import { PanelEmpty, PanelError, Segmented, STATE_META, tone, useSize } from "./parts";
import { SymbolButton } from "./QuickView";
import { useLiveStocks } from "./useLiveStocks";
import type { Load } from "./useMarketData";

const LIMIT: Record<PerfWindow, number> = { "1": 7, "20": 30, "60": 50 };
const TICKS: Record<PerfWindow, number[]> = { "1": [-7, -5, -3, -1, 0, 1, 3, 5, 7], "20": [-30, -20, -10, 0, 10, 20, 30], "60": [-50, -30, -10, 0, 10, 30, 50] };
const FILL: Record<BreadthState, string> = { ceiling: "fill-ceiling", up: "fill-pos", unchanged: "fill-ref", down: "fill-neg", floor: "fill-floor" };
const TOP = 34;
const BOTTOM = 34;
const CHIPS = 7;
const ROOM = 20;       // chỗ trống giữ sẵn ở mỗi phía cho giá trong phiên
const MIN_FIT = 0.5;   // giá trong phiên dồn cột quá cao thì thu nhỏ hình tới mức này, khung không cao thêm

type Dot = { x: BreadthStock; v: number; r: number; cx: number; cy: number; cls: string };

const change = (x: BreadthStock, p: PerfWindow): number | null => (p === "1" ? x.p : x.pf?.[p] ?? null);

/** Phía ưu tiên của mỗi mã (trên hay dưới trục), cố định theo tên: giá đổi một chút thì mã không nhảy qua bên kia trục. */
const side = (s: string) => ([...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 2 ? 1 : -1);
const away = (y: number, k: number) => Math.abs(y) * (y * k < 0 ? 1.35 : 1);

/** Xếp hình tròn quanh trục ngang, không chồng nhau. Mã đứng giá được lệch ngang vài px để cột 0% không quá cao (màu vàng
 *  vẫn nói rõ là đứng giá). `fit` thu nhỏ đều mọi hình. Trả về tâm so với trục giữa và phần nhô lên, xuống. */
function pack(stocks: BreadthStock[], period: PerfWindow, W: number, fit = 1) {
  const sm = W < 560;
  const pad = sm ? 8 : 26;
  const L = LIMIT[period];
  const X = (v: number) => pad + ((Math.max(-L, Math.min(L, v)) + L) / (2 * L)) * (W - 2 * pad);
  const total = stocks.reduce((a, x) => a + (x.cap ?? 0), 0) || 1;
  const scale = 116 * (sm ? 0.52 : Math.min(1, W / 1100));
  const out: Dot[] = [];
  for (const x of stocks) {
    const v = change(x, period);
    if (v == null) continue;
    const r = fit * Math.max(sm ? 1.9 : 3.2, Math.sqrt((x.cap ?? 0) / total) * scale);
    const x0 = Math.max(pad + r, Math.min(W - pad - r, X(v)));
    const shifts = v === 0 && r < 20 ? [0, 1, -1, 2, -2, 3, -3, 4, -4].map((i) => i * (sm ? 4 : 8)) : [0];
    const k = side(x.s);
    let best: { cx: number; cy: number; cost: number } | null = null;
    for (const s of shifts) {
      const cx0 = x0 + s;
      const taken: [number, number][] = [];
      for (const o of out) {
        const dx = Math.abs(o.cx - cx0);
        const d = o.r + r + 1.3;
        if (dx < d) { const h = Math.sqrt(d * d - dx * dx); taken.push([o.cy - h, o.cy + h]); }
      }
      const cy = [0, ...taken.flat()].sort((a, b) => away(a, k) - away(b, k)).find((y) => !taken.some(([a, b]) => y > a + 1e-6 && y < b - 1e-6)) ?? 0;
      const cost = Math.hypot(away(cy, k), s * 2);
      if (!best || cost < best.cost) best = { cx: cx0, cy, cost };
    }
    const st: BreadthState = period === "1" ? x.st : v > 0 ? "up" : v < 0 ? "down" : "unchanged";
    out.push({ x, v, r, cx: best!.cx, cy: best!.cy, cls: FILL[st] });
  }
  const up = Math.max(0, ...out.map((o) => o.r - o.cy));
  const down = Math.max(0, ...out.map((o) => o.cy + o.r));
  return { dots: out, X, up, down, sm };
}

export function StockSwarm({ breadth, structure, tag, onRetry, view, viewSwitch, alt }: {
  breadth: Load<MarketBreadth>; structure: MarketStructure | null; tag: ReactNode; onRetry: () => void;
  /** `map`: hiện `alt` (bản đồ nhiệt và tác động) thay phân bố */
  view: "swarm" | "map"; viewSwitch: ReactNode; alt: ReactNode;
}) {
  const b = breadth.data;
  const { ref, w: W } = useSize<HTMLDivElement>();
  const [chosen, setPeriod] = useState<PerfWindow>("1");
  const period: PerfWindow = view === "map" ? "1" : chosen;   // bản đồ nhiệt luôn là phiên gần nhất
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [watched, setWatched] = useState<string[]>([]);
  useEffect(() => {
    const ac = new AbortController();
    getWatchedSymbols(ac.signal).then((r) => setWatched(r.symbols)).catch(() => { /* không có danh sách theo dõi thì không hiện nhóm này */ });
    return () => ac.abort();
  }, []);
  const stocks = useMemo(() => (b?.stocks ?? []).filter((x) => x.ex === "HOSE" && (x.cap ?? 0) > 0).sort((a, c) => (c.cap ?? 0) - (a.cap ?? 0)), [b]);
  // Xếp cả ba khoảng, lấy khung cao nhất để đổi khoảng thời gian không đẩy phần dưới
  const packs = useMemo(() => (W > 0 && stocks.length ? { "1": pack(stocks, "1", W), "20": pack(stocks, "20", W), "60": pack(stocks, "60", W) } : null), [stocks, W]);
  // Giá trong phiên: chỉ hỏi khi phần này đang trong màn hình ở mốc 1 phiên
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "300px" });
    io.observe(box);
    return () => io.disconnect();
  }, [box]);
  const feed = useLiveStocks(seen && view === "swarm" && period === "1" && stocks.length > 0);
  const now = feed.data?.distribution && b?.session_day && feed.data.session_day! > b.session_day ? feed.data : null;
  const live = period === "1" && view === "swarm" ? now : null;
  const liveStocks = useMemo(() => (now ? stocks.flatMap((x) => { const q = now.stocks[x.s]; return q ? [{ ...x, c: q[0], p: q[1], st: q[2] }] : []; }) : null), [stocks, now]);
  // Khung cố định theo ba khoảng đã đóng cộng chỗ trống; giá trong phiên phải vừa khung này
  const frame = useMemo(() => {
    if (!packs) return null;
    const all = Object.values(packs);
    return { up: Math.max(...all.map((x) => x.up)) + ROOM, down: Math.max(...all.map((x) => x.down)) + ROOM };
  }, [packs]);
  const [fit, setFit] = useState({ w: 0, k: 1 });
  const k = fit.w === W ? fit.k : 1;
  const livePack = useMemo(() => (liveStocks && W > 0 ? pack(liveStocks, "1", W, k) : null), [liveStocks, W, k]);
  // Chỉ thu nhỏ thêm, không phóng lại: hình không co giãn qua lại mỗi lần giá đổi
  if (frame && livePack && k > MIN_FIT && (livePack.up > frame.up || livePack.down > frame.down)) setFit({ w: W, k: Math.max(MIN_FIT, k - 0.05) });
  const shown = live && liveStocks ? liveStocks : stocks;
  const lay = useMemo(() => {
    if (!packs || !frame) return null;
    return { ...(live && livePack ? livePack : packs[period]), mid: TOP + 8 + frame.up, height: TOP + 16 + frame.up + frame.down + BOTTOM };
  }, [packs, frame, period, live, livePack]);
  const sectors = useMemo(() => {
    const cap = new Map<string, number>();
    for (const x of stocks) if (x.sec !== "other") cap.set(x.sec, (cap.get(x.sec) ?? 0) + (x.cap ?? 0));
    const label = new Map((b?.sectors ?? []).map((s) => [s.id, s.label]));
    return [...cap].sort((a, c) => c[1] - a[1]).map(([id]) => ({ id, label: label.get(id) ?? id }));
  }, [stocks, b]);
  const watchedHere = useMemo(() => stocks.filter((x) => watched.includes(x.s)), [stocks, watched]);
  const inGroup = (x: BreadthStock) => group === "all" || (group === "vn30" ? x.vn30 : group === "watch" ? watched.includes(x.s) : x.sec === group);
  const lit = (x: BreadthStock) => (picked ? x.s === picked : inGroup(x));
  const dist = live ? live.distribution! : structure && structure.session_day === b?.session_day ? structure.distribution[period] : undefined;
  const day = fmtDateShort(b?.session_day);
  const when = live ? `phiên ${fmtDateShort(live.session_day)}` : period === "1" ? `phiên ${day}` : `qua ${period} phiên`;
  const title = dist ? `${fmtInt(dist.n)} cổ phiếu HOSE ${when}: ${fmtInt(dist.up)} tăng, ${fmtInt(dist.down)} giảm` : "Cổ phiếu HOSE phía sau chỉ số";
  const chips = [{ id: "all", label: "Tất cả" }, { id: "vn30", label: "VN30" }, ...(watchedHere.length ? [{ id: "watch", label: `Đang theo dõi (${fmtInt(watchedHere.length)})` }] : []), ...sectors.slice(0, CHIPS)];
  const more = sectors.slice(CHIPS);
  const choose = (g: string) => { setGroup(g); setPicked(null); setQuery(""); };
  const search = (raw: string) => {
    const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
    setQuery(s);
    setPicked(stocks.some((x) => x.s === s) ? s : null);
  };
  const sel = picked ? shown.find((x) => x.s === picked) ?? null : null;
  const members = group === "all" || sel ? [] : shown.filter(inGroup);
  const tip = hover ? lay?.dots.find((d) => d.x.s === hover) ?? null : null;
  const markers = dist && lay ? [
    ...(dist.index != null ? [{ id: "index", v: dist.index, label: `VN-Index ${fmtChangePct(dist.index)}`, line: "stroke-fg", text: "fill-fg", right: dist.index >= dist.median }] : []),
    { id: "median", v: dist.median, label: `Trung vị ${fmtChangePct(dist.median)}`, line: "stroke-index-median", text: "fill-index-median-fg", right: dist.index != null && dist.index < dist.median },
  ] : [];

  const glide = live ? "duration-[1600ms] ease-in-out" : "duration-700 ease-out";
  const chip = "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap tabular-nums";
  const liveTag = live ? (
    <span className={cx(chip, feed.stale ? "border-notice-warn/50 text-notice-warn" : "border-pos/50 text-pos")}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", feed.stale ? "bg-notice-warn" : "bg-pos", !feed.stale && live.status === "live" && "motion-safe:animate-blink")} />
      {feed.stale ? `Mất kết nối, giá lúc ${fmtClockVN(live.updated)}` : live.status === "closed" ? "Phiên đã đóng, chờ số cuối ngày" : `Trực tiếp ${fmtClockVN(live.updated)}`}
    </span>
  ) : view === "swarm" && period === "1" && feed.data?.status === "loading" ? (
    <span className={cx(chip, "border-line-strong text-muted")}>Đang lấy giá trong phiên {fmtInt(feed.data.loaded)}/{fmtInt(feed.data.total)} mã</span>
  ) : null;

  return (
    <Band id="co-phieu" title={title} tag={liveTag ?? tag}
      lead={<>{view === "map" ? "Mỗi ô là một công ty, màu theo % thay đổi của phiên." : "Mỗi hình tròn là một công ty, diện tích theo vốn hóa."}{dist?.below_index != null && <> {fmtInt(dist.below_index)} mã kém hơn VN-Index.</>}</>}
      aside={<>
        {view === "swarm" && (
          <Segmented label="Khoảng thời gian" value={period} onChange={setPeriod}
            options={[{ id: "1", label: "1 phiên" }, { id: "20", label: "20 phiên" }, { id: "60", label: "60 phiên" }]} />
        )}
        {viewSwitch}
      </>}>
      {view === "map" ? alt : breadth.error && !b ? <PanelError message={breadth.error} onRetry={onRetry} /> : (
        <>
          <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-stretch">
            <label className="relative shrink-0">
              <span className="sr-only">Tìm mã trên biểu đồ</span>
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(e) => search(e.target.value)} placeholder="Tìm mã" autoComplete="off" spellCheck={false}
                className="h-9 w-32 rounded-lg border border-field-line bg-sunken pr-2.5 pl-9 text-sm text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-pos max-sm:h-11 max-sm:w-full" />
            </label>
            <div role="group" aria-label="Làm nổi một nhóm" className="flex min-w-0 gap-1.5 overflow-x-auto p-0.5 [scrollbar-width:none]">
              {chips.map((c) => (
                <button key={c.id} type="button" aria-pressed={group === c.id} onClick={() => choose(c.id)}
                  className={cx("h-8 shrink-0 cursor-pointer rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-pos max-sm:h-11",
                    group === c.id ? "border-fg bg-fg text-bg" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
                  {c.label}
                </button>
              ))}
              {more.length > 0 && (
                <select aria-label="Ngành khác" value={more.some((s) => s.id === group) ? group : ""} onChange={(e) => choose(e.target.value || "all")}
                  className="h-8 shrink-0 cursor-pointer rounded-full border border-line-strong bg-bg px-2.5 text-[13px] font-medium text-fg-2 focus-visible:outline-2 focus-visible:outline-pos max-sm:h-11">
                  <option value="">Ngành khác</option>
                  {more.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              )}
            </div>
          </div>
          <div ref={setBox}>
          <div ref={ref} className="relative min-w-0" onPointerLeave={() => setHover(null)}>
            {lay ? (
              <svg width={W} height={lay.height} role="img" aria-label={`${title}. ${markers.map((x) => x.label).join(", ")}. Tìm mã ở ô phía trên để xem từng công ty.`}
                className="block overflow-visible text-xs tabular-nums">
                {TICKS[period].filter((_, i) => !lay.sm || i % 2 === 0).map((v) => (
                  <g key={`${period}${v}`}>
                    <line x1={lay.X(v)} x2={lay.X(v)} y1={TOP} y2={lay.height - BOTTOM} className="stroke-grid" />
                    <text x={Math.max(18, Math.min(W - 18, lay.X(v)))} y={lay.height - BOTTOM + 20} textAnchor="middle" className="fill-muted">
                      {period === "1" && !lay.sm && v === -7 ? "Sàn -7%" : period === "1" && !lay.sm && v === 7 ? "Trần +7%" : `${fmtSignedInt(v)}%`}
                    </text>
                  </g>
                ))}
                {markers.map((x) => (
                  <g key={x.id}>
                    <line x1={0} x2={0} y1={20} y2={lay.height - BOTTOM} strokeWidth={1.5} style={{ transform: `translateX(${lay.X(x.v)}px)` }}
                      className={cx(x.line, "transition-transform motion-reduce:transition-none", glide)} />
                    <text x={x.right ? 6 : -6} y={13} textAnchor={x.right ? "start" : "end"} style={{ transform: `translateX(${lay.X(x.v)}px)` }}
                      className={cx("font-semibold transition-transform motion-reduce:transition-none", glide, x.text)}>{x.label}</text>
                  </g>
                ))}
                {lay.dots.map((d) => (
                  <circle key={d.x.s} r={d.r} style={{ cx: d.cx, cy: lay.mid + d.cy }} opacity={lit(d.x) ? 0.93 : 0.13}
                    strokeWidth={d.x.s === picked ? 3 : 0} onPointerEnter={() => setHover(d.x.s)} onClick={() => { setQuery(""); setPicked(picked === d.x.s ? null : d.x.s); }}
                    className={cx(d.cls, "cursor-pointer stroke-fg transition-all motion-reduce:transition-none", glide)} />
                ))}
                {live && lay.dots.filter((d) => feed.moved[d.x.s] && lit(d.x)).map((d) => (
                  <circle key={`${d.x.s}${feed.round}`} r={d.r + 2} cx={d.cx} cy={lay.mid + d.cy} fill="none" opacity={0}
                    className={cx("pointer-events-none motion-reduce:hidden motion-safe:animate-tick-ring", feed.moved[d.x.s] > 0 ? "stroke-pos" : "stroke-neg")} />
                ))}
                {lay.dots.filter((d) => d.r > 12.5).map((d) => (
                  <text key={d.x.s} textAnchor="middle" opacity={lit(d.x) ? 1 : 0.25} className={cx("pointer-events-none fill-bg font-semibold transition-transform motion-reduce:transition-none", glide)}
                    style={{ fontSize: Math.max(8.5, Math.min(16, d.r * 0.62)), transform: `translate(${d.cx}px, ${lay.mid + d.cy + d.r * 0.22}px)` }}>{d.x.s}</text>
                ))}
              </svg>
            ) : breadth.loading || (stocks.length > 0 && W === 0) ? <Skeleton className="h-[430px]" />
              : <PanelEmpty>Chưa có giá cuối phiên của các mã HOSE. Số xuất hiện sau khi máy chủ đồng bộ giá.</PanelEmpty>}
            {tip && lay && (
              <ChartTip x={tip.cx + tip.r} y={Math.min(lay.height - 130, lay.mid + tip.cy - 40)} w={W}>
                <span className="font-semibold text-fg">{tip.x.s}</span>
                <span className="truncate text-xs text-muted">{tip.x.n}</span>
                <TipRow label={period === "1" ? "1 phiên" : `${period} phiên`} value={fmtChangePct(tip.v)} className={period === "1" ? STATE_META[tip.x.st].text : tone(tip.v)} />
                <TipRow label="Vốn hóa" value={fmtCompactVnd(tip.x.cap)} />
              </ChartTip>
            )}
          </div>
          </div>
          <div aria-live="polite" className="flex min-h-[54px] flex-wrap items-center gap-x-6 gap-y-1.5 rounded-lg bg-surface px-4 py-3 text-sm text-muted tabular-nums">
            {sel ? (
              <>
                <SymbolButton symbol={sel.s} className="text-base" />
                <span className="max-w-[320px] truncate max-sm:w-full">{sel.n}</span>
                <span>{live ? "Giá hiện tại" : "Giá"} <b className="font-semibold text-fg">{fmtPrice(sel.c)}</b></span>
                {(["1", "20", "60"] as const).map((k) => <span key={k}>{k} phiên <b className={cx("font-semibold", k === "1" ? STATE_META[sel.st].text : tone(change(sel, k)))}>{fmtChangePct(change(sel, k))}</b></span>)}
                <span>Tác động phiên {day} <b className="font-semibold text-fg">{fmtChange(sel.ctb)} điểm</b></span>
                <span>GTGD <b className="font-semibold text-fg">{fmtCompactVnd(sel.val)}</b></span>
              </>
            ) : query ? <span>Không có mã {query} trong số cổ phiếu HOSE của phiên này.</span>
              : members.length ? (
                <>
                  <b className="font-semibold text-fg">{chips.find((c) => c.id === group)?.label ?? more.find((s) => s.id === group)?.label}</b>
                  <span>{fmtInt(members.length)} mã HOSE</span>
                  <span><b className="font-semibold text-pos">{fmtInt(members.filter((x) => (change(x, period) ?? 0) > 0).length)}</b> tăng, <b className="font-semibold text-neg">{fmtInt(members.filter((x) => (change(x, period) ?? 0) < 0).length)}</b> giảm {when}</span>
                </>
              ) : <span>Bấm một hình tròn hoặc tìm mã để xem chi tiết.{period !== "1" && " Mã thay đổi vượt thang nằm ở mép."}{live && ` Vòng loang là mã vừa đổi giá. Mã lớn cập nhật trong khoảng 20 giây, mã nhỏ khoảng 2 phút.${live.distribution!.untraded ? ` ${fmtInt(live.distribution!.untraded)} mã chưa khớp lệnh nằm ở 0%.` : ""}`}</span>}
          </div>
        </>
      )}
    </Band>
  );
}
