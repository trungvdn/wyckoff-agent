"use client";

// Tab Tổng quan của Vĩ mô Thế giới V1.0: Bức tranh vĩ mô toàn cầu, Diễn biến nổi bật cạnh Sự kiện sắp tới (65/35), Chỉ số
// chính (thẻ hoặc bảng, ghim), Thế giới ảnh hưởng gì đến Việt Nam (bảng + ngăn chi tiết), Macro Heatmap, Nguồn dữ liệu.
// Mọi trạng thái, câu và số do server tính (wyckoff/macro_world.py); ở đây chỉ hiển thị.
import { ArrowDownRight, ArrowUpRight, Banknote, BarChart3, ChevronRight, Droplets, Flame, Landmark, LayoutGrid, Pin, PinOff, Rows3, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useCallback, useMemo, useState, type ComponentType } from "react";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate, fmtDec1 } from "@/lib/format";
import { macroValue } from "@/lib/macro";
import {
  ARROW, DIR_WORD, FAV_KEY, HORIZON_SHORT, STATE_TONE, VIEW_KEY, WORLD_CODE, WORLD_GROUPS, dirOf, dirTone, pctText,
  trendText, useStoredList, worldChange, worldParts, worldPeriod, worldValue,
  type Horizon, type PulseGroup, type WorldGroup, type WorldHeatRow, type WorldImpact,
} from "@/lib/macroWorld";
import type { MacroCalendar, MacroCalendarEntry, MacroIndicator, MacroOverview } from "@/lib/types";
import { Drawer, DrawerSection } from "./Drawer";
import { WorldSpark } from "./WorldSpark";

type Pick = (k: string) => void;

const GROUP_ICON: Record<WorldGroup, ComponentType<{ className?: string }>> = {
  monetary: Landmark, yields: TrendingUp, fx: Banknote, growth: BarChart3, inflation: Flame, commodities: Droplets,
};

function SectionHead({ id, n, title, sub, right }: { id: string; n: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex min-h-9 flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 id={id} className="m-0 flex items-baseline gap-2 text-lg font-semibold text-fg">
          <span aria-hidden="true" className="font-mono text-xs font-medium text-faint tabular-nums">{n}</span>{title}
        </h2>
        {sub && <p className="m-0 text-xs text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

function StateBadge({ state, label }: { state: PulseGroup["state"]; label: string }) {
  const t = STATE_TONE[state];
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-semibold", t.border, t.bg, t.text)}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", t.dot)} />{label}
    </span>
  );
}

/** Badge thay đổi: mũi tên + số + kỳ so sánh; màu theo chiều số học (không phải tốt xấu). */
function Delta({ c, kind, unit, rate, basis, className }: {
  c: number | null | undefined; kind: MacroIndicator["change_kind"]; unit: string; rate: boolean; basis?: string; className?: string;
}) {
  const d = dirOf(c);
  return (
    <span className={cx("inline-flex items-center gap-1 font-mono text-xs font-medium whitespace-nowrap tabular-nums", dirTone(d), className)}>
      {d && <span aria-hidden="true" className="text-[9px]">{ARROW[d]}</span>}
      {d === "flat" ? <span className="font-sans">Không đổi</span> : worldChange(c, kind, unit, rate)}
      {basis && <span className="font-sans font-normal text-muted">{basis}</span>}
    </span>
  );
}

// ---------------------------------------------------------------- 01 Bức tranh vĩ mô toàn cầu

function PulseBlock({ d, byKey, onPick, rid }: { d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; rid: string }) {
  const pulse = d.world!.pulse;
  const [open, setOpen] = useState<PulseGroup | null>(null);
  const [basis, setBasis] = useState(false);
  const close = useCallback(() => { setOpen(null); setBasis(false); }, []);
  const g = (k: WorldGroup) => pulse.groups.find((x) => x.key === k);
  const key = pulse.key.map(g).filter(Boolean) as PulseGroup[];
  const periods = pulse.groups.map((x) => x.period).filter(Boolean).sort() as string[];
  const overall = pulse.overall;
  const tone = STATE_TONE[overall?.state ?? "neutral"];
  return (
    <section aria-labelledby={`${rid}-pulse-h`}
      className={cx("relative overflow-hidden rounded-xl border bg-surface", overall ? tone.border : "border-line")}>
      <div className="grid grid-cols-1 gap-0 wide:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]">
        <div className="flex flex-col gap-3 border-b border-line p-5 wide:border-r wide:border-b-0">
          <span className="text-xs font-medium text-muted">01 · Bức tranh vĩ mô toàn cầu</span>
          <h2 id={`${rid}-pulse-h`} className="m-0 flex flex-wrap items-center gap-2 text-2xl leading-tight font-semibold text-fg">
            {overall ? overall.label : "Các diễn biến chính"}
          </h2>
          {overall ? (
            <p className="m-0 text-sm text-fg-2">
              <span className="font-semibold text-pos">{overall.counts.support} nhóm hỗ trợ</span>,{" "}
              <span className="font-semibold text-neg">{overall.counts.pressure} nhóm gây áp lực</span>,{" "}
              {overall.counts.neutral} nhóm trung tính đối với điều kiện tài chính của thị trường mới nổi như Việt Nam.
            </p>
          ) : (
            <p className="m-0 text-sm text-muted">Chưa đủ nhóm có số liệu còn mới để nêu trạng thái chung.</p>
          )}
          <div className="flex flex-wrap gap-1.5" aria-label="Phân loại các nhóm">
            {pulse.groups.map((x) => (
              <button key={x.key} type="button" onClick={() => setOpen(x)}
                className={cx("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro",
                  STATE_TONE[x.state].border, x.stale && "opacity-60")}>
                <span aria-hidden="true" className={cx("size-1.5 rounded-full", STATE_TONE[x.state].dot)} />
                <span className="text-fg-2">{x.label}</span>
                <span className={cx("font-semibold", STATE_TONE[x.state].text)}>{x.state_label}</span>
              </button>
            ))}
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted tabular-nums">
            {periods.length > 0 && <span>Số liệu từ {fmtDate(periods[0])} đến {fmtDate(periods[periods.length - 1])}</span>}
            <button type="button" onClick={() => setBasis(true)}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 font-medium text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
              Xem cơ sở đánh giá <ChevronRight aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-1 p-3 sm:p-4">
          <span className="px-2 pb-1 text-xs font-medium text-muted">Diễn biến quan trọng nhất</span>
          {(key.length ? key : pulse.groups.slice(0, 3)).map((x) => {
            const Icon = GROUP_ICON[x.key];
            const lead = byKey.get(x.lead);
            return (
              <button key={x.key} type="button" onClick={() => setOpen(x)}
                className="group flex w-full cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-left transition-colors duration-150 hover:bg-raised/60 focus-visible:outline-2 focus-visible:outline-macro">
                <span aria-hidden="true" className={cx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-md", STATE_TONE[x.state].bg, STATE_TONE[x.state].text)}>
                  <Icon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2 text-[15px] leading-snug font-semibold text-fg">
                    {x.headline}
                  </span>
                  <span className="text-xs text-muted">
                    {x.label} · <span className={STATE_TONE[x.state].text}>{x.state_label}</span>
                    {lead?.latest && <> · {lead.name} {worldValue(lead.latest.value, lead.unit, lead.key)}</>}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="mt-2 size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
              </button>
            );
          })}
          <div className="mt-1 grid grid-cols-1 gap-2 border-t border-line px-2 pt-3 text-xs sm:grid-cols-2">
            <p className="m-0 flex flex-col gap-1">
              <span className="flex items-center gap-1 font-semibold text-pos"><ArrowUpRight aria-hidden="true" className="size-3.5" />Yếu tố hỗ trợ</span>
              <span className="text-fg-2">{pulse.support.length ? pulse.support.map((k) => g(k)?.label).join(", ") : "Chưa có nhóm nào"}</span>
            </p>
            <p className="m-0 flex flex-col gap-1">
              <span className="flex items-center gap-1 font-semibold text-neg"><ArrowDownRight aria-hidden="true" className="size-3.5" />Yếu tố gây áp lực</span>
              <span className="text-fg-2">{pulse.pressure.length ? pulse.pressure.map((k) => g(k)?.label).join(", ") : "Chưa có nhóm nào"}</span>
            </p>
          </div>
        </div>
      </div>

      <Drawer open={!!open} onClose={close} title={open?.label ?? ""}
        subtitle={open && <span className="flex items-center gap-2"><StateBadge state={open.state} label={open.state_label} />{open.period && `Số liệu tới ${fmtDate(open.period)}`}</span>}>
        {open && (
          <>
            <DrawerSection n={1} title="Diễn biến">
              <p className="m-0 font-semibold text-fg">{open.headline}</p>
              <p className="m-0 mt-1">{open.text}</p>
              {open.stale && <p className="m-0 mt-1 text-notice-warn">Số liệu của nhóm này chậm cập nhật, không được tính vào trạng thái chung.</p>}
            </DrawerSection>
            <DrawerSection n={2} title="Chỉ số cấu thành">
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {open.drivers.map((k) => {
                  const c = byKey.get(k);
                  if (!c?.latest || !c.world) return null;
                  return (
                    <li key={k}>
                      <button type="button" onClick={() => { close(); onPick(k); }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-left transition-colors hover:border-macro/50 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro">
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium text-fg">{c.name}</span>
                          <span className="text-[11px] text-muted tabular-nums">{worldPeriod(c.latest.period, c.freq)} · {c.world.source}</span>
                        </span>
                        <span className="flex flex-col items-end">
                          <span className="font-mono text-sm font-semibold text-fg tabular-nums">{worldValue(c.latest.value, c.unit, c.key)}</span>
                          <Delta c={c.world.change} kind={c.change_kind} unit={c.unit} rate={c.world.rate} basis={`so ${c.world.change_basis}`} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </DrawerSection>
            <DrawerSection n={3} title="Phương pháp">{open.basis}</DrawerSection>
          </>
        )}
      </Drawer>
      <Drawer open={basis} onClose={close} title="Cơ sở đánh giá" subtitle="Bức tranh vĩ mô toàn cầu">
        <DrawerSection title="Cách nêu trạng thái chung">{pulse.basis}</DrawerSection>
        {pulse.groups.map((x) => <DrawerSection key={x.key} title={x.label}>{x.basis}</DrawerSection>)}
      </Drawer>
    </section>
  );
}

// ---------------------------------------------------------------- 02 Diễn biến nổi bật + Sự kiện sắp tới

function HighlightCards({ d, byKey, onPick, rid }: { d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; rid: string }) {
  const groups = d.world!.pulse.groups;
  return (
    <section aria-labelledby={`${rid}-hl-h`} className="flex min-w-0 flex-col gap-3">
      <SectionHead id={`${rid}-hl-h`} n="02" title="Diễn biến nổi bật" sub="Mỗi nhóm một nhận định từ số liệu thật; chỉ hiện nhóm có đủ số liệu" />
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((x) => {
          const Icon = GROUP_ICON[x.key];
          const lead = byKey.get(x.lead);
          return (
            <li key={x.key} className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-fg-2">
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-muted" /><span className="truncate">{x.label}</span>
                </span>
                <StateBadge state={x.state} label={x.state_label} />
              </div>
              <h3 className="m-0 text-[15px] leading-snug font-semibold text-fg">{x.headline}</h3>
              <p className="m-0 text-[13px] leading-relaxed text-fg-2">{x.text}</p>
              {lead?.latest && (
                <button type="button" onClick={() => onPick(lead.key)}
                  className="mt-auto inline-flex min-h-8 w-fit cursor-pointer items-center gap-1 text-xs font-medium text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
                  Xem {lead.name} <ChevronRight aria-hidden="true" className="size-3.5" />
                </button>
              )}
              {x.stale && <span className="text-[11px] text-notice-warn">Số liệu chậm cập nhật</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Countdown({ e, today }: { e: MacroCalendarEntry; today: string }) {
  const days = e.days ?? 0;
  if (days === 0) return <span className="font-semibold text-macro">Hôm nay</span>;
  if (days === 1) return <span className="text-fg-2">Ngày mai</span>;
  void today;
  return <span className="text-muted">còn {days} ngày</span>;
}

function UpcomingPanel({ cal, byKey, onPick, onAll, today, rid }: {
  cal: MacroCalendar; byKey: Map<string, MacroIndicator>; onPick: Pick; onAll: () => void; today: string; rid: string;
}) {
  const items = cal.upcoming.slice(0, 5);
  const next = items[0];
  return (
    <Card labelledBy={`${rid}-up-h`} className="gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={`${rid}-up-h`} className="m-0 text-base font-semibold">Sự kiện sắp tới</h2>
        <span className="text-xs text-muted tabular-nums">{cal.ahead} ngày tới · giờ Việt Nam</span>
      </div>
      {next ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((e, i) => {
            const card = e.card ? byKey.get(e.card) : undefined;
            const body = (
              <>
                <span className={cx("flex w-14 shrink-0 flex-col items-center rounded-md border py-1 tabular-nums", i === 0 ? "border-macro/60 bg-macro/10" : "border-line-strong bg-sunken")}>
                  <span className="text-[10px] text-muted">{fmtDate(e.local_date ?? e.date).slice(0, 5)}</span>
                  <span className="font-mono text-sm font-semibold text-fg">{e.local_time ?? "—"}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[13px] font-medium text-fg">{e.name}</span>
                  <span className="truncate text-[11px] text-muted">
                    {e.period && e.freq !== "E" ? `Kỳ ${worldPeriod(e.period, e.freq)} · ` : ""}{e.source}{e.estimated ? " · ngày tạm định" : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right text-[11px] tabular-nums"><Countdown e={e} today={today} /></span>
              </>
            );
            const cls = "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left";
            return (
              <li key={`${e.item}-${e.date}`} className="border-b border-line last:border-b-0">
                {card?.latest ? (
                  <button type="button" onClick={() => onPick(card.key)} aria-label={`${e.name}, ${fmtDate(e.local_date ?? e.date)}: xem ${card.name}`}
                    className={cx(cls, "cursor-pointer transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro")}>{body}</button>
                ) : <div className={cls}>{body}</div>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 py-2 text-sm text-muted">Chưa có lịch chính thức cho {cal.ahead} ngày tới. Cơ quan công bố thường đăng lịch năm sau vào cuối năm.</p>
      )}
      <button type="button" onClick={onAll}
        className="mt-auto inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-line-strong text-[13px] font-medium text-fg-2 transition-colors hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
        Mở lịch công bố →
      </button>
    </Card>
  );
}

// ---------------------------------------------------------------- 03 Chỉ số chính

function KpiCard({ c, pinned, onPin, onPick }: { c: MacroIndicator; pinned: boolean; onPin: () => void; onPick: () => void }) {
  const w = c.world;
  const parts = worldParts(c.latest?.value, c.unit, c.key);
  const trend = w ? trendText(w.trend) : null;
  return (
    <div className="group relative flex min-w-0 flex-col rounded-lg border border-line bg-surface transition-[border-color,background-color] duration-150 hover:border-macro/50 hover:bg-raised/40 has-[:focus-visible]:border-macro">
      <button type="button" onClick={onPick} disabled={!c.latest}
        aria-label={c.latest ? `${c.name}: ${worldValue(c.latest.value, c.unit, c.key)}. Mở biểu đồ` : `${c.name}: chưa có số liệu`}
        className="flex min-w-0 flex-1 cursor-pointer flex-col gap-2 p-4 text-left focus-visible:outline-none disabled:cursor-not-allowed">
        <span className="flex min-w-0 flex-col gap-0.5 pr-7">
          <span className="truncate text-sm font-semibold text-fg-2 group-hover:text-fg">{c.name}</span>
          <span className="text-[11px] text-muted">{WORLD_CODE[c.key]}{w?.source ? ` · ${w.source}` : ""}</span>
        </span>
        <span className="flex items-baseline gap-1.5">
          <span className="font-mono text-[26px] leading-8 font-semibold tracking-tight text-fg tabular-nums">{parts.num}</span>
          {parts.unit && <span className="text-xs text-muted">{parts.unit}</span>}
        </span>
        {w && <Delta c={w.change} kind={c.change_kind} unit={c.unit} rate={w.rate} basis={`so ${w.change_basis}`} />}
        {w && <WorldSpark points={w.spark} label={`Diễn biến ${w.spark_basis} của ${c.name}`} freq={c.freq} unit={c.unit} ckey={c.key} className="h-12 w-full" />}
        <span className="flex min-h-4 items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
          <span className="truncate">{trend ?? (w?.pct5y ? `Phân vị 5 năm: P${Math.round(w.pct5y.pct)}` : "")}</span>
          <span className="shrink-0">{c.latest ? worldPeriod(c.latest.period, c.freq) : "Chưa có số"}</span>
        </span>
      </button>
      <button type="button" onClick={onPin} aria-pressed={pinned} aria-label={pinned ? `Bỏ ghim ${c.name}` : `Ghim ${c.name} lên đầu`}
        className={cx("absolute top-3 right-3 grid size-7 cursor-pointer place-items-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
          pinned ? "text-macro hover:bg-raised" : "text-faint opacity-0 group-hover:opacity-100 hover:bg-raised hover:text-fg focus-visible:opacity-100 max-wide:opacity-100")}>
        {pinned ? <Pin className="size-3.5" aria-hidden="true" /> : <Pin className="size-3.5 rotate-45" aria-hidden="true" />}
      </button>
    </div>
  );
}

function KpiTable({ cards, onPick }: { cards: MacroIndicator[]; onPick: Pick }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm tabular-nums">
        <thead className="bg-sunken text-xs text-muted">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">Chỉ số</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Hiện tại</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">So kỳ trước</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">1 tháng</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">1 năm</th>
            <th scope="col" className="px-3 py-2 font-medium">Xu hướng</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Ngày quan sát</th>
          </tr>
        </thead>
        <tbody>
          {cards.map((c) => {
            const w = c.world;
            return (
              <tr key={c.key} className="border-t border-line transition-colors hover:bg-raised/50">
                <th scope="row" className="px-4 py-2 font-normal">
                  <button type="button" onClick={() => onPick(c.key)} disabled={!c.latest}
                    className="cursor-pointer text-left font-medium text-fg hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
                    {c.name}
                  </button>
                  <span className="ml-2 text-[11px] text-muted">{WORLD_CODE[c.key]}</span>
                </th>
                <td className="px-3 py-2 text-right font-mono font-semibold text-fg">{worldValue(c.latest?.value, c.unit, c.key)}</td>
                <td className="px-3 py-2 text-right">{w && <Delta c={w.change} kind={c.change_kind} unit={c.unit} rate={w.rate} />}</td>
                <td className="px-3 py-2 text-right">{w && <Delta c={w.horizons["1m"]?.change} kind={c.change_kind} unit={c.unit} rate={w.rate} />}</td>
                <td className="px-3 py-2 text-right">{w && <Delta c={w.horizons["1y"]?.change} kind={c.change_kind} unit={c.unit} rate={w.rate} />}</td>
                <td className="px-3 py-2 text-xs text-fg-2">{(w && trendText(w.trend)) ?? "—"}</td>
                <td className="px-4 py-2 text-right text-xs text-muted">{c.latest ? worldPeriod(c.latest.period, c.freq) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function KpiBlock({ d, byKey, onPick, onAll, rid }: { d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; onAll: () => void; rid: string }) {
  const [fav, setFav] = useStoredList(FAV_KEY, 12);
  const [view, setView] = useStoredList(VIEW_KEY, 1);
  const table = view[0] === "table";
  // ghim trước theo thứ tự ghim, rồi 8 thẻ mặc định; tối đa 8 thẻ để lưới 4 × 2 không lệch
  const cards = useMemo(() => {
    const keys = [...fav.filter((k) => byKey.get(k)?.latest), ...d.indicators.map((c) => c.key)];
    return [...new Set(keys)].slice(0, 8).map((k) => byKey.get(k)!).filter(Boolean);
  }, [fav, byKey, d.indicators]);
  const toggle = (k: string) => setFav(fav.includes(k) ? fav.filter((x) => x !== k) : [k, ...fav]);
  const btn = (on: boolean) => cx("grid size-8 cursor-pointer place-items-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
    on ? "bg-raised text-fg" : "text-muted hover:text-fg");
  return (
    <section aria-labelledby={`${rid}-kpi-h`} className="flex min-w-0 flex-col gap-3">
      <SectionHead id={`${rid}-kpi-h`} n="03" title="Chỉ số chính"
        sub="Giá trị là quan sát mới nhất; thay đổi so với kỳ liền trước của chính chỉ số. Xanh là tăng, đỏ là giảm về mặt số học."
        right={(
          <span className="flex items-center gap-2">
            {fav.length > 0 && (
              <button type="button" onClick={() => setFav([])} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                <PinOff aria-hidden="true" className="size-3.5" />Bỏ ghim
              </button>
            )}
            <span role="group" aria-label="Cách hiển thị" className="flex gap-0.5 rounded-md border border-line p-0.5">
              <button type="button" aria-pressed={!table} aria-label="Dạng thẻ" className={btn(!table)} onClick={() => setView(["grid"])}><LayoutGrid className="size-4" aria-hidden="true" /></button>
              <button type="button" aria-pressed={table} aria-label="Dạng bảng" className={btn(table)} onClick={() => setView(["table"])}><Rows3 className="size-4" aria-hidden="true" /></button>
            </span>
            <button type="button" onClick={onAll} className="inline-flex h-8 cursor-pointer items-center text-[13px] font-medium text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
              Tất cả chỉ số →
            </button>
          </span>
        )} />
      {table ? <KpiTable cards={cards} onPick={onPick} /> : (
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => <KpiCard key={c.key} c={c} pinned={fav.includes(c.key)} onPin={() => toggle(c.key)} onPick={() => onPick(c.key)} />)}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- 04 Tác động tới Việt Nam

const LEVEL = { 1: { label: "Thấp", cls: "text-muted border-line-strong" }, 2: { label: "Vừa", cls: "text-macro border-macro/40" }, 3: { label: "Cao", cls: "text-notice-warn border-notice-warn/50 bg-notice-warn/10" } } as const;

function ImpactBlock({ items, byKey, onPick, rid }: { items: WorldImpact[]; byKey: Map<string, MacroIndicator>; onPick: Pick; rid: string }) {
  const [open, setOpen] = useState<WorldImpact | null>(null);
  const close = useCallback(() => setOpen(null), []);
  return (
    <section aria-labelledby={`${rid}-imp-h`} className="flex min-w-0 flex-col gap-3">
      <SectionHead id={`${rid}-imp-h`} n="04" title="Thế giới ảnh hưởng gì đến Việt Nam?"
        sub="Kênh tác động thường gặp, không phải quan hệ nhân quả chắc chắn hay khuyến nghị mua bán. Bấm từng dòng để xem cơ chế." />
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead className="bg-sunken text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Yếu tố quốc tế</th>
              <th scope="col" className="px-3 py-2 font-medium">Diễn biến</th>
              <th scope="col" className="px-3 py-2 font-medium">Kênh tác động</th>
              <th scope="col" className="px-3 py-2 font-medium">Nhóm ngành liên quan</th>
              <th scope="col" className="px-3 py-2 font-medium">Mức cần theo dõi</th>
              <th scope="col" className="px-4 py-2"><span className="sr-only">Chi tiết</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.key} onClick={() => setOpen(r)} className="cursor-pointer border-t border-line align-top transition-colors duration-150 hover:bg-raised/50">
                <th scope="row" className="px-4 py-2.5 font-medium text-fg">
                  {r.factor}
                  <span className="block font-mono text-[11px] font-normal text-muted tabular-nums">{worldValue(r.value, r.unit, r.lead)} · {worldPeriod(r.period, byKey.get(r.lead)?.freq ?? "D")}</span>
                </th>
                <td className={cx("px-3 py-2.5 font-mono text-xs whitespace-nowrap tabular-nums", r.direction === "up" ? "text-pos" : r.direction === "down" ? "text-neg" : "text-fg-2")}>
                  {r.direction !== "flat" && <span aria-hidden="true" className="mr-1 text-[9px]">{ARROW[r.direction]}</span>}{r.move}
                </td>
                <td className="px-3 py-2.5 text-xs text-fg-2">{r.channel}</td>
                <td className="px-3 py-2.5 text-xs text-fg-2">{r.sectors}</td>
                <td className="px-3 py-2.5">
                  <span className={cx("inline-flex h-6 items-center rounded-full border px-2 text-xs font-semibold", LEVEL[r.level].cls)}>{LEVEL[r.level].label}</span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(r); }} aria-label={`Xem chi tiết: ${r.factor}`}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-macro hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro">
                    Chi tiết <ChevronRight aria-hidden="true" className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-xs text-muted">Mức cần theo dõi: Cao khi biến động từ 2 lần ngưỡng của Bức tranh vĩ mô, Vừa khi từ 1 lần, còn lại Thấp (VIX theo mức 25 và 15).</p>
      <Drawer open={!!open} onClose={close} title={open?.factor ?? ""}
        subtitle={open && <>{open.channel} · Mức cần theo dõi: {LEVEL[open.level].label}</>}>
        {open && (
          <>
            <DrawerSection n={1} title="Diễn biến thực tế">
              <p className="m-0"><span className="font-mono font-semibold text-fg tabular-nums">{worldValue(open.value, open.unit, open.lead)}</span> ngày {fmtDate(open.period)}, {open.move}.</p>
              {open.vn && (
                <p className="m-0 mt-1">Đối chiếu Việt Nam: {open.vn.name} <span className="font-mono text-fg tabular-nums">{macroValue(open.vn.value, open.vn.unit)}</span> ({worldPeriod(open.vn.period, open.vn.freq)}).</p>
              )}
              {open.stale && <p className="m-0 mt-1 text-notice-warn">Số liệu chậm cập nhật.</p>}
            </DrawerSection>
            <DrawerSection n={2} title="Cơ chế tác động">{open.mechanism}</DrawerSection>
            <DrawerSection n={3} title="Nhóm ngành có thể hưởng lợi">{open.benefit}</DrawerSection>
            <DrawerSection n={4} title="Nhóm ngành có thể chịu áp lực">{open.pressure}</DrawerSection>
            <DrawerSection n={5} title="Điều kiện làm thay đổi nhận định">{open.change_if}</DrawerSection>
            <DrawerSection n={6} title="Dữ liệu và nguồn tham chiếu">
              {byKey.get(open.lead)?.name} · {open.source ?? "FRED"}; kỳ so sánh: {open.horizon === "level" ? "mức hiện tại" : HORIZON_SHORT[open.horizon as Horizon]}.
              Mô tả là kênh tác động thường gặp, không gán tác động cụ thể cho doanh nghiệp nào.
            </DrawerSection>
            <DrawerSection n={7} title="Liên kết">
              <span className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { close(); onPick(open.lead); }}
                  className="inline-flex h-9 cursor-pointer items-center rounded-md border border-line-strong px-3 text-xs font-medium text-fg-2 hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                  Biểu đồ {byKey.get(open.lead)?.name}
                </button>
                {open.links.map((l) => (
                  <Link key={l.href} href={l.href} className="inline-flex h-9 items-center rounded-md border border-line-strong px-3 text-xs font-medium text-fg-2 no-underline hover:border-macro/60 hover:text-fg">
                    {l.label} →
                  </Link>
                ))}
              </span>
            </DrawerSection>
          </>
        )}
      </Drawer>
    </section>
  );
}

// ---------------------------------------------------------------- 05 Macro Heatmap

const HEAT_BG: Record<string, string> = {
  "2": "bg-pos/30 text-fg", "1": "bg-pos/12 text-fg", "0": "text-fg-2", "-1": "bg-neg/12 text-fg", "-2": "bg-neg/30 text-fg",
};
type SortKey = "name" | Horizon | "pct";

function HeatmapBlock({ d, onPick, rid }: { d: MacroOverview; onPick: Pick; rid: string }) {
  const hm = d.world!.heatmap;
  const [group, setGroup] = useState<WorldGroup | "all">("all");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const rows = useMemo(() => {
    let r = hm.rows.filter((x) => group === "all" || x.group === group);
    if (sort) {
      const val = (x: WorldHeatRow): number | null => sort.key === "name" ? null : sort.key === "pct" ? x.pct5y?.pct ?? null : x.cells[sort.key]?.z ?? null;
      r = [...r].sort((a, b) => {
        if (sort.key === "name") return a.name.localeCompare(b.name, "vi") * (sort.desc ? -1 : 1);
        const va = val(a), vb = val(b);
        if (va == null) return 1;
        if (vb == null) return -1;
        return (va - vb) * (sort.desc ? -1 : 1);
      });
    }
    return r;
  }, [hm.rows, group, sort]);
  const grouped = !sort && group === "all";
  const th = (k: SortKey, label: string, title?: string) => {
    const on = sort?.key === k;
    return (
      <th scope="col" aria-sort={on ? (sort!.desc ? "descending" : "ascending") : "none"}
        className={cx("px-2 py-2 font-medium", k === "name" ? "sticky left-0 z-10 bg-sunken pl-4 text-left" : "text-right")}>
        <button type="button" title={title} onClick={() => setSort(on && sort!.desc ? { key: k, desc: false } : on ? null : { key: k, desc: true })}
          className="inline-flex cursor-pointer items-center gap-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
          {label}<span aria-hidden="true" className="text-[9px]">{on ? (sort!.desc ? "▼" : "▲") : ""}</span>
        </button>
      </th>
    );
  };
  const order = WORLD_GROUPS.map((g) => g.key);
  const body: (WorldHeatRow | { head: WorldGroup })[] = grouped
    ? order.flatMap((g) => { const xs = rows.filter((x) => x.group === g); return xs.length ? [{ head: g }, ...xs] : []; })
    : rows;
  return (
    <section aria-labelledby={`${rid}-heat-h`} className="flex min-w-0 flex-col gap-3">
      <SectionHead id={`${rid}-heat-h`} n="05" title="Macro Heatmap" sub="Thay đổi theo từng khoảng; lãi suất tính bằng bps, giá tài sản bằng %. Bấm dòng để mở biểu đồ."
        right={(
          <label className="flex items-center gap-2 text-xs text-muted">
            Nhóm
            <select value={group} onChange={(e) => setGroup(e.target.value as WorldGroup | "all")}
              className="h-8 cursor-pointer rounded-md border border-line bg-sunken px-2 text-[13px] text-fg focus-visible:outline-2 focus-visible:outline-macro">
              <option value="all">Tất cả nhóm</option>
              {WORLD_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
          </label>
        )} />
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[860px] border-collapse text-sm tabular-nums">
          <thead className="bg-sunken text-xs text-muted">
            <tr>
              {th("name", "Chỉ số")}
              <th scope="col" className="px-2 py-2 text-right font-medium">Hiện tại</th>
              {hm.horizons.map((h) => th(h, HORIZON_SHORT[h], hm.labels[h]))}
              {th("pct", "Phân vị 5N", "Vị trí của số mới nhất trong các quan sát 5 năm gần nhất")}
            </tr>
          </thead>
          <tbody>
            {body.map((r) => "head" in r ? (
              <tr key={`h-${r.head}`} className="border-t border-line bg-bg/40">
                <th colSpan={hm.horizons.length + 3} scope="colgroup" className="sticky left-0 px-4 py-1.5 text-left text-[11px] font-semibold text-muted">
                  {hm.groups[r.head]}
                </th>
              </tr>
            ) : (
              <tr key={r.key} onClick={() => onPick(r.key)} className="cursor-pointer border-t border-line transition-colors duration-150 hover:bg-raised/50">
                <th scope="row" className="sticky left-0 z-10 bg-surface py-2 pr-2 pl-4 text-left font-medium">
                  <button type="button" onClick={(e) => { e.stopPropagation(); onPick(r.key); }}
                    className="cursor-pointer text-left text-fg hover:text-macro focus-visible:outline-2 focus-visible:outline-macro">{r.name}</button>
                  <span className="block text-[11px] font-normal text-muted">{worldPeriod(r.date, r.freq)}{r.stale ? " · chậm cập nhật" : ""}</span>
                </th>
                <td className="px-2 py-2 text-right font-mono font-semibold whitespace-nowrap text-fg">{worldValue(r.value, r.unit, r.key)}</td>
                {hm.horizons.map((h) => {
                  const c = r.cells[h];
                  if (!c) return <td key={h} className="px-2 py-2 text-right text-faint" title={r.freq !== "D" && (h === "1d" || h === "1w") ? "Chỉ số theo tháng, quý: không có biến động ngày, tuần" : "Không đủ số liệu để so"}>—</td>;
                  const d2 = dirOf(c.change);
                  const tip = `${hm.labels[h]}: ${worldChange(c.change, r.change_kind, r.unit, r.rate)} so với ${worldPeriod(c.ref_period, r.freq)} (${worldValue(c.ref_value, r.unit, r.key)})` +
                    (c.z != null ? ` · ${fmtDec1(Math.abs(c.z))} lần độ lệch chuẩn thường lệ` : "");
                  return (
                    <td key={h} title={tip} className={cx("px-2 py-2 text-right font-mono text-xs whitespace-nowrap", c.tone != null ? HEAT_BG[String(c.tone)] : "text-fg-2")}>
                      <span className="sr-only">{d2 ? DIR_WORD[d2] : ""} </span>{worldChange(c.change, r.change_kind, r.unit, r.rate)}
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right" title={r.pct5y ? `${pctText(r.pct5y)} (${fmtDate(r.pct5y.first)} – ${fmtDate(r.pct5y.last)}, ${r.pct5y.n} quan sát)` : "Chưa đủ 5 năm số liệu"}>
                  {r.pct5y ? (
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="relative h-1.5 w-14 rounded-full bg-sunken">
                        <span className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-macro" style={{ left: `${r.pct5y.pct}%` }} />
                      </span>
                      <span className="font-mono text-xs text-fg-2">P{Math.round(r.pct5y.pct)}</span>
                    </span>
                  ) : <span className="text-faint">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          {[-2, -1, 0, 1, 2].map((t) => <span key={t} aria-hidden="true" className={cx("h-3 w-5 rounded-sm border border-line", HEAT_BG[String(t)])} />)}
          Giảm mạnh → Tăng mạnh (so với biến động thường lệ của chính chỉ số)
        </span>
        <span>{hm.basis}</span>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- 07 Nguồn dữ liệu

function SourcesBlock({ d, rid }: { d: MacroOverview; rid: string }) {
  const src = d.world!.sources;
  return (
    <details className="group rounded-lg border border-line bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 [&::-webkit-details-marker]:hidden">
        <h2 id={`${rid}-src-h`} className="m-0 flex items-baseline gap-2 text-base font-semibold text-fg">
          <span aria-hidden="true" className="font-mono text-xs font-medium text-faint">07</span>Nguồn dữ liệu và phương pháp
        </h2>
        <ChevronRight aria-hidden="true" className="size-4 text-muted transition-transform group-open:rotate-90" />
      </summary>
      <div className="flex flex-col gap-3 border-t border-line px-4 py-3 text-xs text-fg-2">
        <p className="m-0">Mọi số lấy từ FRED (Fed St. Louis), chỉ gồm số đã công bố tới hôm nay. Chuỗi ngày (lãi suất, lợi suất, tỷ giá, giá dầu, VIX) dùng quan sát của từng phiên; khi biểu đồ xem theo tháng thì là bình quân tháng (chỉ số USD: số cuối tháng), tháng đang chạy là tạm tính. Thay đổi lãi suất viết bằng bps (1 điểm % = 100 bps). Chỉ số USD là Broad Dollar Index của Fed, không phải DXY. Chênh lệch lợi suất chỉ tính ngày cả hai kỳ hạn cùng có số.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left tabular-nums">
            <thead className="text-muted"><tr><th className="py-1 pr-3 font-medium">Chỉ số</th><th className="py-1 pr-3 font-medium">Mã chuỗi FRED</th><th className="py-1 pr-3 font-medium">Tần suất</th><th className="py-1 font-medium">Đơn vị</th></tr></thead>
            <tbody>
              {src.map((s) => (
                <tr key={s.key} className="border-t border-line"><td className="py-1 pr-3 text-fg">{s.name}</td><td className="py-1 pr-3 font-mono">{s.series}</td><td className="py-1 pr-3">{{ D: "Ngày", M: "Tháng", Q: "Quý" }[s.freq]}</td><td className="py-1">{s.unit}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------- Thay đổi từ lần xem trước

function ChangesStrip({ changes, at, onPick }: { changes: MacroIndicator[]; at: string; onPick: Pick }) {
  const [hide, setHide] = useState(false);
  const monthly = changes.filter((c) => c.freq !== "D");
  if (hide || !monthly.length) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-lg border border-macro/30 bg-macro/5 px-4 py-2.5 text-[13px] text-fg-2">
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-semibold text-fg">Thay đổi kể từ lần xem trước ({fmtDate(at)}):</span>
        {monthly.map((c, i) => (
          <button key={c.key} type="button" onClick={() => onPick(c.key)} className="cursor-pointer hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
            {c.name} có số {worldPeriod(c.latest!.period, c.freq)}{i < monthly.length - 1 ? "," : ""}
          </button>
        ))}
      </span>
      <button type="button" aria-label="Ẩn thông báo" onClick={() => setHide(true)} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg">×</button>
    </div>
  );
}

export function WorldOverview({ d, byKey, onPick, onTab, changes, visitAt, rid }: {
  d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; onTab: (t: "chi-so" | "lich") => void;
  changes: MacroIndicator[]; visitAt: string | null; rid: string;
}) {
  if (!d.world) return null;
  return (
    <>
      {visitAt && <ChangesStrip changes={changes} at={visitAt} onPick={onPick} />}
      <PulseBlock d={d} byKey={byKey} onPick={onPick} rid={rid} />
      <div className="grid grid-cols-1 items-stretch gap-4 wide:grid-cols-[minmax(0,65fr)_minmax(320px,35fr)]">
        <HighlightCards d={d} byKey={byKey} onPick={onPick} rid={rid} />
        {d.calendar && <UpcomingPanel cal={d.calendar} byKey={byKey} onPick={onPick} onAll={() => onTab("lich")} today={d.as_of} rid={rid} />}
      </div>
      <KpiBlock d={d} byKey={byKey} onPick={onPick} onAll={() => onTab("chi-so")} rid={rid} />
      {d.world.impact.length > 0 && <ImpactBlock items={d.world.impact} byKey={byKey} onPick={onPick} rid={rid} />}
      {d.world.heatmap.rows.length > 0 && <HeatmapBlock d={d} onPick={onPick} rid={rid} />}
      <SourcesBlock d={d} rid={rid} />
    </>
  );
}
