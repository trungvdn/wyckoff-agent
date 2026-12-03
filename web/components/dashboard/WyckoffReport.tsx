"use client";

// Báo cáo Wyckoff: 8 mục (Cấu trúc thị trường, Pha hiện tại, Giá và khối lượng, Sự kiện, Trading range, Hỗ trợ / kháng cự,
// Thiên hướng, Rủi ro), mỗi mục theo cùng khung Kết luận / Bằng chứng ủng hộ / Phản biện / Bằng chứng lịch sử / Cần xác
// nhận / Mất hiệu lực khi. Bằng chứng, phản biện, trạng thái sự kiện và mức vô hiệu đọc từ mô hình thống nhất
// (`modelOf`, insight.ts) để báo cáo khớp với Wyckoff Intelligence và Event Explorer. Tên sự kiện bấm được, mở Chi tiết
// sự kiện trên biểu đồ. Phần do Agent (LLM) diễn giải tách riêng, ghi rõ nguồn. Không khuyến nghị mua bán, không xác suất.
import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDec1, fmtInt, fmtPct, fmtPrice, fmtRatio } from "@/lib/format";
import type { Analysis, Explanation, Level } from "@/lib/types";
import { useChartFocus } from "./ChartFocus";
import { useExplanation } from "./ExplanationContext";
import { StagePhaseCard } from "./StagePhaseCard";
import { isMetric, modelOf, STATE_LABEL, STATE_TEXT, TONE_TEXT, type EventState, type EvidenceItem, type Invalidation, type InsightTone, type Metric, type ModelEvent, type Unavailable } from "./insight";
import { currentRange, distancePct, rangeStructure, stageTone, STATUS_LABEL, STATUS_TEXT, type EventStatus, type Tone } from "./wyckoffUi";

type Item = ReactNode;
interface Section {
  id: string;
  title: string;
  conclusion: ReactNode | null;
  tone?: Tone["text"];
  /** Nhãn đánh giá của mục (trạng thái engine trả), không có thì ẩn */
  badge?: { text: string; cls: string } | null;
  lead?: ReactNode;
  evidence?: Item[];
  counter?: Item[];
  historical?: Item[];
  /** Lý do chung của mọi bằng chứng lịch sử, ghi một lần */
  historicalNote?: string | null;
  confirm?: Item[];
  invalid?: Item[];
  extra?: ReactNode;
}

const clean = (xs: (Item | null | undefined | false | "")[]) => xs.filter((x): x is Item => x != null && x !== false && x !== "");
const levelText = (lv: Level) => (
  <>
    {lv.label} <span className="font-mono font-semibold text-fg tabular-nums">{fmtPrice(lv.price)}</span>
    <span className="text-muted"> · {lv.condition}</span>
  </>
);
const invText = (x: Invalidation) => (
  <>
    {x.triggered && <span className="font-semibold text-neg">Đã xảy ra · </span>}
    {levelText(x.level)}
  </>
);

/** Tên sự kiện bấm được: mở Chi tiết sự kiện và tô sáng nến trên biểu đồ. */
function EvLink({ m }: { m: ModelEvent }) {
  const focus = useChartFocus();
  return (
    <button
      type="button"
      disabled={!focus}
      onClick={() => focus?.openDetail({ id: m.e.id, kind: m.e.kind, date: m.e.date })}
      title="Xem trên biểu đồ"
      className={cx("relative cursor-pointer rounded font-mono font-semibold underline before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] decoration-dotted underline-offset-2 hover:text-fg disabled:cursor-default", !m.valid && "line-through decoration-neg/60")}
    >
      {m.e.kind} {fmtDate(m.e.date)}
    </button>
  );
}

const evItem = (x: EvidenceItem) => (
  <>
    {x.event ? <><EvLink m={x.event} /> · </> : null}
    {x.text}
    {x.detail ? <span className="text-muted"> · {x.detail}</span> : null}
    {x.why ? <span className="text-event"> ({x.why})</span> : null}
  </>
);

/** Lý do chung của các bằng chứng lịch sử (vd. giả thuyết bị bác bỏ): ghi một lần dưới tiêu đề thay vì lặp từng dòng. */
const sharedWhy = (xs: EvidenceItem[]) => (xs.length > 1 && xs[0].why && xs.every((x) => x.why === xs[0].why) ? xs[0].why : null);
const historicalItems = (xs: EvidenceItem[]): Item[] => (sharedWhy(xs) ? xs.map((x) => evItem({ ...x, why: null })) : xs.map(evItem));

const unit = (d: Analysis) => (d.timeframe === "1W" ? "tuần" : "phiên");
const statusBadge = (st: EventStatus | null | undefined) => (st ? { text: STATUS_LABEL[st], cls: STATUS_TEXT[st] } : null);
const STATE_ORDER: EventState[] = ["confirmed", "developing", "detected", "invalidated", "rejected"];
const toneBadge = (text: string, tone: InsightTone) => ({ text, cls: TONE_TEXT[tone] });

function buildSections(d: Analysis): Section[] {
  const s = d.stage;
  const last = d.bars[d.bars.length - 1];
  const inRange = s.view === "range";
  const verdict = s.primary === "distribution" ? s.distribution : s.accumulation;
  const model = modelOf(d);
  const confirmLv = d.levels.filter((l) => l.type === "confirm" && l.price != null);
  const invalidLv = model.invalidations;
  const phaseTitle = inRange ? (s.primary === "distribution" && s.distribution_phase ? s.distribution_phase.title : d.phase.title) : s.trend_state;
  const events = model.events;
  const count = (st: EventState) => events.filter((m) => m.state === st).length;
  const cr = currentRange(d);
  const st = cr ? rangeStructure(cr.range, d.stage_segments) : null;
  const current = d.scenarios.items.find((x) => x.current);
  const supporting = inRange ? verdict?.supporting ?? [] : s.trend_supporting;

  // Mức gần nhất phía dưới và phía trên giá: biên range hiện tại và các mức xác nhận, vô hiệu
  const marks = [
    ...(cr?.current ? [{ name: `Hỗ trợ TR#${cr.range.id}`, p: cr.range.support }, { name: `Kháng cự TR#${cr.range.id}`, p: cr.range.resistance }] : []),
    ...d.levels.filter((l) => l.price != null).map((l) => ({ name: l.label, p: l.price as number })),
  ];
  const below = last ? marks.filter((m) => m.p <= last.c).sort((a, b) => b.p - a.p)[0] : undefined;
  const above = last ? marks.filter((m) => m.p > last.c).sort((a, b) => a.p - b.p)[0] : undefined;
  const near = (m: { name: string; p: number } | undefined, side: string) =>
    m && last ? <span>{side} gần nhất: {m.name} <span className="font-mono tabular-nums">{fmtPrice(m.p)}</span> <span className="font-mono text-[13px] font-normal text-muted tabular-nums">({fmtPct(distancePct(m.p, last.c))})</span></span> : null;

  return [
    {
      id: "cau-truc",
      title: "Cấu trúc thị trường",
      conclusion: s.market.structure ?? s.structure_type,
      badge: st ? statusBadge(st.lifecycle) : null,
      evidence: clean([
        s.market.state && <>Market State: {s.market.state}</>,
        s.prior_stage && <>Giai đoạn trước: {s.prior_stage}</>,
        s.last_resolved && !/bác bỏ/i.test(s.last_resolved.label) && <>Range gần nhất TR#{s.last_resolved.range_id} kết thúc là {s.last_resolved.label} ({fmtDate(s.last_resolved.date)})</>,
      ]),
      historical: clean([
        s.last_resolved && /bác bỏ/i.test(s.last_resolved.label) && <>Range gần nhất TR#{s.last_resolved.range_id} kết thúc là {s.last_resolved.label} ({fmtDate(s.last_resolved.date)})</>,
      ]),
      lead: d.ranges.length > 0 ? <>{fmtInt(d.ranges.length)} trading range trong dữ liệu đã phân tích.</> : null,
      confirm: clean([s.market.leaning && <>Range đang nghiêng về {s.market.leaning}</>, verdict?.leaning && verdict.leaning !== s.market.leaning && <>Nghiêng về {verdict.leaning}</>]),
    },
    {
      id: "pha",
      title: "Pha hiện tại",
      tone: stageTone(s).text,
      conclusion: <>{s.title}{phaseTitle ? ` · ${phaseTitle}` : ""}</>,
      badge: model.hypothesis && !model.hypothesis.active ? toneBadge(`${model.hypothesis.name} bị bác bỏ`, "neg") : s.evidence ? toneBadge(`Bằng chứng ${s.evidence.level}`, s.evidence.level === "cao" ? "pos" : s.evidence.level === "thấp" ? "neg" : "event") : statusBadge(inRange ? verdict?.level : s.revision_status),
      lead: model.state,
      evidence: model.support.filter((x) => x.source !== "strength").map(evItem),
      counter: model.counter.map(evItem),
      historical: historicalItems(model.historical),
      historicalNote: sharedWhy(model.historical),
      confirm: clean([...model.watch.filter((x) => x.source === "condition").map(evItem), ...confirmLv.map(levelText)]),
      invalid: invalidLv.map(invText),
      extra: (
        <details className="group rounded-lg border border-line">
          <summary className="flex min-h-10 cursor-pointer items-center px-3 text-[13px] text-fg-2 hover:text-fg">Chi tiết giai đoạn, tiến trình pha và giả thuyết khác</summary>
          <div className="border-t border-line p-3 sm:p-4">
            <StagePhaseCard stage={d.stage} phase={d.phase} confidence={d.confidence} bare />
          </div>
        </details>
      ),
    },
    {
      id: "gia-khoi-luong",
      title: "Giá và khối lượng",
      conclusion: s.strength?.headline ?? (last?.vr != null ? <>Phiên cuối khối lượng {fmtRatio(last.vr)}× TB20</> : null),
      badge: s.strength ? toneBadge(`${s.strength.side === "demand" ? "Cầu" : "Cung"} ${s.strength.level}`, s.strength.side === "demand" ? "pos" : "neg") : null,
      counter: (s.strength?.signals ?? []).filter((g) => g.points < 0).map((g) => <>▼ {g.title}<span className="text-muted"> · {g.text}</span></>),
      evidence: clean([
        ...(s.strength?.signals ?? []).filter((g) => g.points >= 0).map((g) => <>{g.points > 0 ? "▲" : "•"} {g.title}<span className="text-muted"> · {g.text}</span></>),
        s.strength?.up_volume_pct != null && <>Tỷ trọng khối lượng phiên tăng {fmtDec1(s.strength.up_volume_pct)}% trong {fmtInt(s.strength.window)} {unit(d)}</>,
        s.strength && last?.vr != null && <>Phiên cuối ({fmtDate(last.t)}) khối lượng {fmtRatio(last.vr)}× TB20</>,
      ]),
      confirm: clean([s.strength?.correction.active && s.strength.correction.verdict]),
    },
    {
      id: "su-kien",
      title: "Sự kiện Wyckoff",
      conclusion: events.length
        ? <>{fmtInt(events.length)} sự kiện: {STATE_ORDER.filter((x) => count(x) > 0).map((x) => `${fmtInt(count(x))} ${STATE_LABEL[x].toLowerCase()}`).join(", ")}</>
        : "Chưa có sự kiện thuộc cấu trúc hiện tại",
      badge: events.length ? toneBadge(`${fmtInt(count("confirmed"))}/${fmtInt(events.length)} xác nhận`, count("confirmed") ? "pos" : "event") : null,
      lead: model.latest ? <>Sự kiện còn hiệu lực mới nhất: <EvLink m={model.latest} /> ({STATE_LABEL[model.latest.state].toLowerCase()}).{model.invalidAfterLatest.length ? ` Sau đó ${model.invalidAfterLatest.map((m) => m.kind).join(", ")} bị bác bỏ.` : ""}</> : null,
      counter: events.filter((m) => !m.valid).slice(-4).reverse().map((m) => <><EvLink m={m} /> <span className={STATE_TEXT[m.state]}>{STATE_LABEL[m.state].toLowerCase()}</span>{m.stateDate ? ` ngày ${fmtDate(m.stateDate)}` : ""}{m.stateReason ? <span className="text-muted"> · {m.stateReason}</span> : null}</>),
      evidence: events.filter((m) => m.valid).reverse().map((m) => (
        <><EvLink m={m} />: {m.e.text}<span className="text-muted"> · KL {fmtRatio(m.e.vol_ratio)}× TB20 · {STATE_LABEL[m.state]}</span></>
      )),
      confirm: supporting.length && !(model.hypothesis && !model.hypothesis.active) ? [<>Sự kiện làm bằng chứng: {supporting.join(", ")}</>] : [],
    },
    {
      id: "trading-range",
      title: "Trading range",
      conclusion: cr ? (
        <>TR#{cr.range.id}{st ? ` · ${st.label}` : ""}: <span className="font-mono tabular-nums">{fmtPrice(cr.range.support)} – {fmtPrice(cr.range.resistance)}</span>{cr.current ? "" : " (đã rời range)"}</>
      ) : null,
      badge: cr && last ? (last.c > cr.range.resistance ? toneBadge("Trên kháng cự", "pos") : last.c < cr.range.support ? toneBadge("Dưới hỗ trợ", "neg") : toneBadge("Trong range", "event")) : null,
      evidence: cr ? clean([
        <>Độ rộng {fmtDec1(distancePct(cr.range.resistance, cr.range.support))}%, kéo dài {fmtInt(cr.range.i1 - cr.range.i0 + 1)} {unit(d)}</>,
        d.bars[cr.range.i0] && <>Bắt đầu {fmtDate(d.bars[cr.range.i0].t)}</>,
        cr.range.context && <>Bối cảnh: {cr.range.context}</>,
        d.phase.range_context && d.phase.range_context !== cr.range.context && <>{d.phase.range_context}</>,
        last && <>Giá đóng cửa {fmtPrice(last.c)}, {last.c > cr.range.resistance ? "trên kháng cự" : last.c < cr.range.support ? "dưới hỗ trợ" : "trong range"}</>,
      ]) : [],
    },
    {
      id: "ho-tro-khang-cu",
      title: "Hỗ trợ và kháng cự",
      conclusion: below || above ? <span className="flex flex-col gap-0.5">{near(above, "Phía trên")}{near(below, "Phía dưới")}</span> : null,
      confirm: confirmLv.map(levelText),
      invalid: invalidLv.map(invText),
      historical: clean([model.targetNote && d.target && <>Mục tiêu P&amp;F lên {fmtPrice(d.target.conservative)}{d.target.aggressive !== d.target.conservative ? ` – ${fmtPrice(d.target.aggressive)}` : ""}: <span className="text-event">{model.targetNote}</span></>]),
      evidence: clean([
        !model.targetNote && d.target && <>Mục tiêu P&amp;F lên {fmtPrice(d.target.conservative)}{d.target.aggressive !== d.target.conservative ? ` – ${fmtPrice(d.target.aggressive)}` : ""}{d.target.provisional ? " (tạm tính)" : ""}</>,
        d.target_down && <>Mục tiêu P&amp;F xuống {fmtPrice(d.target_down.conservative)}{d.target_down.aggressive !== d.target_down.conservative ? ` – ${fmtPrice(d.target_down.aggressive)}` : ""}{d.target_down.provisional ? " (tạm tính)" : ""}</>,
      ]),
    },
    {
      id: "thien-huong",
      title: "Thiên hướng cấu trúc",
      conclusion: current ? <>Engine đang theo dõi: {current.title}</> : "Chưa xác nhận: engine chưa chọn kịch bản nào",
      badge: current?.badge ? toneBadge(current.badge, "event") : null,
      lead: current?.narrative,
      evidence: clean([
        ...(current?.evidence.filter((e) => e.seen) ?? []).map((e) => <>✓ {e.text}</>),
        s.candidates.length > 1 && <>Giả thuyết còn mở: {s.candidates.join(", ")}</>,
        d.market && <>Chỉ số {d.market.benchmark}: {d.market.trend === "uptrend" ? "xu hướng tăng" : d.market.trend === "downtrend" ? "xu hướng giảm" : "đi ngang"}{d.market.rs_change_60d_pct != null ? `, RS 60 phiên ${fmtPct(d.market.rs_change_60d_pct)}` : ""}</>,
      ]),
      confirm: current
        ? current.evidence.filter((e) => !e.seen).map((e) => <>{e.seen === false ? "○" : "–"} {e.text}</>)
        : d.scenarios.items.map((x) => <>{x.title}: {x.evidence.map((e) => e.text.toLowerCase()).join("; ")}</>),
      invalid: current ? d.scenarios.items.filter((x) => !x.current).map((x) => <>Chuyển sang kịch bản {x.title}</>) : [],
    },
    {
      id: "rui-ro",
      title: "Rủi ro",
      conclusion: model.invalidation?.triggered
        ? <>Điều kiện vô hiệu đã xảy ra: {model.invalidation.level.label}</>
        : model.invalidation?.dist != null
          ? <>Cách mức vô hiệu {fmtPct(model.invalidation.dist)} ({fmtPrice(model.invalidation.level.price)})</>
          : d.confidence.score != null ? <>Độ tin cậy {d.confidence.level} · điểm {d.confidence.score > 0 ? "+" : ""}{d.confidence.score}</> : "Engine chưa đặt mức vô hiệu cho trạng thái này",
      tone: model.invalidation?.triggered ? "text-neg" : undefined,
      badge: d.confidence.score != null ? toneBadge(`Tin cậy ${d.confidence.level}`, d.confidence.level === "cao" ? "pos" : d.confidence.level === "thấp" ? "neg" : "event") : null,
      lead: model.staleFactors.length ? <>Điểm tin cậy {d.confidence.score} của engine có {fmtInt(model.staleFactors.length)} yếu tố cộng điểm dựa trên sự kiện đã bị bác bỏ ({model.staleFactors.map((f) => f.factor).join("; ")}); điểm giữ nguyên theo engine.</> : null,
      counter: model.counter.map(evItem),
      evidence: clean([
        s.note,
        s.view === "trend" && "Mô tả hiện trạng theo quy tắc, chưa kiểm định bằng backtest.",
      ]),
      invalid: invalidLv.map(invText),
    },
  ];
}

const ROWS: { key: "evidence" | "counter" | "historical" | "confirm" | "invalid"; label: string; mark: string }[] = [
  { key: "evidence", label: "Bằng chứng ủng hộ", mark: "bg-pos" },
  { key: "counter", label: "Bằng chứng phản biện", mark: "bg-neg" },
  { key: "historical", label: "Bằng chứng lịch sử (không còn hiệu lực)", mark: "border border-dashed border-muted bg-transparent" },
  { key: "confirm", label: "Cần xác nhận", mark: "bg-event" },
  { key: "invalid", label: "Mất hiệu lực khi", mark: "border border-neg bg-transparent" },
];
const SHOW = 4; // số dòng hiện trước mỗi nhóm, còn lại bấm "Xem thêm"

function RowItems({ items }: { items: Item[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOW);
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm leading-relaxed text-fg-2">
        {shown.map((it, i) => <li key={i} className="wrap-break-word">{it}</li>)}
      </ul>
      {items.length > SHOW && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-0.5 inline-flex min-h-10 cursor-pointer items-center text-xs font-medium text-fg-2 underline decoration-dotted underline-offset-2 hover:text-fg sm:min-h-6">
          {all ? "Thu gọn" : `Xem thêm ${items.length - SHOW}`}
        </button>
      )}
    </>
  );
}

function SectionView({ sec, n }: { sec: Section; n: number }) {
  return (
    <section id={`bc-${sec.id}`} aria-labelledby={`bc-${sec.id}-h`} className="scroll-mt-24 border-t border-line py-5 first:border-t-0 first:pt-0">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 id={`bc-${sec.id}-h`} className="m-0 flex items-baseline gap-2.5 text-base font-semibold">
            <span className="font-mono text-xs text-faint tabular-nums">{String(n).padStart(2, "0")}</span>
            {sec.title}
          </h3>
          {sec.badge && (
            <span className={cx("inline-flex h-6 items-center rounded-full border border-current/30 px-2.5 text-xs font-medium", sec.badge.cls)}>
              <span className="sr-only">Đánh giá: </span>{sec.badge.text}
            </span>
          )}
        </div>
        <p className={cx("m-0 text-[17px] leading-snug font-semibold", sec.tone ?? "text-fg")}>
          <span className="sr-only">Kết luận: </span>
          {sec.conclusion}
        </p>
        {sec.lead && <p className="m-0 max-w-[75ch] text-[15px] leading-relaxed text-fg-2">{sec.lead}</p>}
        <dl className="m-0 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {ROWS.map((r) => {
            const items = sec[r.key] ?? [];
            if (!items.length) return null;
            return (
              <div key={r.key} className="flex min-w-0 flex-col gap-2 rounded-lg bg-sunken p-3">
                <dt className="flex items-center gap-2 text-xs font-semibold text-fg">
                  <span aria-hidden="true" className={cx("size-2 rounded-full", r.mark)} />
                  {r.label}
                  <span className="font-mono font-normal text-muted">{items.length}</span>
                </dt>
                <dd className="m-0 flex flex-col gap-1.5">
                  {r.key === "historical" && sec.historicalNote && <span className="text-[13px] text-event">{sec.historicalNote}</span>}
                  <RowItems items={items} />
                </dd>
              </div>
            );
          })}
        </dl>
        {sec.extra}
      </div>
    </section>
  );
}

function SummaryRow({ label, m }: { label: string; m: Metric | Unavailable }) {
  const ok = isMetric(m);
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <dt className="flex-none text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 min-w-0 text-right text-[13px] font-semibold", ok ? TONE_TEXT[m.tone] : "font-normal text-faint")} title={ok ? m.hint : m.na}>
        {ok ? m.value : "Không chấm"}
        {ok ? m.sub && <span className="block text-xs font-normal text-muted">{m.sub}</span> : <span className="block text-xs font-normal text-muted">{m.na}</span>}
        {ok && m.note && <span className="block text-[11px] font-normal text-event">{m.note}</span>}
      </dd>
    </div>
  );
}

/** Investment Summary: tóm tắt trạng thái cạnh báo cáo, cùng mô hình với khối Wyckoff Intelligence ở đầu trang. */
function InvestmentSummary({ d }: { d: Analysis }) {
  const model = modelOf(d);
  const confirm = model.confirm;
  const inv = model.invalidation;
  return (
    <aside aria-labelledby="bc-sum-h" className="flex min-w-0 flex-col gap-3 self-start rounded-xl border border-line bg-surface p-4 xl:sticky xl:top-20">
      <div className="flex items-center justify-between gap-2">
        <h3 id="bc-sum-h" className="m-0 text-sm font-semibold">Investment Summary</h3>
        <span className="rounded-full border border-event/40 bg-event-soft px-2 py-px text-[10px] font-semibold tracking-wider text-event uppercase">Premium</span>
      </div>
      <dl className="m-0 flex flex-col">
        <SummaryRow label="Trạng thái Wyckoff" m={model.metrics.phase} />
        <SummaryRow label="Xu hướng chính" m={model.metrics.trend} />
        <SummaryRow label="Chất lượng cấu trúc" m={model.metrics.quality} />
        <SummaryRow label="Sự kiện mới nhất" m={model.metrics.event} />
        <SummaryRow label="Độ tin cậy phân tích" m={model.metrics.confidence} />
        <SummaryRow label="Rủi ro cấu trúc" m={model.metrics.risk} />
      </dl>
      {(confirm || inv) && (
        <div className="flex flex-col gap-2.5 border-t border-line pt-3 text-[13px]">
          {confirm && (
            <div className="flex flex-col gap-0.5">
              <span className="flex items-center gap-2 text-xs font-semibold text-pos"><span aria-hidden="true" className="size-1.5 rounded-full bg-pos" />Điều kiện kích hoạt</span>
              <span className="text-fg-2">{levelText(confirm)}</span>
            </div>
          )}
          {inv && (
            <div className="flex flex-col gap-0.5">
              <span className="flex items-center gap-2 text-xs font-semibold text-neg"><span aria-hidden="true" className="size-1.5 rounded-full bg-neg" />{inv.triggered ? "Điều kiện vô hiệu (đã xảy ra)" : "Điều kiện vô hiệu"}</span>
              <span className="text-fg-2">{levelText(inv.level)}</span>
            </div>
          )}
        </div>
      )}
      <p className="m-0 text-[11px] leading-relaxed text-faint">Độ tin cậy và chất lượng cấu trúc là chấm điểm theo quy tắc, không phải xác suất giá tăng.</p>
    </aside>
  );
}

/** Nhận định của Agent (LLM hoặc theo mẫu), tách khỏi số liệu engine, ghi nguồn. */
function AgentNotes({ ex, stale }: { ex: Explanation; stale: boolean }) {
  const ai = ex.source === "llm" || ex.source === "cache";
  const rows = clean([
    ex.phase_assessment && <><span className="text-muted">Pha: </span>{ex.phase_assessment}</>,
    ex.context_assessment && <><span className="text-muted">Bối cảnh: </span>{ex.context_assessment}</>,
    ex.market_assessment && <><span className="text-muted">Thị trường chung: </span>{ex.market_assessment}</>,
    ...ex.risks.map((r) => <><span className="text-muted">Rủi ro: </span>{r}</>),
    ex.confidence_explanation && <><span className="text-muted">Độ tin cậy: </span>{ex.confidence_explanation}</>,
  ]);
  if (!rows.length && !ex.summary) return null;
  return (
    <section aria-labelledby="bc-agent-h" className="flex flex-col gap-2.5 rounded-lg border border-dashed border-line-strong bg-sunken p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="bc-agent-h" className="m-0 flex items-center gap-2 text-[13px] font-semibold">
          <span className={cx("rounded border px-1.5 py-px font-mono text-[11px]", ai ? "border-ema-slow/50 text-ema-slow" : "border-line-strong text-muted")}>{ai ? "AI" : "MẪU"}</span>
          Diễn giải của Agent
        </h3>
        <span className="text-xs text-muted">{ai ? `Diễn giải bởi ${ex.model}, đã kiểm tra số liệu với engine` : "Diễn giải theo mẫu, không dùng LLM"}</span>
      </div>
      {stale && (
        <p className="m-0 rounded-md border border-event/40 bg-event-soft px-2.5 py-1.5 text-xs leading-snug text-fg-2">
          Diễn giải dựng từ nhật ký causal của engine, chưa áp lớp đánh giá lại: có thể còn nhắc sự kiện hoặc giả thuyết đã bị bác bỏ. Khi khác nhau, đọc theo Wyckoff Intelligence và các mục báo cáo ở trên.
        </p>
      )}
      {ex.summary && <p className="m-0 text-[13px] leading-relaxed text-fg">{ex.summary}</p>}
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] leading-relaxed text-fg-2">
        {rows.map((r, i) => <li key={i}>{r}</li>)}
      </ul>
    </section>
  );
}

export function WyckoffReport({ data }: { data: Analysis }) {
  const { state: ex } = useExplanation();
  const sections = buildSections(data).filter((s) => s.conclusion != null);
  return (
    <div className="grid grid-cols-1 gap-5 wide:grid-cols-[170px_minmax(0,1fr)] xl:grid-cols-[170px_minmax(0,1fr)_300px]">
      <nav aria-label="Mục của báo cáo" className="hidden wide:row-span-2 wide:block xl:row-span-1">
        <ol className="sticky top-20 m-0 flex list-none flex-col gap-0.5 p-0">
          {sections.map((s, i) => (
            <li key={s.id}>
              <a href={`#bc-${s.id}`} className="flex min-h-9 items-center gap-2 rounded-md px-2 text-[13px] text-fg-2 hover:bg-raised hover:text-fg">
                <span className="font-mono text-[11px] text-faint">{String(i + 1).padStart(2, "0")}</span>
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="wide:col-start-2 wide:row-start-1 xl:col-start-3">
        <InvestmentSummary d={data} />
      </div>
      <div className="flex min-w-0 flex-col gap-5 rounded-xl border border-line bg-surface p-4 sm:p-6 wide:col-start-2 wide:row-start-2 xl:row-start-1">
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 border-b border-line pb-3 text-xs text-muted">
          <span>Dữ liệu đến <span className="font-mono text-fg-2 tabular-nums">{fmtDate(data.as_of)}</span></span>
          <span>Khung {data.timeframe === "1W" ? "tuần" : "ngày"} · {fmtInt(data.bars.length)} nến</span>
          <span>{data.symbol === "DEMO" ? "Dữ liệu tổng hợp" : "Engine tính trên nến đã đóng"}</span>
        </p>
        <div className="flex min-w-0 flex-col">
          {sections.map((s, i) => <SectionView key={s.id} sec={s} n={i + 1} />)}
        </div>
        {ex.status === "ok" && <AgentNotes ex={ex.data} stale={modelOf(data).events.some((m) => !m.valid) || !!(modelOf(data).hypothesis && !modelOf(data).hypothesis?.active)} />}
        {ex.status === "loading" && <p className="m-0 text-xs text-muted">Agent đang diễn giải…</p>}
        <p className="m-0 text-xs text-faint">Số liệu, sự kiện, pha và độ tin cậy do engine tính theo quy tắc; không phải dự báo hay khuyến nghị mua bán.</p>
      </div>
    </div>
  );
}
