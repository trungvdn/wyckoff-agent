"use client";

// Cột phải cạnh biểu đồ (Wyckoff Snapshot), bốn tab trong một thẻ: Tổng quan (trạng thái, xu hướng, trading range),
// Mức giá (biên TR, kháng cự / hỗ trợ, giá hiện tại, mục tiêu P&F), Cấu trúc (các trading range đã qua), Sự kiện (gần
// nhất). Chỉ trình bày dữ liệu `Analysis` đã có, đổi tab không gọi API. Bấm sự kiện hay cấu trúc thì biểu đồ tô sáng và
// cuộn tới phiên đó.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPct, fmtPrice } from "@/lib/format";
import type { Analysis, RangeBox, StepStatus } from "@/lib/types";
import { useChartActive, useChartFocus } from "./ChartFocus";
import { EventDetail } from "./EventDetail";
import { StateMark } from "./EventState";
import { modelOf } from "./insight";
import { currentRange, distancePct, KindBadge, rangeStructure, stageTone, STATUS_LABEL, StatusMark, type EventStatus } from "./wyckoffUi";

const RECENT_EVENTS = 8;
const MARKET_TREND: Record<string, string> = { uptrend: "Tăng", downtrend: "Giảm", sideways: "Đi ngang" };
export const TIMELINE_HASH = "#su-kien";

function Group({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-line px-4 py-3.5 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px]">
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 text-right font-medium text-fg">{children}</dd>
    </div>
  );
}

/** Dải bước pha A–E (hoặc trạng thái Markup) thu nhỏ: bước hiện tại sáng màu giai đoạn. */
function MiniSteps({ steps, bar }: { steps: { id: string; status: StepStatus }[]; bar: string }) {
  return (
    <ol aria-label="Tiến trình" className="m-0 flex list-none gap-1 p-0">
      {steps.map((s) => (
        <li key={s.id} aria-current={s.status === "current" ? "step" : undefined} className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={cx("h-1.5 rounded-full", s.status === "current" ? bar : s.status === "done" ? cx(bar, "opacity-40") : "bg-pending")} />
          <span className={cx("truncate text-center font-mono text-[11px]", s.status === "current" ? "font-semibold text-fg" : "text-muted")}>{s.id}</span>
        </li>
      ))}
    </ol>
  );
}

function StatusGroup({ d }: { d: Analysis }) {
  const s = d.stage;
  const tone = stageTone(s);
  const verdict = s.primary === "distribution" ? s.distribution : s.accumulation;
  const steps = s.view === "range"
    ? (s.primary === "distribution" && s.distribution_phase ? s.distribution_phase.steps : d.phase.steps)
    : s.trend_steps;
  const status: EventStatus | null = s.view === "range" ? verdict?.level ?? null : s.revision_status;
  const c = d.confidence;
  return (
    <Group title="Trạng thái Wyckoff">
      <p className={cx("m-0 inline-flex max-w-full items-center gap-2 self-start text-lg leading-tight font-bold tracking-tight", tone.text)}>
        <span aria-hidden="true" className={cx("size-2 flex-none rounded-full", tone.bar)} />
        {s.title}
      </p>
      <p className="m-0 font-mono text-xs text-muted">
        {s.structure_type}
        {s.since ? ` · từ ${fmtDate(s.since)}` : ""}
      </p>
      {steps.length > 0 && <MiniSteps steps={steps} bar={tone.bar} />}
      <dl className="m-0 flex flex-col gap-1.5">
        {s.view === "range" && <Row label="Pha">{s.primary === "distribution" && s.distribution_phase ? s.distribution_phase.title : d.phase.title}</Row>}
        {c.score != null && <Row label="Độ tin cậy">{c.level} · điểm {c.score > 0 ? "+" : ""}{c.score}</Row>}
        {c.score == null && s.evidence && <Row label="Bằng chứng">{s.evidence.level} · {s.evidence.met}/{s.evidence.total}</Row>}
        {s.strength && <Row label="Cung cầu">{s.strength.headline}</Row>}
        {status && <Row label="Trạng thái"><StatusMark status={status} className="text-[13px]" /></Row>}
      </dl>
    </Group>
  );
}

function TrendGroup({ d }: { d: Analysis }) {
  const s = d.stage;
  const secondary = s.trend_state ?? (s.strength?.correction.active ? "Đang có nhịp điều chỉnh" : null);
  if (!s.market.state && !s.market.structure && !secondary && !d.market) return null;
  return (
    <Group title="Xu hướng">
      <dl className="m-0 flex flex-col gap-1.5">
        {s.market.state && <Row label="Chính">{s.market.state}</Row>}
        {secondary && <Row label="Phụ">{secondary}</Row>}
        {s.market.structure && <Row label="Cấu trúc">{s.market.structure}</Row>}
        {s.market.leaning && <Row label="Nghiêng về">{s.market.leaning}</Row>}
        {d.market && (
          <Row label={d.market.benchmark}>
            {MARKET_TREND[d.market.trend] ?? d.market.trend}
            {d.market.rs_change_60d_pct != null && <span className="ml-1.5 font-mono text-xs font-normal text-muted tabular-nums">RS 60p {fmtPct(d.market.rs_change_60d_pct)}</span>}
          </Row>
        )}
      </dl>
    </Group>
  );
}

/** Vị trí giá đóng cửa trong range: thước ngang từ hỗ trợ đến kháng cự, ngoài range thì kim nằm ở mép kèm mũi tên. */
function RangeGauge({ price, support, resistance }: { price: number; support: number; resistance: number }) {
  const pos = (price - support) / (resistance - support);
  const clamped = Math.min(Math.max(pos, 0), 1);
  const where = pos > 1 ? "trên kháng cự" : pos < 0 ? "dưới hỗ trợ" : "trong range";
  return (
    <div className="flex flex-col gap-1">
      <div role="img" aria-label={`Giá ${fmtPrice(price)} ${where}`} className="relative h-2 rounded-full bg-raised">
        <span className="absolute inset-y-0 left-0 rounded-full bg-line-strong" style={{ width: `${clamped * 100}%` }} />
        <span
          aria-hidden="true"
          style={{ left: `${clamped * 100}%` }}
          className={cx("absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full shadow-[0_0_0_2px_var(--color-surface)]", pos > 1 ? "bg-pos" : pos < 0 ? "bg-neg" : "bg-fg")}
        />
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted tabular-nums">
        <span>{fmtPrice(support)}</span>
        <span className={cx(pos > 1 ? "text-pos" : pos < 0 ? "text-neg" : "text-fg-2")}>Giá {where}</span>
        <span>{fmtPrice(resistance)}</span>
      </div>
    </div>
  );
}

function RangeGroup({ d }: { d: Analysis }) {
  const cr = currentRange(d);
  const last = d.bars[d.bars.length - 1];
  if (!cr || !last) return null;
  const r = cr.range;
  const st = rangeStructure(r, d.stage_segments);
  const bars = r.i1 - r.i0 + 1;
  const width = distancePct(r.resistance, r.support);
  return (
    <Group title={cr.current ? "Trading range hiện tại" : "Trading range gần nhất"} aside={<span className="font-mono text-[11px] text-muted">TR#{r.id}{st ? ` · ${st.label}` : ""}</span>}>
      <RangeGauge price={last.c} support={r.support} resistance={r.resistance} />
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1.5">
        <Row label="Cao">{fmtPrice(r.resistance)}</Row>
        <Row label="Thấp">{fmtPrice(r.support)}</Row>
        <Row label="Giữa">{fmtPrice((r.resistance + r.support) / 2)}</Row>
        {width != null && <Row label="Độ rộng">{fmtDec1(width)}%</Row>}
        <Row label="Thời gian">{fmtInt(bars)} {d.timeframe === "1W" ? "tuần" : "phiên"}</Row>
        {d.bars[r.i0] && <Row label="Bắt đầu">{fmtDateShort(d.bars[r.i0].t, "full")}</Row>}
      </dl>
      {!cr.current && <p className="m-0 text-xs text-muted">Giá đã rời range này; cấu trúc hiện tại chưa có range mới.</p>}
    </Group>
  );
}

type Rung = { key: string; label: string; hint?: string; price: number; kind: "trh" | "trl" | "res" | "sup" | "target" | "now" };
const RUNG_MARK: Record<Rung["kind"], string> = {
  trh: "border-t-2 border-dashed border-fg-2",
  trl: "border-t-2 border-dashed border-fg-2",
  res: "border-t-2 border-dotted border-pos",
  sup: "border-t-2 border-dotted border-neg",
  target: "border-t-2 border-dotted border-event",
  now: "border-t-2 border-fg",
};

/** Bậc thang mức giá, xếp từ cao xuống thấp; ký hiệu nét cùng kiểu đường trên biểu đồ. Mức xác nhận đặt tên Kháng cự
 *  hoặc Hỗ trợ theo vị trí so với giá, tên gốc của engine ở dòng phụ. */
function LevelsPanel({ d }: { d: Analysis }) {
  const targetNote = modelOf(d).targetNote;
  const last = d.bars[d.bars.length - 1];
  const cr = currentRange(d);
  const rungs: Rung[] = [];
  if (!last) return <Empty>Chưa có dữ liệu giá.</Empty>;
  if (cr?.current) {
    rungs.push(
      { key: "trh", label: `Biên trên TR#${cr.range.id}`, price: cr.range.resistance, kind: "trh" },
      { key: "trl", label: `Biên dưới TR#${cr.range.id}`, price: cr.range.support, kind: "trl" },
    );
  }
  for (const lv of d.levels) {
    if (lv.price == null) continue;
    const above = lv.price >= last.c;
    rungs.push({ key: lv.id, label: above ? "Kháng cự" : "Hỗ trợ", hint: `${lv.type === "confirm" ? "Xác nhận" : "Vô hiệu"}: ${lv.label}`, price: lv.price, kind: lv.type === "confirm" ? "res" : "sup" });
  }
  for (const t of [d.target, d.target_down]) {
    if (!t) continue;
    const dir = t.direction === "up" ? "lên" : "xuống";
    rungs.push({ key: `t-${t.direction}`, label: `Mục tiêu P&F ${dir}`, hint: `Thận trọng${t.provisional ? ", tạm tính" : ""}${t.reached ? ", đã đạt" : ""}`, price: t.conservative, kind: "target" });
    if (t.aggressive !== t.conservative) rungs.push({ key: `ta-${t.direction}`, label: `Mục tiêu P&F ${dir}`, hint: "Tích cực", price: t.aggressive, kind: "target" });
  }
  rungs.push({ key: "now", label: "Giá hiện tại", hint: `Đóng cửa ${fmtDateShort(last.t, "full")}`, price: last.c, kind: "now" });
  rungs.sort((a, b) => b.price - a.price);
  return (
    <Group title="Mức giá chính">
      <ol className="m-0 -mx-1.5 flex list-none flex-col p-0">
        {rungs.map((g) => {
          const dist = g.kind === "now" ? null : distancePct(g.price, last.c);
          return (
            <li key={g.key} className={cx("grid grid-cols-[14px_minmax(0,1fr)_auto_3.25rem] items-center gap-2 rounded-md px-1.5 py-1.5 text-[13px]", g.kind === "now" && "bg-raised")}>
              <span aria-hidden="true" className={cx("w-3.5", RUNG_MARK[g.kind])} />
              <span className="flex min-w-0 flex-col">
                <span className={cx("truncate", g.kind === "now" ? "font-semibold text-fg" : "text-fg-2")}>{g.label}</span>
                {g.hint && <span className="truncate text-[11px] text-muted" title={g.hint}>{g.hint}</span>}
              </span>
              <span className="font-mono font-semibold text-fg tabular-nums">{fmtPrice(g.price)}</span>
              <span className={cx("text-right font-mono text-[11px] tabular-nums", dist == null ? "text-muted" : dist > 0 ? "text-pos" : "text-neg")}>
                {dist == null ? "" : fmtPct(dist)}
              </span>
            </li>
          );
        })}
      </ol>
      {targetNote && <p className="m-0 rounded-md border border-event/40 bg-event-soft px-2.5 py-1.5 text-xs leading-snug text-fg-2">{targetNote}</p>}
      <p className="m-0 text-[11px] text-faint">% là khoảng cách so với giá đóng cửa cuối. Ký hiệu nét giống đường trên biểu đồ.</p>
    </Group>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 px-4 py-6 text-center text-[13px] text-muted">{children}</p>;
}

const RANGE_STATE = (r: RangeBox) => (r.current ? "Hiện tại" : r.active ? "Đang hoạt động" : "Đã kết thúc");

/** Các trading range đã nhận diện, mới nhất trước: phân loại cấu trúc, vòng đời (tiềm năng, đang hình thành, xác nhận),
 *  thời gian và biên giá. Bấm thì biểu đồ tô sáng và cuộn tới phiên bắt đầu range. */
function StructuresPanel({ d }: { d: Analysis }) {
  const focus = useChartFocus();
  const activeId = useChartActive()?.id;
  const ranges = [...d.ranges].sort((a, b) => b.i1 - a.i1);
  if (!ranges.length) return <Empty>Chưa có trading range trong dữ liệu đã phân tích.</Empty>;
  return (
    <Group title="Cấu trúc đã nhận diện" aside={<span className="font-mono text-[11px] text-muted">{ranges.length}</span>}>
      <ol className="m-0 -mx-1.5 flex list-none flex-col p-0">
        {ranges.map((r) => {
          const st = rangeStructure(r, d.stage_segments);
          const from = d.bars[r.i0]?.t;
          const to = d.bars[r.i1]?.t;
          const target = from ? { id: `tr-${r.id}`, kind: `TR#${r.id}`, date: from } : null;
          return (
            <li key={r.id}>
              <button
                type="button"
                disabled={!target || !focus}
                aria-pressed={focus?.pinned?.id === `tr-${r.id}`}
                onMouseEnter={() => target && focus?.hover(target)}
                onMouseLeave={() => focus?.hover(null)}
                onClick={() => target && focus?.togglePin(target)}
                className={cx(
                  "flex w-full cursor-pointer flex-col gap-1 rounded-md px-1.5 py-2 text-left transition-colors disabled:cursor-default",
                  activeId === `tr-${r.id}` ? "bg-raised" : "hover:bg-raised/60",
                )}
              >
                <span className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="min-w-0 truncate font-medium text-fg">
                    <span className="font-mono">TR#{r.id}</span>
                    <span className="text-fg-2">{st ? ` · ${st.label}` : " · Chưa rõ cấu trúc"}</span>
                  </span>
                  <span className={cx("flex-none text-[11px]", r.current ? "font-semibold text-fg" : "text-muted")}>{RANGE_STATE(r)}</span>
                </span>
                <span className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted tabular-nums">
                  <span>{from ? fmtDateShort(from, "full") : "—"} – {to ? fmtDateShort(to, "full") : "—"}</span>
                  <span>{fmtPrice(r.support)}–{fmtPrice(r.resistance)}</span>
                </span>
                {st && <StatusMark status={st.lifecycle} />}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="m-0 text-[11px] text-faint">Vòng đời theo dải giai đoạn của engine: {STATUS_LABEL.potential.toLowerCase()}, {STATUS_LABEL.developing.toLowerCase()}, {STATUS_LABEL.confirmed.toLowerCase()}.</p>
    </Group>
  );
}

function EventsPanel({ d }: { d: Analysis }) {
  const focus = useChartFocus();
  const activeId = useChartActive()?.id;
  const events = [...modelOf(d).events].reverse();
  if (!events.length) return <Empty>Chưa có sự kiện thuộc cấu trúc hiện tại.</Empty>;
  return (
    <Group title="Sự kiện gần nhất" aside={<a href={TIMELINE_HASH} className="-my-2 inline-flex min-h-10 items-center text-xs text-fg-2 hover:text-fg hover:underline">Event Explorer ({events.length})</a>}>
      <ol className="m-0 -mx-1.5 flex list-none flex-col p-0">
        {events.slice(0, RECENT_EVENTS).map((m) => {
          const e = m.e;
          const target = { id: e.id, kind: e.kind, date: e.date };
          const active = activeId === e.id;
          return (
            <li key={e.id}>
              <button
                type="button"
                aria-pressed={focus?.pinned?.id === e.id}
                onMouseEnter={() => focus?.hover(target)}
                onMouseLeave={() => focus?.hover(null)}
                onFocus={() => focus?.hover(target)}
                onBlur={() => focus?.hover(null)}
                onClick={() => focus?.openDetail(target)}
                className={cx(
                  "grid min-h-10 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors",
                  active ? "bg-raised" : "hover:bg-raised/60",
                  !m.valid && "opacity-70",
                )}
              >
                <KindBadge kind={e.kind} />
                <span className="flex min-w-0 flex-col">
                  <span className={cx("truncate text-[13px] text-fg-2", !m.valid && "line-through decoration-neg/60")} title={e.text}>{e.text}</span>
                  <span className="font-mono text-[11px] text-muted tabular-nums">{fmtPrice(e.close)}</span>
                </span>
                <span className="flex flex-col items-end gap-0.5">
                  <span className="font-mono text-[11px] text-fg-2 tabular-nums">{fmtDateShort(e.date, "full")}</span>
                  <StateMark state={m.state} short />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </Group>
  );
}

type PanelId = "tong-quan" | "muc-gia" | "cau-truc" | "su-kien";

/** `withDetail`: bấm sự kiện thì thẻ này thành Chi tiết sự kiện. Tắt khi thẻ nằm trong tab (cột Chẩn đoán đã mở chi tiết). */
export function SnapshotSidebar({ data, withDetail = true }: { data: Analysis; withDetail?: boolean }) {
  const [tab, setTab] = useState<PanelId>("tong-quan");
  const focus = useChartFocus();
  const detail = focus?.detail ? data.events.find((e) => e.id === focus.detail) : null;
  const tabs: { id: PanelId; label: string; count?: number }[] = [
    { id: "tong-quan", label: "Tổng quan" },
    { id: "muc-gia", label: "Mức giá" },
    { id: "cau-truc", label: "Cấu trúc", count: data.ranges.length },
    { id: "su-kien", label: "Sự kiện", count: data.events.length },
  ];
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const i = tabs.findIndex((t) => t.id === tab);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    setTab(t.id);
    e.currentTarget.querySelector<HTMLButtonElement>(`#snap-${t.id}`)?.focus();
  }
  if (detail && withDetail) return <EventDetail key={detail.id} d={data} e={detail} />;
  return (
    <aside aria-label="Tóm tắt Wyckoff" className="flex min-w-0 flex-col self-start rounded-xl border border-line bg-surface wide:max-h-[calc(100vh-2rem)]">
      <div role="tablist" aria-label="Tóm tắt Wyckoff" onKeyDown={onKey} className="grid flex-none grid-cols-4 border-b border-line px-1">
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              id={`snap-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`snap-panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={cx(
                "-mb-px inline-flex h-10 cursor-pointer items-center justify-center gap-1 border-b-2 px-1 text-[13px] font-medium whitespace-nowrap transition-colors",
                on ? "border-pos text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t.label}
              {t.count != null && t.count > 0 && <span className="font-mono text-[10px] text-muted tabular-nums">{t.count}</span>}
            </button>
          );
        })}
      </div>
      <div id={`snap-panel-${tab}`} role="tabpanel" aria-labelledby={`snap-${tab}`} className="flex min-h-0 flex-col overflow-y-auto">
        {tab === "tong-quan" && (
          <>
            <StatusGroup d={data} />
            <TrendGroup d={data} />
            <RangeGroup d={data} />
          </>
        )}
        {tab === "muc-gia" && <LevelsPanel d={data} />}
        {tab === "cau-truc" && <StructuresPanel d={data} />}
        {tab === "su-kien" && <EventsPanel d={data} />}
      </div>
    </aside>
  );
}
