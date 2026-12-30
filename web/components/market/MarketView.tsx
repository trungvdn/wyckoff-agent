"use client";

// Trang VN-Index (tab đầu của /thi-truong), đọc từ trên xuống:
// 1. Chỉ số (IndexOverview, mockup 28/12/2026): điểm, trạng thái phiên, liên kết tới từng phần, biểu đồ Đường / Nến / So sánh
//    HOSE, dải ba hình (IndexDeck: phiên, phân bố mã, mã kéo chỉ số); nút Toàn màn hình mở biểu đồ kỹ thuật (MarketChart) phủ cả trang.
// 2. Cổ phiếu (StockSwarm, đổi sang bản đồ nhiệt + tác động), Ngành (SectorRotation), Khối ngoại (ForeignFlow), Đợt giảm
//    (DrawdownCompare), Xu hướng (TrendOutlook: mốc giá, điều kiện, thanh khoản, lịch công bố).
// 3. Cuối trang: làm mới, Dự đoán phiên tới, chọn phần hiển thị.
// Mỗi thẻ ghi phiên của số liệu ("Trong phiên · 10:24", "Cuối ngày · 18/12", "Phiên trước · 17/12"): số trong phiên lấy từ
// thanh chỉ số (`/api/market/indices-intraday`), số toàn thị trường từ `/api/market/breadth` (phiên đã đóng), phân tích kỹ
// thuật từ `/api/market`. Chỉ hiện "Trong phiên" khi số liệu đang tươi; mỗi nguồn lỗi thì chỉ phần dùng nguồn đó báo lỗi.
import { ArrowRight, CircleAlert, Eye, RefreshCw, Sprout } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { TabStatus } from "@/components/layout/TabStatus";
import { cx } from "@/components/ui/Card";
import { getPulseSummary } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtHourMinute, fmtInt } from "@/lib/format";
import type { PulseSummary } from "@/lib/games/pulse";
import { PULSE_GAME_HREF } from "@/lib/market";
import { MARKET_FONT_CLASS } from "@/lib/marketFont";
import { feedState } from "@/lib/marketSession";
import type { MarketOverview } from "@/lib/types";
import { DrawdownCompare } from "./DrawdownCompare";
import { ForeignFlow } from "./ForeignFlow";
import { IndexOverview } from "./IndexOverview";
import type { LiveBar } from "./MarketChart";
import { LiquidityPanel } from "./MarketFlow";
import { IndexContribution, MarketHeatmap } from "./MarketMovers";
import { DataTag, Segmented, type DataScope } from "./parts";
import { QuickViewProvider } from "./QuickView";
import { SectorRotation } from "./SectorRotation";
import { buildSnapshot } from "./snapshot";
import { StockSwarm } from "./StockSwarm";
import { TrendOutlook } from "./TrendOutlook";
import { INDEX_NAME } from "./trend";
import { useMarketData } from "./useMarketData";

type SectionId = "movers" | "flow" | "foreign" | "drawdown" | "trend";
const SECTION_LABEL: Record<SectionId, string> = {
  movers: "Cổ phiếu phía sau chỉ số", flow: "Ngành so với VN-Index", foreign: "Khối ngoại mua, bán",
  drawdown: "Các đợt giảm", trend: "Xu hướng, thanh khoản, lịch công bố",
};
const ANCHORS: { id: string; label: string; section?: SectionId }[] = [
  { id: "chi-so", label: "Chỉ số" }, { id: "co-phieu", label: "Cổ phiếu", section: "movers" }, { id: "nganh", label: "Ngành", section: "flow" },
  { id: "khoi-ngoai", label: "Khối ngoại", section: "foreign" },
  { id: "dot-giam", label: "Đợt giảm", section: "drawdown" }, { id: "xu-huong", label: "Xu hướng", section: "trend" },
];
const SECTIONS_KEY = "p2p.market.sections.v1";

/** Nút Dự đoán phiên tới: một dòng trạng thái nhỏ. */
function PulseButton() {
  const [p, setP] = useState<PulseSummary | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    getPulseSummary(ac.signal).then(setP).catch(() => setP(null));
    return () => ac.abort();
  }, []);
  const open = p?.status === "open";
  const note = !p ? null : open && !p.voted ? "Chưa gieo" : open ? "Đã gieo" : p.last?.status === "resolved" ? `+${fmtInt(p.last.seeds)} Hạt Mầm` : `Mở ${fmtHourMinute(p.opens_at)}`;
  return (
    <Link href={PULSE_GAME_HREF} title={p ? `Dự Đoán Phiên Mai, phiên ${fmtDate(p.day)}` : "Dự Đoán Phiên Mai"}
      className={cx("inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium no-underline transition-colors duration-150 max-sm:h-11",
        open && p && !p.voted ? "border-pos/50 bg-pos/10 text-fg hover:bg-pos/15" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
      <Sprout aria-hidden="true" className="size-4 text-medal-gold" />
      <span className="max-sm:hidden">Dự đoán phiên {p ? fmtDateShort(p.day) : "tới"}</span>
      <span className="sm:hidden">Dự đoán</span>
      {note && <span className={cx("rounded px-1.5 py-px text-xs", open && !p?.voted ? "bg-pos/20 text-pos" : "bg-raised text-muted")}>{note}</span>}
    </Link>
  );
}

function SectionMenu({ hidden, toggle }: { hidden: ReadonlySet<SectionId>; toggle: (s: SectionId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } return; }
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button ref={btn} type="button" aria-expanded={open} aria-controls="market-sections" onClick={() => setOpen(!open)} title="Tùy chọn hiển thị" aria-label="Tùy chọn hiển thị"
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-[13px] text-fg-2 transition-colors duration-150 hover:border-muted hover:text-fg max-sm:h-11">
        <Eye aria-hidden="true" className="size-4" /><span className="max-sm:hidden">Hiển thị</span>
      </button>
      {open && (
        <div id="market-sections" role="group" aria-label="Phần hiển thị trên trang" className="absolute right-0 bottom-full z-30 mb-1.5 max-sm:right-auto max-sm:left-0 flex w-72 flex-col gap-0.5 rounded-xl border border-line-strong bg-raised p-1.5 shadow-lg">
          {(Object.keys(SECTION_LABEL) as SectionId[]).map((s) => (
            <label key={s} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-fg hover:bg-surface">
              <input type="checkbox" checked={!hidden.has(s)} onChange={() => toggle(s)} className="size-4 accent-pos" />
              {SECTION_LABEL[s]}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function MarketView({ data }: { data: MarketOverview }) {
  const m = useMarketData(data);
  const d = m.overview.data ?? data;
  const name = INDEX_NAME[d.symbol] ?? d.symbol;
  const card = m.live.data?.indices.find((c) => c.id === "VNINDEX");
  const liveBar: LiveBar | null = useMemo(() => {
    if (!card || card.current_index == null || card.points_day <= d.as_of || !card.day_ohlc) return null;
    const o = card.day_ohlc;
    return { t: card.points_day, o: o.open, h: Math.max(o.high, card.current_index), l: Math.min(o.low, card.current_index), c: card.current_index, v: card.total_volume };
  }, [card, d.as_of]);
  const today = m.daily.data?.indices.find((i) => i.id === "VNINDEX")?.candles.at(-1);
  const b = m.breadth.data;
  const hose = b?.scopes.HOSE;
  const snap = buildSnapshot(d, card, today ? { date: today.date, open: today.open, high: today.high, low: today.low } : undefined, {
    day: b?.session_day ?? null,
    counts: hose ? { ceiling: hose.ceiling, up: hose.up, unchanged: hose.unchanged, down: hose.down, floor: hose.floor } : null,
    value: b?.health?.value ?? null,
  });
  const state = feedState(m.live.data, m.live.error != null);
  const updated = m.updatedAt ?? (m.live.data ? new Date(m.live.data.as_of) : null);

  // Phiên hiện tại: ngày giao dịch của thanh chỉ số (server quyết theo lịch nghỉ); số của ngày sớm hơn là "Phiên trước"
  const currentDay = card?.points_day ?? m.live.data?.session_day ?? d.as_of;
  const scopeOf = (day: string | null | undefined): DataScope | null => (!day ? null : { kind: day < currentDay ? "prev" : "eod", day });
  // Số trong phiên: tươi, nghỉ trưa, hoặc trễ (nguồn chậm: giờ là của số cuối nhận được, không phải giờ hiện tại)
  const liveScope: DataScope | null = card && snap.source === "live" && (state === "live" || state === "lunch" || state === "delayed")
    ? { kind: state === "lunch" ? "lunch" : state === "delayed" ? "delayed" : "live", day: card.points_day,
        at: state === "delayed" ? (card.updated ?? updated) : updated } : null;
  const breadthScope = scopeOf(b?.session_day);
  const techScope = scopeOf(d.as_of);
  // Giờ cạnh trạng thái phiên: của số cuối nhận được, chỉ khi cùng ngày với phiên đang hiện
  const stamp = (state === "delayed" ? card?.updated : null) ?? m.live.data?.as_of ?? null;

  const [stockView, setStockView] = useState<"swarm" | "map">("swarm");
  const [hidden, setHidden] = useState<ReadonlySet<SectionId>>(() => new Set());
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SECTIONS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc lựa chọn đã lưu một lần sau khi gắn
      if (raw) setHidden(new Set(JSON.parse(raw) as SectionId[]));
    } catch { /* bỏ qua */ }
  }, []);
  const toggleSection = (s: SectionId) => {
    const next = new Set(hidden);
    if (next.has(s)) next.delete(s); else next.add(s);
    setHidden(next);
    try { window.localStorage.setItem(SECTIONS_KEY, JSON.stringify([...next])); } catch { /* bỏ qua */ }
  };
  const ses = m.session.data;
  const liqNow = ses && ses.session_day === snap.day ? ses.liquidity.compare : null;

  const behind = card && card.points_day > d.as_of && state === "closed";
  const retryBreadth = () => void m.refresh();

  const structureScope = scopeOf(m.structure.data?.session_day);

  return (
    <QuickViewProvider breadth={b} scope={breadthScope}>
      <TabStatus kind="ok" text={`Dữ liệu đến ${fmtDate(snap.day)}`} />
      <main className={cx(MARKET_FONT_CLASS, "flex flex-col gap-4 pb-16")}>
        <IndexOverview d={d} name={name} snap={snap} state={state} updated={stamp?.slice(0, 10) === snap.day ? stamp : null}
          live={liveBar} card={card ?? null} cardLoading={m.live.data == null && m.live.error == null}
          structure={m.structure} breadth={m.breadth} liq={liqNow} onRetry={retryBreadth}
          tabs={ANCHORS.filter((a) => !a.section || !hidden.has(a.section))}
          notice={(behind || m.overview.error) && (
            <div role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-notice-warn/40 bg-notice-warn/10 px-3 py-2 text-[13px] text-pretty text-fg-2">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-notice-warn" />
              <span>
                {behind && <>Phiên {fmtDateShort(card!.points_day)} đã đóng; phân tích kỹ thuật và số liệu toàn thị trường đang chờ cập nhật nên còn ở phiên {fmtDateShort(d.as_of)}. </>}
                {m.overview.error && <>Chưa làm mới được phân tích kỹ thuật, đang hiện bản lúc mở trang. <button type="button" onClick={retryBreadth} disabled={m.refreshing} className="cursor-pointer font-semibold text-fg underline underline-offset-4 disabled:opacity-60">Thử lại</button></>}
              </span>
            </div>
          )} />

        {!hidden.has("movers") && (
          <StockSwarm breadth={m.breadth} structure={m.structure.data} tag={<DataTag scope={breadthScope} />} onRetry={retryBreadth} view={stockView}
            viewSwitch={<Segmented label="Kiểu xem cổ phiếu" value={stockView} onChange={setStockView} options={[{ id: "swarm", label: "Phân bố" }, { id: "map", label: "Bản đồ nhiệt" }]} />}
            alt={
              <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]">
                <MarketHeatmap breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
                <IndexContribution breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
              </div>
            } />
        )}
        {!hidden.has("flow") && (
          <SectorRotation structure={m.structure} breadth={b} tag={<DataTag scope={structureScope} />} onRetry={retryBreadth} />
        )}
        {!hidden.has("foreign") && <ForeignFlow foreign={m.foreign} tag={<DataTag scope={scopeOf(m.foreign.data?.session_day)} />} onRetry={retryBreadth} />}
        {!hidden.has("drawdown") && <DrawdownCompare structure={m.structure} onRetry={retryBreadth} />}
        {!hidden.has("trend") && (
          <TrendOutlook d={d} now={snap.value ?? d.close} tag={<DataTag scope={techScope} />}
            liquidity={<LiquidityPanel breadth={m.breadth} scope={breadthScope} session={m.session} liveScope={liveScope} onRetry={retryBreadth} />} />
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-6">
          <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            Paper2Pro mô tả trạng thái thị trường theo quy tắc cố định, không khuyến nghị mua bán.
            <Link href="/khoa-hoc" className="inline-flex items-center gap-0.5 text-fg-2 no-underline hover:text-fg">Học cách đọc các số này <ArrowRight aria-hidden="true" className="size-3" /></Link>
          </p>
          <div className="flex items-center gap-2">
            <SectionMenu hidden={hidden} toggle={toggleSection} />
            <button type="button" onClick={() => void m.refresh()} disabled={m.refreshing} aria-label="Làm mới số liệu" title="Làm mới số liệu"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 transition-colors duration-150 hover:border-muted hover:text-fg disabled:cursor-wait disabled:opacity-60 max-sm:size-11">
              <RefreshCw aria-hidden="true" className={cx("size-4", m.refreshing && "motion-safe:animate-spin")} />
            </button>
            <PulseButton />
          </div>
        </div>
      </main>
    </QuickViewProvider>
  );
}
