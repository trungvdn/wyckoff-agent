"use client";

// Panel "Nhận định thị trường" cạnh biểu đồ (V4), ba tab:
// - Tổng quan phiên: trong phiên (và sau đóng cửa khi số toàn thị trường chưa cập nhật) là nhận định của phiên hiện tại do
//   server sinh từ thẻ VN-Index và thanh khoản cùng giờ (wyckoff/market_session.py::live_brief); tổng kết của phiên đã
//   đóng (wyckoff/market_breadth.py::market_brief, có mã cổ phiếu tác động) nằm trong mục mở rộng bên dưới. Khi tổng kết
//   là của chính phiên hiện tại (sau khi đồng bộ cuối ngày) thì tổng kết là nội dung chính.
// - Xu hướng: quy tắc ba điều kiện của wyckoff/market.py::market_regime; bấm điều kiện để làm nổi đường trên biểu đồ.
// - Mốc kỹ thuật: EMA, SMA, đỉnh đáy 250 phiên, tham chiếu; hai khoảng cách khác mẫu số do server tính (`dist_pct` mẫu là
//   mốc, `reach_pct` mẫu là đóng cửa).
// Chiều cao panel theo biểu đồ ở màn rộng (MarketView đặt), nội dung dài thì cuộn trong panel. Chỉ mô tả trạng thái theo
// quy tắc, không dự báo, không khuyến nghị mua bán.
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, Lightbulb, MoveRight } from "lucide-react";
import { useState } from "react";
import { HelpTip } from "@/components/ui/HelpTip";
import { cx } from "@/components/ui/Card";
import { fmtChange, fmtDate, fmtDateShort, fmtDec1, fmtDec2, fmtInt, fmtPrice } from "@/lib/format";
import type { BriefItem, BriefTone, LiveBrief, MarketBreadth, MarketOverview, MarketSession, TrendCondition, TrendKind } from "@/lib/types";
import type { LineId } from "./MarketChart";
import { DataTag, Method, MOMENTUM_LABEL, momentumOf, PanelError, PanelSkeleton, tone, type DataScope } from "./parts";
import { SymbolButton } from "./QuickView";
import { TREND } from "./trend";
import type { Load } from "./useMarketData";

const KIND_META: Record<TrendKind, { icon: typeof ArrowUpRight; text: string; soft: string }> = {
  uptrend: { icon: ArrowUpRight, text: "text-pos", soft: "bg-pos-soft" },
  downtrend: { icon: ArrowDownRight, text: "text-neg", soft: "bg-neg-soft" },
  sideways: { icon: MoveRight, text: "text-fg-2", soft: "bg-raised" },
};

/** Điều kiện -> đường trên biểu đồ cần làm nổi. */
const COND_LINE: Record<TrendCondition["id"], LineId> = { close_fast: "sma_fast", fast_slow: "sma_slow", slope: "sma_fast" };
/** Mốc kỹ thuật -> đường trên biểu đồ (mốc khác không có đường). */
const LEVEL_LINE: Partial<Record<string, LineId>> = { ema_fast: "ema_fast", ema_slow: "ema_slow", sma_fast: "sma_fast", sma_slow: "sma_slow" };

type Tab = "session" | "trend" | "levels";
const TABS: { id: Tab; label: string }[] = [
  { id: "session", label: "Tổng quan phiên" },
  { id: "trend", label: "Xu hướng" },
  { id: "levels", label: "Mốc kỹ thuật" },
];

const pct = (x: number | null | undefined) => (x == null ? "—" : `${x > 0 ? "+" : x < 0 ? "-" : ""}${fmtDec2(Math.abs(x))}%`);

function conditionRow(up: TrendCondition, d: MarketOverview) {
  const [f, s] = d.sma_periods.map((p) => `SMA${p}`);
  const bull = up.met;      // điều kiện của chiều tăng đạt = nghiêng tăng
  if (up.id === "close_fast") {
    return { name: `Giá đóng cửa so với ${f}`, state: bull ? `Trên ${f}` : `Dưới ${f}`, bull,
      detail: `${fmtPrice(up.value)} / ${fmtPrice(up.threshold)}`, need: bull ? null : `cần tăng ${fmtDec2(Math.abs(up.gap_pct))}% để vượt lên` };
  }
  if (up.id === "fast_slow") {
    return { name: `${f} so với ${s}`, state: bull ? `${f} trên ${s}` : `${f} dưới ${s}`, bull,
      detail: `${fmtPrice(up.value)} / ${fmtPrice(up.threshold)}`, need: bull ? null : `còn cách ${fmtPrice(up.gap_points)} điểm` };
  }
  return { name: `Độ dốc ${f}`, state: bull ? "Đi lên" : "Đi xuống", bull, detail: `${pct(up.slope_pct)} so với 20 phiên trước`, need: null };
}

function ToneIcon({ t }: { t: "pos" | "neg" | "flat" }) {
  const cls = "mt-0.5 size-5 shrink-0";
  return t === "pos" ? <ArrowUpRight aria-hidden="true" className={cx(cls, "text-pos")} />
    : t === "neg" ? <ArrowDownRight aria-hidden="true" className={cx(cls, "text-neg")} /> : <MoveRight aria-hidden="true" className={cx(cls, "text-ref")} />;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 border-t border-line py-2 first:border-0 first:pt-0 max-sm:grid-cols-1 max-sm:gap-y-0.5">
      <span className="text-[13px] font-medium text-muted">{label}</span>
      <span className="text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">{children}</span>
    </li>
  );
}

function Movers({ item }: { item: BriefItem }) {
  if (!item.lead?.length) return <>{item.text}.</>;
  const group = (label: string | undefined, xs: { s: string; ctb: number }[]) => (
    <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className="text-muted">{label}</span>
      {xs.map((x) => (
        <span key={x.s} className="inline-flex items-baseline gap-1">
          <SymbolButton symbol={x.s} /><span className={cx("font-medium tabular-nums", tone(x.ctb))}>{fmtChange(x.ctb)}</span>
        </span>
      ))}
    </span>
  );
  return (
    <span className="flex flex-col gap-1">
      {group(item.lead_label, item.lead)}
      {item.drag && item.drag.length > 0 && group(item.drag_label, item.drag)}
      <span className="text-xs text-muted">điểm, ước tính theo vốn hóa</span>
    </span>
  );
}

/** Tổng kết phiên đã đóng (cuối ngày, toàn thị trường): tiêu đề, tóm tắt, các ý có mã cổ phiếu bấm được. */
function ClosedSummary({ b, compact }: { b: NonNullable<MarketBreadth["brief"]>; compact?: boolean }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1">
        <p className={cx("m-0 flex items-start gap-1.5 leading-snug font-semibold text-pretty text-fg", compact ? "text-[15px]" : "text-[17px]")}>
          <ToneIcon t={b.tone === "pos" ? "pos" : b.tone === "neg" ? "neg" : "flat"} /><span>{b.title}</span>
        </p>
        <p className="m-0 text-sm leading-relaxed text-pretty text-fg-2">{b.summary}</p>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {b.items.map((x) => <Row key={x.id} label={x.label}>{x.id === "movers" ? <Movers item={x} /> : <>{x.text}.</>}</Row>)}
      </ul>
    </div>
  );
}

const TONE_TEXT: Record<BriefTone, string> = { pos: "text-pos", neg: "text-neg", flat: "text-fg" };

/** Mốc gần nhất phía trên và phía dưới giá đóng cửa trong các đường trung bình, đỉnh, đáy 250 phiên (số do server tính). */
function nearestLevels(d: MarketOverview) {
  const xs = (d.levels ?? []).filter((l) => l.id !== "ref" && l.reach_pct != null);
  const above = xs.filter((l) => l.reach_pct! > 0).sort((a, b) => a.reach_pct! - b.reach_pct!)[0] ?? null;
  const below = xs.filter((l) => l.reach_pct! < 0).sort((a, b) => b.reach_pct! - a.reach_pct!)[0] ?? null;
  return { above, below };
}

function SessionTab({ live, breadth, closedScope, d, onRetry }: {
  live: LiveBrief | null; breadth: Load<MarketBreadth>; closedScope: DataScope | null; d: MarketOverview; onRetry: () => void;
}) {
  const [open, setOpen] = useState(false);
  const closed = breadth.data?.brief ?? null;
  // Tổng kết cuối ngày cùng phiên với nhận định trong phiên (đã đồng bộ sau đóng cửa): tổng kết đầy đủ hơn, dùng làm chính.
  // Tổng kết của phiên trước không bao giờ thay cho nhận định phiên hiện tại: chỉ nằm trong mục gập.
  const primaryLive = live != null && (!closed || closed.day < live.day);
  const kind = d.trend.kind;
  if (live && primaryLive) {
    // Điều kiện quan sát do server sinh (wyckoff/market_session.py::live_brief), dạng "Chủ đề: câu hỏi có số"
    const watch = live.watch.slice(0, 3).map((w) => { const i = w.indexOf(": "); return i > 0 && i < 16 ? { topic: w.slice(0, i), text: w.slice(i + 2) } : { topic: null, text: w }; });
    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <p className="m-0 flex items-start gap-1.5 text-[17px] leading-snug font-semibold text-pretty text-fg"><ToneIcon t={live.tone} /><span>{live.title}</span></p>
          <p className="m-0 text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">{live.summary}</p>
        </div>
        <dl className="m-0 flex flex-col rounded-lg bg-sunken px-3 py-1 text-[13px] tabular-nums [&>div:last-child]:border-b-0">
          {live.assess.map((x) => (
            <div key={x.id} className="flex items-center gap-3 border-b border-line/60 py-2">
              <dt className="min-w-0 flex-1 text-fg-2">{x.label}<span className="block text-xs text-muted">{x.detail}</span></dt>
              <dd className={cx("m-0 shrink-0 text-right font-semibold", TONE_TEXT[x.tone])}>{x.value}</dd>
            </div>
          ))}
          {kind && (
            <div className="flex items-center gap-3 border-b border-line/60 py-2">
              <dt className="min-w-0 flex-1 text-fg-2">Xu hướng trung hạn<span className="block text-xs text-muted">{fmtInt(d.trend.sessions)} phiên, theo mô hình</span></dt>
              <dd className={cx("m-0 shrink-0 text-right font-semibold", KIND_META[kind].text)}>{TREND[kind].label.replace("Xu hướng ", "").replace(/^./, (c) => c.toUpperCase())}</dd>
            </div>
          )}
        </dl>
        {watch.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold tracking-wide text-muted uppercase">Điểm cần theo dõi</span>
            <ul className="m-0 flex list-disc flex-col gap-1.5 pl-4 text-[13px] leading-relaxed text-fg-2 tabular-nums marker:text-muted">
              {watch.map((w) => <li key={w.text}>{w.topic && <span className="font-medium text-fg">{w.topic}: </span>}{w.text}</li>)}
            </ul>
          </div>
        )}
        {closed && (
          <div className="rounded-lg border border-line">
            <button type="button" aria-expanded={open} aria-controls="closed-summary" onClick={() => setOpen(!open)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] font-medium text-fg-2 transition-colors duration-150 hover:text-fg">
              Tổng kết phiên {fmtDateShort(closed.day)}<span className="font-normal text-muted">· mã tác động, ngành</span>
              <ChevronDown aria-hidden="true" className={cx("ml-auto size-4 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
            </button>
            {open && <div id="closed-summary" className="border-t border-line p-3"><ClosedSummary b={closed} compact /></div>}
          </div>
        )}
        {!closed && breadth.error && <PanelError compact message={breadth.error} onRetry={onRetry} />}
      </div>
    );
  }
  if (breadth.loading && !closed) return <PanelSkeleton rows={6} />;
  if (breadth.error && !closed) return <PanelError message={breadth.error} onRetry={onRetry} />;
  if (!closed) return <p className="m-0 text-sm text-muted">Chưa đủ số liệu cổ phiếu của phiên gần nhất để viết nhận định. Số chỉ số và biểu đồ vẫn dùng được.</p>;
  return (
    <div className="flex flex-col gap-3">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium tracking-wide text-muted uppercase">Tổng kết phiên {fmtDateShort(closed.day)}</span>
        {closedScope?.kind === "prev" && <DataTag scope={closedScope} />}
      </span>
      <ClosedSummary b={closed} />
      {kind && <p className="m-0 text-[13px] text-fg-2">Xu hướng trung hạn: {TREND[kind].label.toLowerCase()} theo mô hình, {fmtInt(d.trend.sessions)} phiên.</p>}
      <a href="#market-movers" className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg text-[13px] font-medium text-pos no-underline hover:underline max-sm:h-11">
        Xem bản đồ nhiệt và đóng góp <ArrowRight aria-hidden="true" className="size-3.5" />
      </a>
    </div>
  );
}

/** Ngắn hạn theo EMA (số server tính): giá trên EMA nhanh và EMA nhanh trên EMA chậm là tăng, ngược lại là giảm. */
function shortTerm(d: MarketOverview): { label: string; tone: string; why: string } | null {
  const f = d.levels?.find((l) => l.id === "ema_fast"), sl = d.levels?.find((l) => l.id === "ema_slow");
  if (!f || !sl || d.close == null) return null;
  const up = d.close > f.value && f.value > sl.value, down = d.close < f.value && f.value < sl.value;
  return {
    label: up ? "Tăng" : down ? "Giảm" : "Giằng co", tone: up ? "text-pos" : down ? "text-neg" : "text-fg-2",
    why: `Đóng cửa ${fmtPrice(d.close)} ${d.close > f.value ? "trên" : "dưới"} ${f.label} (${fmtPrice(f.value)}), ${f.label} ${f.value > sl.value ? "trên" : "dưới"} ${sl.label} (${fmtPrice(sl.value)})`,
  };
}

function TrendTab({ d, highlight, onHighlight, momentum }: {
  d: MarketOverview; highlight: LineId | null; onHighlight: (l: LineId | null) => void; momentum: { d5: number | null; day: string | null };
}) {
  const kind = d.trend.kind;
  const c = d.conditions;
  const [f] = d.sma_periods.map((p) => `SMA${p}`);
  if (!kind || !c) return <p className="m-0 text-sm text-muted">Chưa đủ dữ liệu để xác định xu hướng: cần ít nhất {fmtInt(d.trend.required_bars)} phiên.</p>;
  const meta = KIND_META[kind];
  const Icon = meta.icon;
  const rows = c.up.map((x) => ({ ...conditionRow(x, d), id: x.id }));
  const bullCount = rows.filter((r) => r.bull).length;
  const exit = kind === "downtrend" ? `đóng cửa trên ${f} thì hết xu hướng giảm, chuyển sang đi ngang.`
    : kind === "uptrend" ? `đóng cửa dưới ${f} thì hết xu hướng tăng, chuyển sang đi ngang.`
    : `cần đủ 3 điều kiện cùng chiều để thành xu hướng; hiện ${fmtInt(bullCount)}/3 điều kiện nghiêng tăng.`;
  const st = shortTerm(d);
  const mo = momentumOf(momentum.d5);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className={cx("inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[15px] font-bold", meta.soft, meta.text)}>
          <Icon aria-hidden="true" className="size-4" strokeWidth={2.5} />{TREND[kind].label}
        </span>
        <span className="text-[13px] text-muted tabular-nums">trung hạn · duy trì {fmtInt(d.trend.sessions)} phiên · từ {fmtDate(d.trend.since)}</span>
      </div>
      <dl className="m-0 flex flex-col rounded-lg bg-sunken px-3 py-1 text-[13px] tabular-nums [&>div:last-child]:border-b-0">
        <div className="flex items-center gap-3 border-b border-line/60 py-2">
          <dt className="min-w-0 flex-1 text-fg-2">Trung hạn<span className="block text-xs text-muted">SMA{d.sma_periods[0]}, SMA{d.sma_periods[1]}, độ dốc SMA{d.sma_periods[0]}</span></dt>
          <dd className={cx("m-0 shrink-0 text-right font-semibold", meta.text)}>{TREND[kind].label.replace("Xu hướng ", "").replace(/^./, (c) => c.toUpperCase())}</dd>
        </div>
        {st && (
          <div className="flex items-center gap-3 border-b border-line/60 py-2">
            <dt className="min-w-0 flex-1 text-fg-2">Ngắn hạn<span className="block text-xs text-muted">{st.why}</span></dt>
            <dd className={cx("m-0 shrink-0 text-right font-semibold", st.tone)}>{st.label}</dd>
          </div>
        )}
        <div className="flex items-center gap-3 border-b border-line/60 py-2">
        <dt className="min-w-0 flex-1 text-fg-2">Độ rộng 5 phiên<span className="block text-xs text-muted">{momentum.d5 == null ? "Chưa đủ lịch sử độ rộng" : `Mã HOSE trên MA50 ${momentum.d5 > 0 ? "+" : ""}${fmtDec1(momentum.d5)} điểm %`}</span></dt>
        <dd className={cx("m-0 shrink-0 text-right font-semibold", mo === "up" ? "text-pos" : mo === "down" ? "text-neg" : "text-fg-2")}>{mo ? MOMENTUM_LABEL[mo] : "—"}</dd>
        </div>
      </dl>
      <p className="m-0 text-[13px] leading-relaxed text-pretty text-fg-2"><span className="font-medium text-fg">Đổi trạng thái khi</span> {exit}</p>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted">Điều kiện của quy tắc · bấm để xem đường trên biểu đồ</span>
        <ul className="m-0 flex list-none flex-col divide-y divide-line overflow-hidden rounded-lg border border-line p-0">
          {rows.map((r) => {
            const line = COND_LINE[r.id];
            const on = highlight === line;
            return (
              <li key={r.id}>
                <button type="button" aria-pressed={on} onClick={() => onHighlight(on ? null : line)}
                  className={cx("grid min-h-11 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2 text-left transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
                    on && "bg-raised shadow-[inset_3px_0_0_var(--color-pos)]")}>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[13px] text-fg">{r.name}</span>
                    <span className="text-xs text-muted tabular-nums">{r.detail}{r.need ? ` · ${r.need}` : ""}</span>
                  </span>
                  <span className={cx("inline-flex items-center gap-1 text-[13px] font-semibold whitespace-nowrap", r.bull ? "text-pos" : "text-neg")}>
                    {r.bull ? <ArrowUpRight aria-hidden="true" className="size-3.5" /> : <ArrowDownRight aria-hidden="true" className="size-3.5" />}
                    {r.state}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="m-0 text-xs text-muted">Trạng thái theo mô hình tại phiên đã đóng {fmtDateShort(d.as_of)}, không phải dự báo.</p>
    </div>
  );
}

function LevelsTab({ d, highlight, onHighlight }: { d: MarketOverview; highlight: LineId | null; onHighlight: (l: LineId | null) => void }) {
  const levels = d.levels ?? [];
  if (!levels.length) return <p className="m-0 text-sm text-muted">Chưa đủ dữ liệu để tính các mốc kỹ thuật.</p>;
  const near = nearestLevels(d);
  const isNear = (id: string) => id === near.above?.id || id === near.below?.id;
  return (
    <div className="flex flex-col gap-2">
      <table className="w-full border-separate border-spacing-0 text-[13px] tabular-nums">
        <caption className="mb-1.5 text-left text-xs leading-relaxed text-muted">
          Gốc so sánh: đóng cửa phiên {fmtDateShort(d.as_of)} là {fmtPrice(d.close)}. Mốc gần nhất phía trên và phía dưới được tô đậm.
        </caption>
        <thead>
          <tr className="text-right text-xs text-muted [&>th]:border-b [&>th]:border-line [&>th]:pb-1.5 [&>th]:font-medium">
            <th scope="col" className="text-left">Mốc</th>
            <th scope="col">Giá trị</th>
            <th scope="col"><span className="inline-flex items-center justify-end gap-1">Giá so mốc<HelpTip term="Giá so mốc">(Đóng cửa − Mốc) ÷ Mốc. Ví dụ −3,0%: giá đang thấp hơn mốc 3,0% tính theo mốc.</HelpTip></span></th>
            <th scope="col"><span className="inline-flex items-center justify-end gap-1">Để chạm<HelpTip term="Để chạm mốc">(Mốc − Đóng cửa) ÷ Đóng cửa. Ví dụ +3,1%: giá cần tăng 3,1% từ đóng cửa để chạm mốc. Khác cột trước vì khác mẫu số.</HelpTip></span></th>
          </tr>
        </thead>
        <tbody>
          {levels.map((l) => {
            const line = LEVEL_LINE[l.id];
            const on = line != null && highlight === line;
            const hot = isNear(l.id);
            return (
              <tr key={l.id} className={cx("text-right [&>*]:border-b [&>*]:border-line/60 [&>*]:py-2", on && "bg-raised", hot ? "text-fg" : "text-fg-2")}>
                <th scope="row" className={cx("pr-2 text-left", hot ? "font-semibold" : "font-normal")}>
                  {line ? (
                    <button type="button" aria-pressed={on} onClick={() => onHighlight(on ? null : line)} title="Xem đường này trên biểu đồ"
                      className="cursor-pointer rounded text-left underline decoration-line-strong decoration-dotted underline-offset-4 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
                      {l.label}
                    </button>
                  ) : l.label}
                  {hot && <span className="ml-1.5 text-xs font-normal text-muted">{l.id === near.above?.id ? "gần nhất ↑" : "gần nhất ↓"}</span>}
                  {l.date && l.id !== "ref" ? <span className="block text-xs font-normal text-muted">{fmtDateShort(l.date)}</span> : null}
                </th>
                <td className={hot ? "font-semibold" : "font-medium"}>{fmtPrice(l.value)}</td>
                <td>{pct(l.dist_pct)}</td>
                <td className={hot ? "font-semibold" : ""}>{pct(l.reach_pct)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function MarketInsights({ d, session, breadth, liveScope, closedScope, techScope, highlight, onHighlight, onRetry, className, momentum }: {
  d: MarketOverview; session: Load<MarketSession>; breadth: Load<MarketBreadth>; momentum: { d5: number | null; day: string | null };
  liveScope: DataScope | null; closedScope: DataScope | null; techScope: DataScope | null;
  highlight: LineId | null; onHighlight: (l: LineId | null) => void; onRetry: () => void; className?: string;
}) {
  const [tab, setTab] = useState<Tab>("session");
  const live = session.data?.brief ?? null;
  const liveTag: DataScope | null = live ? (liveScope ?? { kind: "eod", day: live.day }) : null;
  const closed = breadth.data?.brief ?? null;
  const showLive = live != null && (!closed || closed.day < live.day);
  const tag = tab === "session" ? (showLive ? liveTag : closedScope) : techScope;
  const method = tab === "session"
    ? "Nhận định tự động theo quy tắc cố định. Trong phiên: chỉ số tăng, giảm khi lệch tham chiếu quá 0,2%; độ rộng nghiêng về một bên khi số mã bên đó gấp 1,2 lần bên kia; thanh khoản là khối lượng khớp của VN-Index cộng dồn tới cùng mốc giờ, so với trung bình 20 phiên trước tại mốc đó, cao hoặc thấp hơn khi lệch quá 10%. Tổng kết cuối ngày dùng giá đóng cửa của từng cổ phiếu; đóng góp điểm ước tính theo vốn hóa, chưa điều chỉnh tỷ lệ tự do chuyển nhượng. Không suy diễn nguyên nhân, không khuyến nghị mua bán."
    : tab === "trend"
      ? `Xu hướng tăng khi đủ 3 điều kiện: giá đóng cửa trên SMA${d.sma_periods[0]}, SMA${d.sma_periods[0]} trên SMA${d.sma_periods[1]} và SMA${d.sma_periods[0]} cao hơn 20 phiên trước. Xu hướng giảm khi cả 3 điều kiện ngược lại; còn lại là đi ngang. Đây là trạng thái theo mô hình tại phiên đã đóng, không phải dự báo.`
      : "EMA, SMA tính trên giá đóng cửa; đỉnh, đáy 250 phiên theo giá cao, thấp trong phiên. Khoảng cách tính từ đóng cửa phiên đã đóng gần nhất, không dùng điểm trong phiên.";
  return (
    <section aria-labelledby="insights-h" className={cx("flex min-w-0 flex-col rounded-xl border border-line bg-surface", className)}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-4 pt-4 sm:px-5">
        <h2 id="insights-h" className="m-0 mr-auto flex items-center gap-2 text-base font-semibold text-fg">
          <Lightbulb aria-hidden="true" className="size-[18px] text-muted" />Nhận định thị trường
        </h2>
        {tag && <DataTag scope={tag} shared />}
        <Method>{method}</Method>
      </div>
      <div role="tablist" aria-label="Nội dung nhận định" className="mt-2 flex border-b border-line px-2 sm:px-3">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`insight-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`insight-panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cx("-mb-px h-10 cursor-pointer border-b-2 px-2.5 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos max-sm:h-11",
              tab === t.id ? "border-pos font-semibold text-fg" : "border-transparent text-muted hover:text-fg")}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`insight-panel-${tab}`} aria-labelledby={`insight-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5">
        {tab === "session" && <SessionTab live={live} breadth={breadth} closedScope={closedScope} d={d} onRetry={onRetry} />}
        {tab === "trend" && <TrendTab d={d} highlight={highlight} onHighlight={onHighlight} momentum={momentum} />}
        {tab === "levels" && <LevelsTab d={d} highlight={highlight} onHighlight={onHighlight} />}
      </div>
      <p className="m-0 border-t border-line px-4 py-2 text-xs text-muted sm:px-5">Nhận định tự động từ dữ liệu, không phải khuyến nghị mua bán.</p>
    </section>
  );
}
