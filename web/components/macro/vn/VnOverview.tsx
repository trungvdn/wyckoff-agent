"use client";

// Tab Tổng quan của Vĩ mô Việt Nam (#83, bản V3 18/12/2026). Thứ tự đọc từ trên xuống, nắm tình hình trong màn đầu:
// 1. Bức tranh vĩ mô: 4 trụ cột (tăng trưởng, lạm phát, tiền tệ, tỷ giá và thương mại), mỗi trụ một icon, số đại diện,
//    trạng thái kèm cách tính (rê chuột), đường diễn biến và một câu từ số liệu (wyckoff/macro_insights.py `pillars`).
//    Trụ cột thiếu số thì ghi "Chưa có số liệu", không tự suy diễn.
// 2. Điểm nhấn (3–5 dòng, `highlights`: tín hiệu đặc biệt trước, không có thì thay đổi gần nhất) kèm chỉ số đang chờ số
//    mới (`waiting`), cạnh Sắp công bố.
// 3. Chỉ số chính: lưới thẻ các chỉ số đã ghim có số; ô cuối "Thêm chỉ số" khi hàng còn trống.
// 4. Vĩ mô ảnh hưởng gì tới chứng khoán: điều vừa thay đổi, vì sao đáng chú ý, nhóm ngành liên quan, theo dõi tiếp (kỳ
//    công bố sắp tới của trụ cột). Chỉ mô tả cơ chế thường gặp, không khuyến nghị.
// Bấm trụ cột, điểm nhấn, thẻ hay dòng lịch thì sang tab Chỉ số với biểu đồ của chỉ số đó (`onPick`).
import {
  ArrowLeftRight, CalendarClock, ChevronDown, CircleCheck, Database, Landmark, Plus, ShieldAlert, ShoppingBasket, Star, TrendingUp, Workflow,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import {
  IMPACT_LABEL, PILLAR_TONE, macroBps, macroImpact, macroIsRate, macroPeriodLong, macroPeriodShort, macroPillarOf, macroThreshold,
  macroValue, type MacroPillarKey,
} from "@/lib/macro";
import type { MacroCalendar, MacroHighlight, MacroImpact, MacroIndicator, MacroInsights, MacroPillar } from "@/lib/types";
import { cardPeriod, dataStatus, Delta, InfoTip, RangeBar, Spark, StatusBadge, ValueText } from "./parts";

const DIR_ARROW = { up: "▲", down: "▼", flat: "■" } as const;
const PILLAR_ICON: Record<MacroPillarKey, LucideIcon> = { growth: TrendingUp, inflation: ShoppingBasket, monetary: Landmark, fx: ArrowLeftRight };
const PILLAR_COLOR: Record<MacroPillarKey, string> = {
  growth: "var(--color-macro-grp-growth)", inflation: "var(--color-macro-grp-price)", monetary: "var(--color-macro-grp-money)", fx: "var(--color-macro-grp-trade)",
};

function SectionHead({ id, title, aside }: { id: string; title: string; aside?: ReactNode }) {
  return (
    <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="m-0 text-[15px] font-semibold text-fg">{title}</h2>
      {aside}
    </div>
  );
}

/** Tiêu đề một mục khi mở rộng dòng tác động: icon cùng bộ lucide, chữ đậm, ghi chú phụ nhạt. */
function Sec({ icon: Icon, note, children }: { icon: LucideIcon; note?: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
      <Icon aria-hidden="true" className="size-3.5 shrink-0 text-muted" strokeWidth={2} />
      {children}
      {note && <span className="font-normal text-muted">· {note}</span>}
    </span>
  );
}

function PillarIcon({ k, className }: { k: MacroPillarKey; className?: string }) {
  const Icon = PILLAR_ICON[k];
  return (
    <span aria-hidden="true" className={cx("grid size-7 shrink-0 place-items-center rounded-md bg-sunken", PILLAR_TONE[k].text, className)}>
      <Icon className="size-4" strokeWidth={2} />
    </span>
  );
}

/** Một trụ cột. Cả thẻ là nút mở biểu đồ chỉ số đại diện; thiếu số thì ghi rõ. */
function PillarCard({ p, cards, onPick }: { p: MacroPillar; cards: Map<string, MacroIndicator>; onPick: (k: string) => void }) {
  const lead = cards.get(p.lead);
  const status = lead ? dataStatus(lead) : null;
  return (
    <li className="group relative flex min-w-0 flex-col gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-3 transition-colors duration-150 hover:border-line-strong hover:bg-raised/40">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <PillarIcon k={p.key} />
        <h3 className="m-0 min-w-[7.5rem] flex-1 text-[13px] leading-snug font-semibold text-fg-2">{p.label}</h3>
        {p.detail && <InfoTip text={p.detail} label={`Chi tiết ${p.label}`} align="right" />}
        {p.state && (
          <span title={`Cách tính: ${p.state.basis}`} className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-xs font-medium text-fg-2">
            <span aria-hidden="true" className="text-[9px] text-muted">{DIR_ARROW[p.state.dir]}</span>
            {p.state.label}
            <span className="sr-only">. Cách tính: {p.state.basis}</span>
          </span>
        )}
      </div>
      {lead?.latest ? (
        <>
          <div className="flex min-w-0 items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <button type="button" onClick={() => onPick(lead.key)}
                className="w-fit cursor-pointer text-left text-[11px] text-faint after:absolute after:inset-0 after:rounded-lg hover:text-fg-2 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-macro">
                {lead.name} · {cardPeriod(lead)}
              </button>
              <ValueText v={lead.latest.value} unit={lead.unit} className="text-[27px] leading-8" />
            </div>
            {lead.step ? (
              // lãi suất giữ nguyên: đường phẳng không nói gì, ghi lần điều chỉnh gần nhất thay cho sparkline
              <span className="flex shrink-0 flex-col items-end gap-0.5 text-right text-[11px] text-muted tabular-nums">
                <span>Lần đổi gần nhất</span>
                <span className="text-fg-2">{fmtDate(lead.latest.period)}</span>
                {lead.prev && <span>{macroValue(lead.prev.value, lead.unit)} → {macroValue(lead.latest.value, lead.unit)}</span>}
              </span>
            ) : (
              <Spark values={lead.spark} periods={lead.spark_periods} freq={lead.freq} unit={lead.unit} line={macroThreshold(lead.key)}
                interactive={false} color={PILLAR_COLOR[p.key]} label={`Diễn biến ${lead.name}`} className="h-10 w-24 shrink-0 sm:w-28" />
            )}
          </div>
          <p className="m-0 line-clamp-2 text-[13px] leading-snug text-fg" title={p.sentence}>{p.sentence}</p>
          {/* chỗ cố định cho nhãn chậm cập nhật: có hay không thì chiều cao thẻ như nhau */}
          <div className="mt-auto flex min-h-5 items-center">{status?.tone === "warn" && <StatusBadge s={status} className="w-fit" />}</div>
        </>
      ) : (
        <p className="m-0 text-[13px] text-muted">Chưa có số liệu cho trụ cột này.</p>
      )}
    </li>
  );
}

export function PillarsBlock({ pillars, cards, onPick, rid }: {
  pillars: MacroPillar[]; cards: Map<string, MacroIndicator>; onPick: (k: string) => void; rid: string;
}) {
  return (
    <section aria-labelledby={`${rid}-pillars-h`} className="flex min-w-0 flex-col gap-2.5">
      <SectionHead id={`${rid}-pillars-h`} title="Bức tranh vĩ mô"
        aside={<span className="text-xs text-muted">Trạng thái tính theo quy tắc, rê chuột để xem cách tính</span>} />
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
        {pillars.map((p) => <PillarCard key={p.key} p={p} cards={cards} onPick={onPick} />)}
      </ul>
    </section>
  );
}

const KIND_LABEL: Record<MacroHighlight["kind"], string> = {
  threshold: "Vượt ngưỡng", policy: "Đổi lãi suất", extreme: "Cao nhất", unusual: "Biến động lớn", reversal: "Đảo chiều", fresh: "Mới công bố",
  latest: "Xu hướng gần nhất", group: "Thương mại",
};
const kindLabel = (h: MacroHighlight, c: MacroIndicator | undefined) =>
  h.kind === "extreme" && c?.extreme?.kind === "min" ? "Thấp nhất" : KIND_LABEL[h.kind];

/** Điểm nhấn: mỗi dòng một chỉ số (nhãn loại, tiêu đề bằng lời thường, dòng phụ, số mới nhất kèm kỳ; cách tính ở biểu
 *  tượng "i"); cuối khối một dòng gọn các chỉ số đang chờ số mới (chi tiết ở Tình trạng dữ liệu). */
export function HighlightsBlock({ items, waiting, cards, onPick, rid }: {
  items: MacroHighlight[]; waiting: NonNullable<MacroInsights["waiting"]>; cards: Map<string, MacroIndicator>; onPick: (k: string) => void; rid: string;
}) {
  // đếm khớp số dòng: diễn biến nổi bật và xu hướng gần nhất tách riêng (V5.1)
  const special = items.filter((h) => h.kind !== "latest").length;
  const trend = items.length - special;
  const count = [special ? `${special} diễn biến nổi bật` : "", trend ? `${trend} xu hướng gần nhất` : ""].filter(Boolean).join(" · ");
  return (
    <Card labelledBy={`${rid}-hl-h`} className="gap-2 sm:p-4">
      <SectionHead id={`${rid}-hl-h`} title="Điểm nhấn vĩ mô"
        aside={<span className="text-xs text-muted tabular-nums">{count || "Chưa có diễn biến ở kỳ mới nhất"}</span>} />
      {items.length > 0 && (
        <ol className="-mx-2 m-0 list-none p-0">
          {items.map((h) => {
            const c = h.kind === "group" ? undefined : cards.get(h.key);
            const g = macroPillarOf(h.key);
            return (
              <li key={h.key} className="relative border-b border-line last:border-b-0">
                <button type="button" onClick={() => onPick(h.key)} aria-label={`${h.title}. ${h.basis}. Xem biểu đồ dữ liệu chứng minh`}
                  className="grid w-full cursor-pointer grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 pr-9 text-left transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro">
                  <PillarIcon k={g} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cx("inline-flex h-[18px] shrink-0 items-center rounded-full px-1.5 text-[10.5px] font-semibold",
                        h.kind === "latest" ? "bg-sunken text-muted" : "bg-macro/10 text-macro")}>{kindLabel(h, c)}</span>
                      <span className="truncate text-[11px] text-faint tabular-nums">công bố {fmtDate(h.published)}</span>
                    </span>
                    <span className="text-sm font-medium text-fg">{h.title}</span>
                    <span className="text-xs text-muted">{h.basis}</span>
                  </span>
                  {c?.latest && (
                    <span className="flex flex-col items-end">
                      <span className="font-mono text-sm font-semibold text-fg tabular-nums">{macroValue(c.latest.value, c.unit)}</span>
                      <span className="text-[11px] text-muted tabular-nums">{macroPeriodShort(c.latest.period, c.freq)}</span>
                    </span>
                  )}
                </button>
                {h.detail && <span className="absolute top-2 right-2"><InfoTip text={h.detail} label="Cách tính" align="right" /></span>}
              </li>
            );
          })}
        </ol>
      )}
      {!items.length && !waiting.length && (
        <p className="m-0 py-2 text-sm text-muted">Chưa có số mới để so sánh. Khối này cập nhật khi có kỳ công bố mới.</p>
      )}
      {waiting.length > 0 && (
        <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 border-t border-line pt-2 text-xs text-muted tabular-nums">
          <span aria-hidden="true" className="size-1.5 shrink-0 self-center rounded-full bg-notice-warn" />
          <span className="text-fg-2">Tạm loại khỏi phân tích do thiếu dữ liệu mới:</span>
          {waiting.map((w, i) => (
            <button key={w.key} type="button" onClick={() => onPick(w.key)}
              title={w.state === "late" && w.next_period
                ? `Chưa có ${macroPeriodShort(w.next_period, w.freq)}, thường công bố khoảng ${w.expected ? fmtDate(w.expected) : "—"}`
                : `Số mới nhất ${macroPeriodShort(w.period, w.freq)}`}
              className="cursor-pointer text-fg-2 hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-macro">
              {w.name} ({macroPeriodShort(w.period, w.freq)}){i < waiting.length - 1 ? "," : ""}
            </button>
          ))}
        </p>
      )}
    </Card>
  );
}

/** Sắp công bố gọn: 5 kỳ gần nhất, đếm ngày, mức tác động, kỳ trước. */
export function UpcomingBlock({ cal, cards, onPick, onAll, rid }: {
  cal: MacroCalendar; cards: Map<string, MacroIndicator>; onPick: (k: string) => void; onAll: () => void; rid: string;
}) {
  const items = cal.upcoming.slice(0, 5);
  return (
    <Card labelledBy={`${rid}-up-h`} className="gap-2 sm:p-4">
      <SectionHead id={`${rid}-up-h`} title="Sắp công bố"
        aside={<button type="button" onClick={onAll} className="cursor-pointer text-xs font-medium text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">Lịch đầy đủ →</button>} />
      {items.length ? (
        <ul className="-mx-2 m-0 list-none p-0">
          {items.map((e) => {
            const level = macroImpact(e.item);
            const can = e.card && cards.get(e.card)?.latest;
            return (
              <li key={`${e.item}-${e.date}`} className="border-b border-line last:border-b-0">
                <button type="button" disabled={!can} onClick={() => can && onPick(e.card!)}
                  className="grid w-full grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 text-left transition-colors duration-150 enabled:cursor-pointer enabled:hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro">
                  <span className="flex flex-col font-mono text-xs leading-tight text-muted tabular-nums">
                    <span className="text-sm font-semibold text-fg">{fmtDate(e.date).slice(0, 5)}</span>
                    {e.days === 0 ? "Hôm nay" : e.days === 1 ? "Ngày mai" : `${e.days} ngày`}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", level === 3 ? "bg-notice-warn" : level === 2 ? "bg-macro" : "bg-muted")} />
                      <span className="truncate text-sm font-medium text-fg">{e.name}</span>
                      <span className="sr-only">{IMPACT_LABEL[level]}</span>
                    </span>
                    <span className="truncate text-xs text-muted tabular-nums">
                      {e.period && e.freq !== "E" ? macroPeriodLong(e.period, e.freq) : e.source}{e.estimated ? " · ngày ước tính" : " · lịch chính thức"}
                    </span>
                  </span>
                  <span className="flex flex-col items-end text-[11px] text-muted">
                    Kỳ trước
                    <span className="font-mono text-xs font-semibold text-fg-2 tabular-nums">{e.previous ? macroValue(e.previous.value, e.unit ?? "") : "—"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 py-2 text-sm text-muted">Không có kỳ nào sắp công bố trong {cal.ahead} ngày tới.</p>
      )}
    </Card>
  );
}

/** Thẻ chỉ số: nhóm (icon, viền mảnh đầu thẻ), tên, kỳ, trạng thái dữ liệu, số chính, thay đổi so với kỳ trước và cùng
 *  kỳ, rồi một trong ba: lãi suất giữ mức (thời gian giữ, lần đổi gần nhất), đường diễn biến 24 kỳ, hoặc ghi chú khi
 *  mới có một kỳ. Chân thẻ: vị trí trong khoảng 12 kỳ. Cả thẻ mở biểu đồ; sao bỏ ghim chỉ hiện khi rê chuột, focus. */
function MetricCard({ c, onPick, onUnpin, busy }: { c: MacroIndicator; onPick: () => void; onUnpin?: () => void; busy: boolean }) {
  const status = dataStatus(c);
  const g = macroPillarOf(c.key);
  const word = c.freq === "Q" ? "quý" : c.freq === "D" ? "phiên" : "tháng";
  const held = c.step && c.streak?.dir === "flat" ? c.streak.n : null;
  if (!c.latest) return null;
  return (
    <li className="group relative flex min-w-0 flex-col gap-1.5 overflow-visible rounded-lg border border-line bg-surface px-3.5 py-3 transition-colors duration-150 focus-within:border-line-strong hover:border-line-strong hover:bg-raised/40">
      <span aria-hidden="true" className={cx("absolute inset-x-3.5 top-0 h-px opacity-60", PILLAR_TONE[g].bg)} />
      <div className="flex min-w-0 items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col gap-0.5">
          <button type="button" onClick={onPick}
            aria-label={`${c.name}: ${macroValue(c.latest.value, c.unit)}, ${cardPeriod(c).toLowerCase()}. Xem biểu đồ`}
            className="truncate text-left text-sm font-semibold text-fg-2 after:absolute after:inset-0 after:rounded-lg group-hover:text-fg cursor-pointer focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-macro">
            {c.name}
          </button>
          <span className="text-xs text-fg-2/80 tabular-nums">{cardPeriod(c)}</span>
        </span>
        <span className="relative z-10 flex shrink-0 items-center gap-1">
          <StatusBadge s={status} />
          {onUnpin && (
            <button type="button" onClick={onUnpin} disabled={busy} aria-label={`Bỏ ghim ${c.name} khỏi Tổng quan`} title="Bỏ ghim khỏi Tổng quan"
              className="grid size-7 cursor-pointer place-items-center rounded text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-raised hover:text-fg focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-progress max-wide:opacity-50 sm:size-6">
              <Star className="size-3.5" fill="currentColor" aria-hidden="true" />
            </button>
          )}
        </span>
      </div>
      <ValueText v={c.latest.value} unit={c.unit} className="text-[29px] leading-8" />
      <div className="flex min-h-4 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
        {c.step ? (
          <span className="text-muted tabular-nums">{held != null ? `Giữ nguyên ${held} tháng` : "Đang hiệu lực"}</span>
        ) : c.prev ? (
          <>
            <Delta c={c.change} kind={c.change_kind} unit={c.unit} suffix={`so với ${macroPeriodShort(c.prev.period, c.freq)}`} />
            {c.yoy && <Delta c={c.yoy.change} kind={c.change_kind} unit={c.unit} suffix="so cùng kỳ" className="max-[380px]:hidden" />}
          </>
        ) : (
          <span className="text-muted">
            {c.prev_missing ? `${macroPeriodShort(c.prev_missing, c.freq)} chưa có số, chưa so được kỳ trước` : "Chưa có kỳ trước để so sánh"}
          </span>
        )}
      </div>
      {c.step ? (
        <div className="relative z-10 flex min-h-10 flex-col justify-center gap-0.5 rounded-md bg-sunken/70 px-2.5 py-1 text-xs text-fg-2 tabular-nums">
          <span>Lần điều chỉnh gần nhất: {fmtDate(c.latest.period)}</span>
          {c.change != null && c.prev && (
            <span className="text-muted">
              {macroValue(c.prev.value, c.unit)} → {macroValue(c.latest.value, c.unit)}
              {macroIsRate(c.key) && ` (${macroBps(c.change)})`}
            </span>
          )}
        </div>
      ) : c.spark.length > 1 ? (
        <Spark values={c.spark} periods={c.spark_periods} freq={c.freq} unit={c.unit} band={c.range12} line={macroThreshold(c.key)}
          color={PILLAR_COLOR[g]} label={`Diễn biến ${c.spark.length} ${word} gần nhất của ${c.name}`} className="relative z-10 h-10 w-full" />
      ) : (
        <p className="m-0 flex min-h-10 items-center rounded-md bg-sunken/70 px-2.5 text-xs text-muted">
          Mới có một kỳ số liệu (công bố {fmtDate(c.latest.published)}), chưa đủ để vẽ diễn biến.
        </p>
      )}
      {!c.step && c.range12 && c.range12.n >= 6 ? (
        <RangeBar value={c.latest.value} range={c.range12} unit={c.unit} freq={c.freq} values={c.spark} periods={c.spark_periods} period={c.latest.period} />
      ) : (
        <span aria-hidden="true" className="h-[22px]" />
      )}
      <span title={`Nguồn: ${c.source ?? "—"}, công bố ${c.latest.published_est ? "khoảng " : ""}${fmtDate(c.latest.published)}`}
        className="mt-auto truncate border-t border-line pt-1.5 text-[11px] text-muted tabular-nums">
        {c.source ?? "—"} · {c.latest.published_est ? "~" : ""}{fmtDate(c.latest.published)}
      </span>
    </li>
  );
}

export function MetricGrid({ cards, onPick, onUnpin, onAll, busy, rid }: {
  cards: MacroIndicator[]; onPick: (k: string) => void; onUnpin: (k: string) => void; onAll: () => void; busy: boolean; rid: string;
}) {
  const shown = cards.filter((c) => c.latest);
  const missing = cards.filter((c) => !c.latest);
  return (
    <section aria-labelledby={`${rid}-snap-h`} className="flex min-w-0 flex-col gap-2.5">
      <SectionHead id={`${rid}-snap-h`} title="Chỉ số kinh tế chính"
        aside={
          <button type="button" onClick={onAll} className="cursor-pointer text-xs font-medium text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
            Thêm, sắp xếp chỉ số →
          </button>
        } />
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 min-[560px]:grid-cols-2 xl:grid-cols-4">
        {shown.map((c) => <MetricCard key={c.key} c={c} busy={busy} onPick={() => onPick(c.key)} onUnpin={shown.length > 1 ? () => onUnpin(c.key) : undefined} />)}
        {shown.length % 4 !== 0 && (
          <li className="max-xl:hidden">
            <button type="button" onClick={onAll}
              className="group/add flex size-full min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm text-muted transition-colors duration-150 hover:border-macro/60 hover:bg-raised/40 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
              <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border border-line-strong bg-sunken text-fg-2 transition-colors duration-150 group-hover/add:border-macro/60 group-hover/add:text-macro">
                <Plus className="size-5" strokeWidth={2.25} />
              </span>
              <span className="font-medium">Thêm chỉ số</span>
              <span className="text-xs text-faint">Chọn ở tab Chỉ số, bấm sao để ghim</span>
            </button>
          </li>
        )}
      </ul>
      {missing.length > 0 && (
        <p className="m-0 text-xs text-muted">Chưa có số liệu, không hiện thẻ: {missing.map((c) => c.name).join(", ")}.</p>
      )}
    </section>
  );
}

/** Vĩ mô ảnh hưởng gì tới chứng khoán (V5): mỗi trụ cột một dòng thu gọn (nhóm kinh tế, trạng thái, ý nghĩa với thị
 *  trường, nhóm ngành liên quan, nút mở). Mở ra: dữ liệu chứng minh (số của thẻ, mở biểu đồ), cơ chế truyền dẫn (giả
 *  định), điều kiện cần xác nhận, kịch bản ngược chiều, sự kiện cần theo dõi (kèm kỳ công bố sắp tới) và trang liên
 *  quan. Cơ chế là giả định kinh tế thường gặp (wyckoff/macro_insights.py `CHANNELS`, `MEANING`), không phải kết quả
 *  thống kê, không gắn mã cổ phiếu. Trụ cột có số chưa cập nhật (không có trạng thái) ghi rõ là chưa đánh giá. */
export function ImpactBlock({ items, pillars, cal, onPick, rid }: {
  items: MacroImpact[]; pillars: MacroPillar[]; cal: MacroCalendar | null; onPick: (k: string) => void; rid: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!items.length) return null;
  const next = (k: MacroImpact["pillar"]) => {
    const keys = pillars.find((p) => p.key === k)?.indicators ?? [];
    return cal?.upcoming.find((e) => e.card && keys.includes(e.card)) ?? null;
  };
  const skipped = pillars.filter((p) => !items.some((i) => i.pillar === p.key));
  return (
    <section aria-labelledby={`${rid}-impact-h`} className="flex min-w-0 flex-col gap-2.5">
      <SectionHead id={`${rid}-impact-h`} title="Vĩ mô ảnh hưởng gì tới chứng khoán?"
        aside={<span className="text-xs text-muted">Cơ chế giả định thường gặp, không phải kết quả thống kê hay khuyến nghị mua bán</span>} />
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line bg-surface p-0">
        {items.map((it) => {
          const n = next(it.pillar);
          const isOpen = open === it.pillar;
          const pid = `${rid}-impact-${it.pillar}`;
          const old = (it.evidence ?? []).some((e) => e.outdated);
          return (
            <li key={it.pillar} className="border-t border-line first:border-t-0">
              <button type="button" aria-expanded={isOpen} aria-controls={pid} onClick={() => setOpen(isOpen ? null : it.pillar)}
                className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_20px] items-center gap-x-4 gap-y-1.5 px-4 py-3 text-left transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro lg:grid-cols-[210px_minmax(0,1fr)_minmax(0,300px)_20px]">
                <span className="flex items-center gap-2.5">
                  <PillarIcon k={it.pillar} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-xs text-muted">{it.label}</span>
                    <span className="text-[13px] font-semibold text-fg">{it.signal}</span>
                  </span>
                </span>
                <span className="text-[13px] leading-snug text-fg-2 max-lg:col-span-2 max-lg:row-start-2">
                  {it.meaning || it.text}
                  {old && <span className="ml-1.5 text-xs text-notice-warn">· một phần số chưa cập nhật</span>}
                </span>
                <span className="flex flex-wrap gap-1 max-lg:col-span-2 max-lg:row-start-3">
                  {it.sectors.map((s) => <span key={s} title="Nhóm ngành thường chịu tác động (chưa có trang ngành riêng)" className="rounded border border-line px-1.5 py-0.5 text-[11px] text-fg-2">{s}</span>)}
                </span>
                <ChevronDown aria-hidden="true" className={cx("size-4 text-muted transition-transform duration-150 max-lg:col-start-2 max-lg:row-start-1", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <div id={pid} className="grid gap-x-5 gap-y-3.5 border-t border-line bg-sunken/40 px-4 py-3 text-[13px] leading-snug md:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <div className="flex flex-col gap-1.5">
                    <Sec icon={Database}>Dữ liệu chứng minh</Sec>
                    <ul className="m-0 flex list-none flex-col gap-1 p-0 tabular-nums">
                      {(it.evidence ?? []).map((e) => (
                        <li key={e.key} className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <button type="button" onClick={() => onPick(e.key)}
                            className="cursor-pointer text-left text-fg-2 hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
                            {e.name} <span className="text-muted">{e.period}</span>
                          </button>
                          <span className="font-mono font-semibold text-fg">
                            {e.value}{e.outdated && <span className="ml-1 font-sans text-xs font-normal text-notice-warn">(chưa cập nhật)</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <span className="text-[11px] text-muted">Bấm tên chỉ số để mở biểu đồ.</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Sec icon={Workflow} note="giả định kinh tế, không phải kết quả thống kê">Cơ chế tác động</Sec>
                    <p className="m-0 text-fg-2">{it.text}</p>
                  </div>
                  {!!it.confirm?.length && (
                    <div className="flex flex-col gap-1">
                      <Sec icon={CircleCheck}>Điều kiện cần xác nhận</Sec>
                      <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4 text-fg-2 marker:text-faint">
                        {it.confirm.map((w) => <li key={w}>{w}</li>)}
                      </ul>
                      {/* không có quy tắc tự chấm từng điều kiện: không gắn nhãn đã / chưa xác nhận giả */}
                      <span className="text-[11px] text-muted">Chưa có quy tắc tự đánh giá từng điều kiện; theo dõi số ở biểu đồ.</span>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <Sec icon={ShieldAlert}>Rủi ro, kịch bản ngược chiều</Sec>
                    <p className="m-0 text-fg-2">{it.risk ?? "—"}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Sec icon={CalendarClock}>Sự kiện cần theo dõi</Sec>
                    <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4 text-fg-2 marker:text-faint">
                      {(it.watch ?? []).map((w) => <li key={w}>{w}</li>)}
                    </ul>
                    <span className="text-xs text-muted tabular-nums">
                      {n ? `Kỳ công bố gần nhất: ${n.name}${n.period && n.freq !== "E" ? ` ${macroPeriodShort(n.period, n.freq)}` : ""}, ${n.estimated ? "khoảng " : ""}${fmtDate(n.date)}`
                        : "Chưa có lịch công bố của nhóm này trong 60 ngày tới"}
                    </span>
                  </div>
                  {!!it.links?.length && (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-fg-2">Xem thêm</span>
                      {it.links.map((l) => (
                        <Link key={l.href} href={l.href} className="w-fit text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">{l.label} →</Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {skipped.length > 0 && (
        <p className="m-0 text-xs text-muted">
          Chưa đánh giá tác động: {skipped.map((p) => `${p.label} (${p.state?.label ?? "chưa có số"})`).join(", ")}. Số liệu chưa cập nhật nên không suy ra diễn biến hiện tại.
        </p>
      )}
    </section>
  );
}

/** Nguồn dữ liệu: mỗi nguồn kèm ngày công bố mới nhất của các chỉ số trên trang. */
export function SourcesBlock({ cards, rid }: { cards: MacroIndicator[]; rid: string }) {
  const by = new Map<string, string>();
  for (const c of cards) if (c.latest && c.source) by.set(c.source, (by.get(c.source) ?? "") > c.latest.published ? by.get(c.source)! : c.latest.published);
  return (
    <section aria-labelledby={`${rid}-src-h`} className="flex flex-col gap-1.5 border-t border-line pt-3 text-xs text-muted">
      <h2 id={`${rid}-src-h`} className="m-0 text-xs font-semibold text-fg-2">Nguồn dữ liệu</h2>
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
        {[...by.entries()].map(([s, d]) => <span key={s}>{s}: công bố mới nhất {fmtDate(d)}</span>)}
      </p>
      <p className="m-0">
        Chỉ gồm số đã công bố, không có số dự báo. Ngày công bố ghi &ldquo;khoảng&rdquo; là ước tính khi dựng lịch sử. Trạng thái,
        điểm nhấn tính tự động theo quy tắc ghi ở từng mục; trang chỉ mô tả diễn biến, không phải khuyến nghị đầu tư.
      </p>
    </section>
  );
}
