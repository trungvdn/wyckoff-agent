"use client";

// Tab Tổng quan của trang Vĩ mô (#83): 4 thẻ tín hiệu của Tóm tắt kỳ này, lưới thẻ chỉ số có đường 12 kỳ, cột Sắp công bố.
// Bấm chip, thẻ chỉ số hay dòng sắp công bố thì sang tab Chỉ số với biểu đồ của chỉ số đó (`onPick`).
// Con số tiêu điểm của thẻ tín hiệu lấy từ ngoặc cuối tiêu đề do server viết và đã kiểm tra; không có thì là số mới nhất
// của chỉ số đầu tiên được nhắc. Trang chỉ mô tả diễn biến, sắc thái do server chọn.
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { macroImpact, macroNote, macroPeriodLong, macroValue } from "@/lib/macro";
import type { MacroCalendar, MacroCalendarEntry, MacroIndicator, MacroSummary, MacroSummaryPoint } from "@/lib/types";
import { ChangeBadge, DateTile, Highlight, ImpactMeter, NewBadge } from "./MacroBits";
import { MacroSpark } from "./MacroSpark";

// Sắc thái ở đầu mỗi thẻ: chữ luôn đi kèm màu để không chỉ dựa vào màu; "neutral" là bản theo mẫu, chỉ nêu số
export const TONE: Record<MacroSummaryPoint["tone"], { label: string; text: string; edge: string; dot: string }> = {
  positive: { label: "Tích cực", text: "text-pos", edge: "before:bg-pos", dot: "bg-pos" },
  cautious: { label: "Thận trọng", text: "text-ref", edge: "before:bg-ref", dot: "bg-ref" },
  stable: { label: "Ổn định", text: "text-macro", edge: "before:bg-macro", dot: "bg-macro" },
  event: { label: "Sự kiện", text: "text-fg-2", edge: "before:bg-line-strong", dot: "bg-fg-2" },
  neutral: { label: "Số liệu", text: "text-fg-2", edge: "before:bg-line-strong", dot: "bg-muted" },
};

/** Tách "Áp lực tỷ giá gia tăng (25.659 đồng, cao nhất 24 tháng)" thành tiêu đề, con số và phần phụ. */
function splitHeadline(h: string): { title: string; metric: string | null; sub: string | null } {
  const m = h.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (!m) return { title: h, metric: null, sub: null };
  const [metric, ...rest] = m[2].split(/,\s+/);
  return { title: m[1], metric, sub: rest.join(", ") || null };
}

function SignalCard({ p, cards, onPick }: { p: MacroSummaryPoint; cards: Map<string, MacroIndicator>; onPick: (k: string) => void }) {
  const tone = TONE[p.tone] ?? TONE.neutral;
  const picks = p.indicators.filter((k) => cards.get(k)?.latest);
  const head = p.headline ? splitHeadline(p.headline) : null;
  const lead = picks.map((k) => cards.get(k)!).find((c) => c.latest);
  const metric = head?.metric ?? (lead?.latest ? macroValue(lead.latest.value, lead.unit) : null);
  const sub = head?.metric ? head.sub : lead?.latest ? `${lead.name}, ${macroPeriodLong(lead.latest.period, lead.freq).toLowerCase()}` : null;
  return (
    <li className={cx(
      "relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-lg border border-line bg-surface p-4",
      "before:absolute before:inset-x-0 before:top-0 before:h-0.5", tone.edge,
    )}>
      <p className="m-0 flex min-w-0 items-center gap-1.5 text-xs">
        <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", tone.dot)} />
        <span className="truncate text-fg-2">{p.label}</span>
        <span aria-hidden="true" className="text-faint">•</span>
        <span className={cx("shrink-0 font-semibold", tone.text)}>{tone.label}</span>
      </p>
      {metric && (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-[26px] leading-8 font-semibold tracking-tight text-fg tabular-nums">{metric}</span>
          <span className="min-h-4 text-xs text-muted tabular-nums">{sub}</span>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h3 className="m-0 text-sm leading-snug font-semibold text-fg">{head ? head.title : p.label}</h3>
        {head ? (
          // Tiêu đề đã là ý chính; diễn giải đầy đủ mở khi cần để thẻ quét nhanh được
          <details className="group text-[13px] leading-relaxed text-fg-2">
            <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1 text-xs text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">Đọc diễn giải</span>
              <span className="hidden group-open:inline">Thu gọn</span>
              <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
            </summary>
            <p className="m-0 pt-1"><Highlight text={p.text} /></p>
          </details>
        ) : (
          <p className="m-0 text-[13px] leading-relaxed text-fg-2"><Highlight text={p.text} /></p>
        )}
      </div>
      {picks.length > 0 && (
        <div role="group" aria-label={`Xem biểu đồ: ${p.label}`} className="-mx-4 -mb-4 flex flex-wrap gap-1.5 border-t border-line bg-sunken/60 px-4 py-2.5">
          {picks.map((k) => (
            <button key={k} type="button" onClick={() => onPick(k)}
              className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md border border-line px-2.5 text-xs text-fg-2 transition-colors hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro sm:h-7">
              {cards.get(k)!.name}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Tóm tắt kỳ này: 4 thẻ tín hiệu; bản viết trước v3 (chỉ có câu) thì hiện danh sách câu. */
export function SummaryBlock({ s, cards, onPick, rid }: { s: MacroSummary; cards: Map<string, MacroIndicator>; onPick: (k: string) => void; rid: string }) {
  return (
    <section aria-labelledby={`${rid}-summary-h`} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${rid}-summary-h`} className="m-0 text-base font-semibold">Tóm tắt kỳ này</h2>
        <span className="text-xs text-muted tabular-nums">Viết theo số liệu tới {fmtDate(s.day)}</span>
      </div>
      {s.points?.length ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 xl:grid-cols-4">
          {s.points.map((p) => <SignalCard key={p.topic} p={p} cards={cards} onPick={onPick} />)}
        </ul>
      ) : (
        <Card>
          <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-3 p-0 wide:grid-cols-2">
            {s.sentences.map((t, i) => (
              <li key={i} className="border-l-2 border-macro/60 pl-3 text-sm leading-relaxed text-fg-2"><Highlight text={t} /></li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

/** Thẻ chỉ số: tên, kỳ, giá trị, badge so với kỳ trước, đường 12 kỳ gần nhất. Cả thẻ là nút mở biểu đồ ở tab Chỉ số. */
function MetricCard({ c, onPick }: { c: MacroIndicator; onPick: () => void }) {
  const word = c.freq === "Q" ? "quý" : "tháng";
  const spark = c.spark.slice(-12);
  const period = c.latest ? (c.step ? `Áp dụng từ ${fmtDate(c.latest.period)}` : macroPeriodLong(c.latest.period, c.freq)) : "Chưa có số liệu";
  const note = c.latest ? macroNote(c) : null;
  return (
    <button type="button" disabled={!c.latest} onClick={onPick}
      aria-label={c.latest ? `${c.name}: ${macroValue(c.latest.value, c.unit)}, ${period.toLowerCase()}. Xem biểu đồ` : `${c.name}: chưa có số liệu`}
      className={cx(
        "group flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface p-3.5 text-left transition-[border-color,box-shadow,background-color] duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-macro",
        c.latest
          ? "cursor-pointer hover:border-macro/50 hover:bg-raised/40 hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-macro)_22%,transparent),0_8px_24px_-12px_color-mix(in_srgb,var(--color-macro)_45%,transparent)]"
          : "cursor-not-allowed opacity-60",
      )}>
      <span className="flex min-w-0 items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold text-fg-2 group-hover:text-fg">{c.name}</span>
            {c.fresh && <NewBadge />}
          </span>
          <span className="text-[11px] text-muted tabular-nums">{period}</span>
        </span>
        {c.latest && <ChangeBadge c={c.change} kind={c.change_kind} unit={c.unit} />}
      </span>
      <span className="font-mono text-[22px] leading-7 font-semibold tracking-tight text-fg tabular-nums">
        {c.latest ? macroValue(c.latest.value, c.unit) : "—"}
      </span>
      <MacroSpark values={spark} label={`Diễn biến ${spark.length} ${word} gần nhất của ${c.name}`} className="h-10 w-full" />
      {/* Slot cố định một dòng: thẻ cùng hàng cao bằng nhau dù có ghi chú hay không */}
      <span className={cx("h-4 truncate text-[11px] text-faint", !note && "invisible")}>{note ?? "—"}</span>
    </button>
  );
}

export function MetricGrid({ cards, onPick, rid, onAll }: { cards: MacroIndicator[]; onPick: (k: string) => void; rid: string; onAll: () => void }) {
  return (
    <section aria-labelledby={`${rid}-snap-h`} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4">
        <h2 id={`${rid}-snap-h`} className="m-0 text-base font-semibold">Chỉ số chính</h2>
        <button type="button" onClick={onAll}
          className="inline-flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
          Mở trạm biểu đồ →
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 wide:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
        {cards.map((c) => <MetricCard key={c.key} c={c} onPick={() => onPick(c.key)} />)}
      </div>
    </section>
  );
}

/** Cột Sắp công bố: 5 kỳ gần nhất, ô ngày, mức chú ý (chấm), số ngày còn lại; dòng có biểu đồ thì bấm được. */
export function UpcomingWidget({ cal, charted, onPick, onAll, rid }: {
  cal: MacroCalendar; charted: Set<string>; onPick: (k: string) => void; onAll: () => void; rid: string;
}) {
  const items = cal.upcoming.slice(0, 5);
  const row = (e: MacroCalendarEntry) => {
    const level = macroImpact(e.item);
    const period = e.period && e.freq !== "E" ? macroPeriodLong(e.period, e.freq) : null;
    const body = (
      <>
        <DateTile date={e.date} today={e.days === 0} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[13px] font-medium text-fg">{e.name}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
            {period && <span className="tabular-nums">{period}</span>}
            <ImpactMeter level={level} variant="dots" />
          </span>
        </span>
        <span className={cx("shrink-0 text-right text-[11px] tabular-nums", e.days === 0 ? "font-semibold text-macro" : "text-muted")}>
          {e.days == null ? "" : e.days === 0 ? "Hôm nay" : `còn ${e.days} ngày`}
          {e.estimated && <span className="block text-faint">ước tính</span>}
        </span>
      </>
    );
    const cls = "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left";
    const pick = e.card && charted.has(e.card) ? () => onPick(e.card as string) : undefined;
    return (
      <li key={`${e.item}-${e.date}`} className="border-b border-line last:border-b-0">
        {pick ? (
          <button type="button" onClick={pick} aria-label={`${e.name}${period ? ` ${period.toLowerCase()}` : ""}, ngày ${fmtDate(e.date)}: xem biểu đồ`}
            className={cx(cls, "cursor-pointer transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro")}>{body}</button>
        ) : <div className={cls}>{body}</div>}
      </li>
    );
  };
  return (
    <Card labelledBy={`${rid}-next-h`} className="gap-2">
      <CardHeader className="items-baseline">
        <h2 id={`${rid}-next-h`} className="m-0 text-base font-semibold">Sắp công bố</h2>
        <span className="text-xs text-muted tabular-nums">{cal.ahead} ngày tới</span>
      </CardHeader>
      {items.length ? (
        <ul className="my-0 -mx-2 list-none p-0">{items.map(row)}</ul>
      ) : (
        <p className="m-0 py-2 text-sm text-muted">Không có kỳ nào sắp công bố trong {cal.ahead} ngày tới. Xem các kỳ vừa công bố ở lịch đầy đủ.</p>
      )}
      <button type="button" onClick={onAll}
        className="mt-1 inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-line-strong text-[13px] font-medium text-fg-2 transition-colors hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro sm:h-9">
        Xem lịch đầy đủ →
      </button>
    </Card>
  );
}
