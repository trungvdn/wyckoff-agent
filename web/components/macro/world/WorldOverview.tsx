"use client";

// Tab Tổng quan của Vĩ mô Thế giới V1.1: bốn khu, không đánh số.
//   A. Bức tranh vĩ mô toàn cầu (hero ~2/3): tiêu đề ghép từ hai diễn biến mạnh nhất, nhãn trạng thái chung, thanh phân bổ
//      6 nhóm, tối đa 3 biến động chính; "Xem phân tích 6 nhóm" mở ngăn (thay phần Diễn biến nổi bật của V1.0).
//   B. Sự kiện sắp tới (~1/3): tối đa 3 sự kiện, bấm mở ngăn sự kiện, "Xem lịch" sang tab Lịch kinh tế.
//   C. Chỉ số chính: tối đa 8 thẻ (4 × 2), ghim, Tùy chỉnh mở trình sửa bố cục ở tab Chỉ số (MacroLayoutEditor), "Xem tất cả".
//   D. Tác động tới Việt Nam: 3 dòng theo dõi cao nhất, bấm mở ngăn, "Xem phân tích" sang tab Tác động Việt Nam.
// Bản đồ nhiệt đủ, bảng tác động đủ, bảng nguồn và phương pháp chuyển sang tab riêng hoặc ngăn. Mọi trạng thái, câu và
// số do server tính (wyckoff/macro_world.py); ở đây chỉ hiển thị.
import { ChevronRight, Info, Pin, Settings2, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDate } from "@/lib/format";
import {
  EFFECT_TONE, FAV_KEY, REGIME_TONE, STATE_TONE, WORLD_CODE, dirTone, useStoredList,
  horizonWord, worldParts, worldPeriod, worldValue, type PulseGroup, type PulseState, type WorldImpact, type WorldPick,
} from "@/lib/macroWorld";
import type { MacroCalendarEntry, MacroIndicator, MacroOverview } from "@/lib/types";
import { Drawer, DrawerSection } from "./Drawer";
import { DirChange } from "./DirChange";
import { ImpactDrawer, Move } from "./WorldImpact";
import { WorldSpark } from "./WorldSpark";
import { Dots, EventDrawer, IMPACT, daysLeft, dayOf, keyOf, weekday } from "./worldEvents";
import type { WorldTab } from "./MacroWorldView";

type Pick = WorldPick;
const MAX_CARDS = 8;

const LINK = "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded text-[13px] font-medium text-macro transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro";

function Head({ id, title, right }: { id: string; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="m-0 text-lg font-semibold text-fg">{title}</h2>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------- A. Bức tranh vĩ mô toàn cầu

const SEG: { s: PulseState; label: string; bar: string }[] = [
  { s: "support", label: "Hỗ trợ", bar: "bg-pos" },
  { s: "neutral", label: "Trung tính", bar: "bg-line-strong" },
  { s: "pressure", label: "Gây áp lực", bar: "bg-neg" },
];

function Hero({ d, byKey, onPick, rid }: { d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; rid: string }) {
  const pulse = d.world!.pulse;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const overall = pulse.overall;
  const tone = REGIME_TONE[overall?.tone ?? "neutral"];
  const groups = pulse.groups;
  const moves = (pulse.key.length ? pulse.key.map((k) => groups.find((g) => g.key === k)) : groups).filter(Boolean).slice(0, 3) as PulseGroup[];
  const counts = overall?.counts ?? { support: 0, pressure: 0, neutral: 0 };
  const total = groups.length || 1;
  const periods = groups.map((x) => x.period).filter(Boolean).sort() as string[];
  return (
    <section aria-labelledby={`${rid}-hero-h`} className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-muted">Bức tranh vĩ mô toàn cầu</span>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <h2 id={`${rid}-hero-h`} className="m-0 min-w-0 flex-1 text-xl leading-tight font-semibold text-balance text-fg sm:text-[22px]">{pulse.headline}</h2>
          {overall && (
            <span className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold", tone.bg, tone.text)}>
              <span aria-hidden="true" className={cx("size-1.5 rounded-full", tone.dot)} />{overall.label}
            </span>
          )}
        </div>
        {/* điện thoại: số nhóm đã có ở chú giải thanh phân bổ ngay dưới, câu này chỉ hiện từ sm để nhận định chính lên gọn */}
        <p className="m-0 line-clamp-2 text-sm leading-relaxed text-fg-2 max-sm:hidden">
          {overall
            ? <>{counts.support} nhóm hỗ trợ, {counts.pressure} nhóm gây áp lực, {counts.neutral} nhóm trung tính với điều kiện tài chính của thị trường mới nổi như Việt Nam.</>
            : "Chưa đủ nhóm có số liệu còn mới để nêu trạng thái chung."}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1 text-xs font-medium text-fg-2">
          Phân bổ {groups.length} nhóm chỉ báo
          <HelpTip term="Thanh phân bổ" icon align="left">
            Thanh thể hiện số lượng nhóm chỉ báo theo tác động dự kiến với điều kiện tài chính của thị trường mới nổi như Việt
            Nam, không biểu thị xác suất. Mỗi nhóm một nhận định từ số liệu thật; xem từng nhóm ở “Xem phân tích {groups.length} nhóm”.
          </HelpTip>
        </span>
        <div role="img" aria-label={`Phân bổ 6 nhóm: ${SEG.map((x) => `${counts[x.s]} ${x.label.toLowerCase()}`).join(", ")}`}
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-sunken">
          {SEG.map((x) => counts[x.s] > 0 && (
            <span key={x.s} className={cx("h-full first:rounded-l-full last:rounded-r-full", x.bar)} style={{ width: `${(counts[x.s] / total) * 100}%` }}
              title={`${x.label}: ${groups.filter((g) => g.state === x.s).map((g) => g.label).join(", ")}`} />
          ))}
        </div>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-2 tabular-nums">
          {SEG.map((x) => (
            <span key={x.s} className="inline-flex items-center gap-1.5" title={groups.filter((g) => g.state === x.s).map((g) => g.label).join(", ") || "Không có nhóm nào"}>
              <span aria-hidden="true" className={cx("size-2 rounded-sm", x.bar)} />{x.label}
              <span className="font-mono font-semibold text-fg">{counts[x.s]}</span>
            </span>
          ))}
        </span>
      </div>

      <ul aria-label="Biến động chính" className="m-0 grid list-none grid-cols-1 border-y border-line p-0 sm:grid-cols-3 sm:divide-x sm:divide-line max-sm:divide-y max-sm:divide-line">
        {moves.map((g) => {
          const dir = g.delta.dir;
          const lead = byKey.get(g.lead);
          return (
            <li key={g.key} className="sm:first:*:pl-0">
              <button type="button" onClick={() => lead?.latest && onPick(g.lead)} disabled={!lead?.latest}
                className="flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro disabled:cursor-default sm:pl-4 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-baseline max-sm:gap-x-3 max-sm:gap-y-0.5 max-sm:px-1 max-sm:py-2">
                {/* điện thoại: một hàng dữ liệu: tên, biến động (có kỳ so sánh) bên phải; nhận định dòng dưới, có chữ chứ không chỉ màu */}
                <span className="truncate text-xs text-fg-2 max-sm:text-[13px] max-sm:text-fg">{g.lead_name}</span>
                <span className="flex flex-wrap items-baseline gap-x-1.5 font-mono text-sm font-semibold tabular-nums max-sm:justify-end max-sm:row-span-2 max-sm:flex-col max-sm:items-end max-sm:gap-0">
                  {/* số do server viết sẵn có dấu (+25 bps): giữ nguyên, không thêm mũi tên để khỏi lặp chiều */}
                  <span className={dirTone(dir)}>{g.delta.text}</span>
                  <span className="font-sans text-xs font-normal text-muted">{/^\d/.test(g.delta.h) ? `trong ${horizonWord(g.delta.h)}` : `theo ${g.delta.h}`}</span>
                </span>
                <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", STATE_TONE[g.state].text)}>
                  <span aria-hidden="true" className={cx("size-1.5 rounded-full sm:hidden", STATE_TONE[g.state].dot)} />{g.state_label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
        {periods.length > 0 ? <span>Số liệu {fmtDate(periods[0])} – {fmtDate(periods[periods.length - 1])}</span> : <span />}
        <button type="button" onClick={() => setOpen(true)} className={LINK}>
          Xem phân tích {groups.length} nhóm <ChevronRight aria-hidden="true" className="size-3.5" />
        </button>
      </div>

      <Drawer open={open} onClose={close} title="Phân tích 6 nhóm" subtitle="Bức tranh vĩ mô toàn cầu · mỗi nhóm một nhận định từ số liệu thật">
        {groups.map((g) => (
          <section key={g.key} className="flex flex-col gap-2 border-b border-line pb-4 last:border-b-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-sm font-semibold text-fg">{g.label}</h3>
              <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs font-semibold", STATE_TONE[g.state].bg, STATE_TONE[g.state].text)}>
                <span aria-hidden="true" className={cx("size-1.5 rounded-full", STATE_TONE[g.state].dot)} />{g.state_label}
              </span>
            </div>
            <p className="m-0 font-medium text-fg">{g.headline}</p>
            <p className="m-0 text-[13px]">{g.text}</p>
            {g.stale && <p className="m-0 text-xs text-notice-warn">Số liệu chậm cập nhật, không tính vào trạng thái chung.</p>}
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {g.drivers.map((k) => {
                const c = byKey.get(k);
                if (!c?.latest) return null;
                return (
                  <li key={k}>
                    <button type="button" onClick={() => { close(); onPick(k); }}
                      className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-line px-2 text-xs transition-colors duration-150 hover:border-macro/50 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro">
                      <span className="text-fg-2">{c.name}</span>
                      <span className="font-mono font-semibold text-fg tabular-nums">{worldValue(c.latest.value, c.unit, c.key)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <details className="text-xs text-muted">
              <summary className="cursor-pointer text-fg-2 hover:text-fg">Phương pháp</summary>
              <p className="m-0 mt-1">{g.basis}</p>
            </details>
          </section>
        ))}
        <DrawerSection title="Cách nêu trạng thái chung">{pulse.basis}</DrawerSection>
      </Drawer>
    </section>
  );
}

// ---------------------------------------------------------------- B. Sự kiện sắp tới

function Upcoming({ d, byKey, onPick, onTab, rid }: { d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; onTab: (t: WorldTab) => void; rid: string }) {
  const [open, setOpen] = useState<MacroCalendarEntry | null>(null);
  const items = (d.calendar?.upcoming ?? []).slice(0, 3);
  return (
    <section aria-labelledby={`${rid}-up-h`} className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <Head id={`${rid}-up-h`} title="Sự kiện sắp tới"
        right={<button type="button" onClick={() => onTab("lich")} className={LINK}>Xem lịch <ChevronRight aria-hidden="true" className="size-3.5" /></button>} />
      {items.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((e, i) => (
            <li key={keyOf(e)} className="border-t border-line first:border-t-0">
              <button type="button" onClick={() => setOpen(e)}
                aria-label={`${e.name}, ${weekday(dayOf(e))} ${fmtDate(dayOf(e))}${e.local_time ? ` lúc ${e.local_time}` : ""}. Xem chi tiết`}
                className={cx("-mx-2 flex w-[calc(100%+16px)] cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 text-left transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro",
                  i === 0 && "bg-raised/40")}>
                <span className="flex w-[3.25rem] shrink-0 flex-col tabular-nums">
                  <span className="text-xs text-muted">{fmtDate(dayOf(e)).slice(0, 5)}</span>
                  <span className="font-mono text-sm font-semibold text-fg">{e.local_time ?? "—"}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-sm font-medium text-fg">{e.name}</span>
                  <span className="flex items-center gap-2 text-xs text-muted tabular-nums">
                    <Dots level={IMPACT[e.item] ?? 1} />
                    {e.estimated && <span className="rounded border border-dashed border-line-strong px-1 leading-4 text-muted">Tạm tính</span>}
                  </span>
                </span>
                <span className={cx("shrink-0 text-xs tabular-nums", e.days === 0 ? "font-semibold text-macro" : i === 0 ? "font-medium text-fg-2" : "text-muted")}>{daysLeft(e)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 py-2 text-sm text-muted">Chưa có lịch chính thức cho {d.calendar?.ahead ?? 90} ngày tới.</p>
      )}
      {items.length > 0 && <p className="m-0 mt-auto pt-1 text-xs text-muted">Giờ Việt Nam (GMT+7) · lịch tạm tính có nhãn riêng</p>}
      <EventDrawer e={open} byKey={byKey} onClose={() => setOpen(null)} onPick={onPick} />
    </section>
  );
}

// ---------------------------------------------------------------- C. Chỉ số chính

/** Nhãn kỳ so sánh hiện thẳng trên thẻ: "so phiên liền trước", "so tháng liền trước" (server gửi `change_basis`). */
const basisText = (c: MacroIndicator) => c.world?.change_basis ? `so ${c.world.change_basis}` : "";

function KpiCard({ c, pinned, onPin, onPick }: { c: MacroIndicator; pinned: boolean; onPin: () => void; onPick: () => void }) {
  const w = c.world;
  const parts = worldParts(c.latest?.value, c.unit, c.key);
  const when = c.latest ? worldPeriod(c.latest.period, c.freq) : "";
  const pct = w?.pct5y ? Math.round(w.pct5y.pct) : null;
  return (
    // Điện thoại 2 cột (dưới 480px): tên, ngày quan sát hai dòng; giá trị trên, thay đổi + kỳ so sánh dưới; phân vị chỉ chữ
    <div className="group relative flex min-h-[192px] min-w-0 flex-col rounded-lg border min-[480px]:h-[192px] border-line bg-surface transition-colors duration-150 hover:border-line-strong hover:bg-raised/40 has-[:focus-visible]:border-macro">
      <button type="button" onClick={onPick} disabled={!c.latest}
        aria-label={c.latest ? `${c.name}: ${worldValue(c.latest.value, c.unit, c.key)}, ngày quan sát ${when}. Mở biểu đồ` : `${c.name}: chưa có số liệu`}
        className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1.5 p-3.5 text-left focus-visible:outline-none disabled:cursor-not-allowed max-[479px]:p-3">
        {/* hàng 1: tên trái, ngày quan sát phải (chừa chỗ nút ghim ở góc) */}
        <span className="flex min-w-0 items-baseline justify-between gap-2 pr-6 max-[479px]:flex-col max-[479px]:gap-0">
          <span className="truncate text-[13px] font-medium text-fg-2 group-hover:text-fg" title={`${c.name}${WORLD_CODE[c.key] ? ` (${WORLD_CODE[c.key]})` : ""} · nguồn ${w?.source ?? "FRED"}`}>{c.name}</span>
          {when && <span className="shrink-0 text-xs text-fg-2 tabular-nums" title="Ngày quan sát của số mới nhất">{when}</span>}
        </span>
        <span className="flex items-end justify-between gap-2 max-[479px]:flex-col max-[479px]:items-start max-[479px]:gap-1">
          <span className="flex min-w-0 items-baseline gap-1">
            <span className="font-mono text-[26px] leading-none font-semibold tracking-tight text-fg tabular-nums max-[479px]:text-[22px]">{parts.num}</span>
            {parts.unit && <span className="text-xs text-muted">{parts.unit}</span>}
          </span>
          {w && (
            <span className="flex shrink-0 flex-col items-end gap-1 leading-none max-[479px]:flex-row max-[479px]:flex-wrap max-[479px]:items-baseline max-[479px]:gap-x-1.5">
              <DirChange c={w.change} kind={c.change_kind} unit={c.unit} rate={w.rate} className="font-mono text-[13px] font-medium" />
              <span className="text-xs text-fg-2">{basisText(c)}</span>
            </span>
          )}
        </span>
        {w && (
          <span className="mt-auto flex flex-col gap-0.5">
            {/* khoảng của đường nhỏ lấy từ API (`spark_basis`), dòng riêng để không đè lên đường và tách khỏi phân vị 5 năm */}
            <span data-spark-basis className="text-[11px] leading-4 font-medium text-fg-2">{w.spark_basis}</span>
            <WorldSpark points={w.spark} label={`Diễn biến ${w.spark_basis} của ${c.name}`} freq={c.freq} unit={c.unit} ckey={c.key} className="h-9 w-full" axis={false} />
          </span>
        )}
        {c.latest ? (
          pct != null ? (
            <span className="flex items-center gap-2 border-t border-line pt-2 text-xs tabular-nums"
              title={`Phân vị 5 năm P${pct}: số mới nhất cao hơn ${pct}% quan sát từ ${fmtDate(w!.pct5y!.first)} tới ${fmtDate(w!.pct5y!.last)} (${w!.pct5y!.n} quan sát)`}>
              <span className="shrink-0 text-fg-2">Phân vị 5 năm</span>
              <span aria-hidden="true" className="relative h-1 min-w-6 flex-1 rounded-full bg-line-strong max-[479px]:hidden">
                <span className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-macro ring-2 ring-surface" style={{ left: `${pct}%` }} />
              </span>
              <span className="w-8 shrink-0 text-right font-mono font-medium text-fg max-[479px]:ml-auto">P{pct}</span>
            </span>
          ) : (
            <span className="flex items-center justify-between gap-2 border-t border-line pt-2 text-xs text-muted">
              <span className="text-fg-2">Phân vị 5 năm</span><span title="Chưa đủ 5 năm số liệu">—</span>
            </span>
          )
        ) : <span className="border-t border-line pt-2 text-xs text-muted">Chưa có số</span>}
      </button>
      <button type="button" onClick={onPin} aria-pressed={pinned} aria-label={pinned ? `Bỏ ghim ${c.name}` : `Ghim ${c.name} lên đầu`}
        className={cx("absolute top-2.5 right-2 grid size-6 cursor-pointer place-items-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
          pinned ? "text-macro hover:bg-raised" : "text-faint opacity-0 group-hover:opacity-100 hover:bg-raised hover:text-fg focus-visible:opacity-100 max-wide:opacity-100")}>
        <Pin className={cx("size-3.5", !pinned && "rotate-45")} aria-hidden="true" fill={pinned ? "currentColor" : "none"} />
      </button>
    </div>
  );
}

function Kpis({ d, byKey, onPick, onTab, onCustomize, rid }: {
  d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; onTab: (t: WorldTab) => void; onCustomize: () => void; rid: string;
}) {
  const [fav, setFav] = useStoredList(FAV_KEY, 12);
  // ghim trước theo thứ tự ghim, rồi bố cục đã lưu; tối đa 8 thẻ để lưới 4 × 2 không lệch
  const cards = useMemo(() => {
    const keys = [...fav.filter((k) => byKey.get(k)?.latest), ...d.indicators.map((c) => c.key)];
    return [...new Set(keys)].slice(0, MAX_CARDS).map((k) => byKey.get(k)!).filter(Boolean);
  }, [fav, byKey, d.indicators]);
  const toggle = (k: string) => setFav(fav.includes(k) ? fav.filter((x) => x !== k) : [k, ...fav]);
  return (
    <section aria-labelledby={`${rid}-kpi-h`} className="flex min-w-0 flex-col gap-3">
      <Head id={`${rid}-kpi-h`} title="Chỉ số chính" right={(
        <span className="flex items-center gap-3">
          <button type="button" onClick={onCustomize} className={cx(LINK, "text-fg-2")} title="Thêm, bỏ, sắp xếp thẻ ở danh sách tab Chỉ số; lưu theo tài khoản">
            <Settings2 aria-hidden="true" className="size-3.5" />Tùy chỉnh
          </button>
          <button type="button" onClick={() => onTab("chi-so")} className={LINK}>Xem tất cả <ChevronRight aria-hidden="true" className="size-3.5" /></button>
        </span>
      )} />
      <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 max-[479px]:gap-2 lg:grid-cols-4">
        {cards.map((c) => <KpiCard key={c.key} c={c} pinned={fav.includes(c.key)} onPin={() => toggle(c.key)} onPick={() => onPick(c.key)} />)}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- D. Tác động tới Việt Nam (xem trước)

function ImpactPreview({ items, byKey, onPick, onTab, rid }: { items: WorldImpact[]; byKey: Map<string, MacroIndicator>; onPick: Pick; onTab: (t: WorldTab) => void; rid: string }) {
  const [open, setOpen] = useState<WorldImpact | null>(null);
  const rows = items.slice(0, 3);
  return (
    <section aria-labelledby={`${rid}-imp-h`} className="flex min-w-0 flex-col gap-3">
      <Head id={`${rid}-imp-h`} title="Tác động tới Việt Nam"
        right={<button type="button" onClick={() => onTab("tac-dong")} className={LINK}>Xem phân tích <ChevronRight aria-hidden="true" className="size-3.5" /></button>} />
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line bg-surface p-0">
        {rows.map((r) => {
          const t = EFFECT_TONE[r.effect];
          return (
            <li key={r.key} className="border-t border-line first:border-t-0">
              <button type="button" onClick={() => setOpen(r)} aria-label={`${r.factor}: ${r.move}, ${r.short}, ${r.effect_label}. Xem chi tiết`}
                className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_7.5rem]">
                <span className="truncate text-sm font-medium text-fg">{r.factor}</span>
                <span className="max-sm:order-3"><Move r={r} /></span>
                <span className="truncate text-[13px] text-fg-2 max-sm:hidden">{r.short}</span>
                <span className={cx("inline-flex h-6 items-center gap-1.5 justify-self-end rounded-full px-2 text-xs font-semibold", t.bg, t.text)}>
                  <span aria-hidden="true" className={cx("size-1.5 rounded-full", t.dot)} />{r.effect_label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <ImpactDrawer item={open} byKey={byKey} onClose={() => setOpen(null)} onPick={onPick} />
    </section>
  );
}

// ---------------------------------------------------------------- Chân trang: nguồn và phương pháp

function Footer({ d }: { d: MacroOverview }) {
  const [open, setOpen] = useState(false);
  const src = d.world!.sources;
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-4 text-xs text-muted">
      <button type="button" onClick={() => setOpen(true)} className={cx(LINK, "text-fg-2")}>
        Nguồn dữ liệu và phương pháp <Info aria-hidden="true" className="size-3.5" />
      </button>
      <span className="tabular-nums">Cập nhật {d.updated ? fmtDate(d.updated) : "—"}</span>
      <span className="w-full">Trang mô tả diễn biến và kênh tác động thường gặp, không phải khuyến nghị đầu tư.</span>
      <Drawer open={open} onClose={() => setOpen(false)} title="Nguồn dữ liệu và phương pháp" subtitle="FRED (Fed St. Louis) · chỉ số đã công bố tới hôm nay">
        <DrawerSection title="Phương pháp">
          <ul className="m-0 flex flex-col gap-1.5 pl-4">
            <li>Chuỗi ngày (lãi suất, lợi suất, tỷ giá, giá dầu, VIX) dùng quan sát từng phiên; xem theo tháng là bình quân tháng, tháng đang chạy là tạm tính.</li>
            <li>Lãi suất, lợi suất đổi bằng bps (1 điểm % = 100 bps); giá tài sản đổi bằng %. Thiếu số thì để “—”, không điền 0.</li>
            <li>Chỉ số USD là Broad Dollar Index của Fed, không phải DXY. Chênh lệch lợi suất chỉ tính ngày cả hai kỳ hạn cùng có số.</li>
            <li>Ngày lưu số là ngày hệ thống đồng bộ, có thể muộn hơn giờ công bố gốc.</li>
          </ul>
        </DrawerSection>
        <DrawerSection title="Chuỗi dữ liệu">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="text-muted"><tr><th className="py-1 pr-3 font-medium">Chỉ số</th><th className="py-1 pr-3 font-medium">Mã FRED</th><th className="py-1 font-medium">Tần suất</th></tr></thead>
            <tbody>
              {src.map((s) => (
                <tr key={s.key} className="border-t border-line"><td className="py-1.5 pr-3 text-fg">{s.name}</td><td className="py-1.5 pr-3 font-mono">{s.series}</td><td className="py-1.5">{{ D: "Ngày", M: "Tháng", Q: "Quý" }[s.freq]}</td></tr>
              ))}
            </tbody>
          </table>
        </DrawerSection>
      </Drawer>
    </footer>
  );
}

// ---------------------------------------------------------------- Thay đổi từ lần xem trước

function ChangesStrip({ changes, at, onPick }: { changes: MacroIndicator[]; at: string; onPick: Pick }) {
  const [hide, setHide] = useState(false);
  const monthly = changes.filter((c) => c.freq !== "D");
  if (hide || !monthly.length) return null;
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg bg-macro/10 px-4 py-2 text-[13px] text-fg-2">
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-fg">Số mới từ {fmtDate(at)}:</span>{" "}
        {monthly.map((c, i) => (
          <button key={c.key} type="button" onClick={() => onPick(c.key)} className="cursor-pointer hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
            {c.name}{i < monthly.length - 1 ? ", " : ""}
          </button>
        ))}
      </span>
      <button type="button" aria-label="Ẩn thông báo" onClick={() => setHide(true)} className="grid size-7 shrink-0 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export function WorldOverview({ d, byKey, onPick, onTab, changes, visitAt, rid, onCustomize }: {
  d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; onTab: (t: WorldTab) => void;
  changes: MacroIndicator[]; visitAt: string | null; rid: string; onCustomize: () => void;
}) {
  if (!d.world) return null;
  return (
    <>
      {visitAt && <ChangesStrip changes={changes} at={visitAt} onPick={onPick} />}
      <div className="grid grid-cols-1 items-stretch gap-4 wide:grid-cols-[minmax(0,68fr)_minmax(320px,32fr)]">
        <Hero d={d} byKey={byKey} onPick={onPick} rid={rid} />
        <Upcoming d={d} byKey={byKey} onPick={onPick} onTab={onTab} rid={rid} />
      </div>
      <Kpis d={d} byKey={byKey} onPick={onPick} onTab={onTab} onCustomize={onCustomize} rid={rid} />
      {d.world.impact.length > 0 && <ImpactPreview items={d.world.impact} byKey={byKey} onPick={onPick} onTab={onTab} rid={rid} />}
      <Footer d={d} />
    </>
  );
}
