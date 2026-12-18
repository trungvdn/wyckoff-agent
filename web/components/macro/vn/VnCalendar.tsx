"use client";

// Lịch công bố của Vĩ mô Việt Nam (#83, bản V3 18/12/2026): bảng lịch kinh tế nhóm theo ngày.
// - Ba nhóm: Sắp công bố, Quá lịch dự kiến (đang chờ số: `status = missing`), Đã công bố.
// - Một hàng bộ lọc (V5): thời gian (Tất cả, Hôm nay, 7 ngày tới, Tháng này) và mức tác động kèm số đếm ngay trên nút,
//   nhóm chỉ số, nút "Quá lịch, chờ số"; không lặp "Hôm nay" ở hai chỗ. Không có mục nào khớp thì hiện trạng thái trống
//   theo bộ lọc, có nút Xem sự kiện sắp tới và Xóa bộ lọc.
// - Cột: giờ, sự kiện (kỳ, nguồn, ngày chính thức hay ước tính), tác động, kỳ trước, thực tế, thay đổi so với kỳ trước.
//   Không có cột Dự báo, Chênh lệch: hệ thống chưa có nguồn số dự báo được kiểm chứng, không tự tạo.
// - Sự kiện tác động cao gần nhất được làm nổi. Bấm dòng mở ngăn chi tiết (lịch sử, diễn biến, nguồn, ghi chú lịch), từ
//   đó mở biểu đồ ở tab Chỉ số.
// Giờ công bố chỉ ghi khi nguồn có giờ chính thức; Cục Thống kê, S&P Global không có giờ cố định nên để "Trong ngày".
import { CalendarX2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtWeekdayDate } from "@/lib/format";
import {
  GROUP_LABEL, GROUP_ORDER, IMPACT_LABEL, IMPACT_SHORT, macroChange, macroGroup, macroImpact, macroPeriodLong, macroPeriodShort, macroThreshold,
  macroValue, type MacroGroup,
} from "@/lib/macro";
import type { MacroCalendar, MacroCalendarEntry, MacroIndicator } from "@/lib/types";
import { ImpactMeter } from "../MacroBits";
import { cardPeriod, dataStatus, InfoTip, Spark } from "./parts";

type When = "all" | "today" | "week" | "month" | "next7";
type Level = "all" | "3" | "2";
type Section = "up" | "wait" | "past";

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Khoảng ngày của bộ lọc thời gian tính từ hôm nay: tuần là thứ Hai tới Chủ nhật, tháng là tháng dương lịch. */
function dateRange(when: When, today: string): [string, string] | null {
  if (when === "today") return [today, today];
  if (when === "next7") return [today, addDays(today, 6)];
  if (when === "week") {
    const wd = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    return [addDays(today, -wd), addDays(today, 6 - wd)];
  }
  if (when === "month") {
    const [y, m] = today.split("-").map(Number);
    return [`${today.slice(0, 7)}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
  }
  return null;
}

const countdown = (days: number | undefined) =>
  days == null ? "" : days === 0 ? "Hôm nay" : days === 1 ? "Ngày mai" : `còn ${days} ngày`;
/** Đếm ngày của sự kiện: ngày ước tính ghi "Dự kiến còn X ngày", không trình bày như ngày đã xác nhận. */
const until = (e: MacroCalendarEntry) => {
  const t = countdown(e.days);
  return e.estimated && t ? `Dự kiến ${t.charAt(0).toLowerCase()}${t.slice(1)}` : t;
};
const keyOf = (e: MacroCalendarEntry) => `${e.item}-${e.date}-${e.period ?? ""}`;

function Row({ e, cards, onOpen, section, nearest }: {
  e: MacroCalendarEntry; cards: Map<string, MacroIndicator>; onOpen: (e: MacroCalendarEntry) => void; section: Section; nearest: boolean;
}) {
  const level = macroImpact(e.item);
  const card = e.card ? cards.get(e.card) : undefined;
  const period = e.period && e.freq !== "E" ? macroPeriodLong(e.period, e.freq) : null;
  const prev = e.status === "published" ? e.prev ?? null : e.previous ?? null;
  const unit = e.unit ?? card?.unit ?? "";
  const kind = e.change_kind ?? card?.change_kind ?? "abs";
  const time = e.item === "fomc" ? "Rạng sáng hôm sau" : "Trong ngày";
  const cell = "px-3 py-2 align-middle";
  return (
    <tr onClick={() => onOpen(e)}
      className={cx("cursor-pointer border-t border-line transition-colors duration-150 hover:bg-raised/50 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:px-3 max-md:py-2.5",
        nearest && "bg-macro/5 shadow-[inset_3px_0_0_var(--color-macro)]")}>
      <td className={cx(cell, "text-xs text-muted tabular-nums max-md:hidden")}>
        {time}
        {section === "up" && <span className={cx("block text-[11px]", e.days === 0 ? "font-semibold text-macro" : "text-muted")}>{until(e)}</span>}
      </td>
      <td className={cx(cell, "max-md:p-0")}>
        <button type="button" onClick={(ev) => { ev.stopPropagation(); onOpen(e); }}
          className="cursor-pointer text-left text-sm font-medium text-fg hover:text-macro focus-visible:outline-2 focus-visible:outline-macro">
          {e.name}
        </button>
        {nearest && <span className="ml-2 rounded bg-macro/15 px-1.5 py-0.5 align-middle text-[11px] font-semibold text-macro">Quan trọng gần nhất</span>}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted tabular-nums">
          {period && <span>{period}</span>}
          <span>{e.source}</span>
          {e.status === "published" && !e.estimated ? (
            // đồng bộ hằng ngày ghi ngày lấy được số (không biết giờ nguồn đăng): có thể muộn hơn ngày nguồn công bố
            <span title="Ngày hệ thống lấy được số từ nguồn; nguồn có thể đã công bố sớm hơn vài ngày" className="rounded border border-line-strong px-1 leading-4 text-muted">
              Ngày hệ thống có số
            </span>
          ) : (
            <span title={e.note} className={cx("rounded border px-1 leading-4", e.estimated ? "border-dashed border-line-strong text-muted" : "border-macro/40 text-macro")}>
              {e.estimated ? "Ngày ước tính" : "Lịch chính thức"}
            </span>
          )}
          {e.off_day && section === "up" && (
            <span title={`Ngày ước tính rơi vào ${e.off_day}: nguồn có thể công bố sớm hoặc muộn hơn`} className="rounded border border-notice-warn/40 px-1 leading-4 text-notice-warn">
              Rơi vào {e.off_day}
            </span>
          )}
          {e.status === "held" && <span className="rounded border border-line-strong px-1 leading-4">Đã họp</span>}
          <span className="md:hidden">· {IMPACT_LABEL[level]}{section === "up" ? ` · ${until(e)}` : ""}</span>
        </span>
      </td>
      <td className={cx(cell, "max-md:hidden")}>
        <span className="flex items-center gap-1.5">
          <ImpactMeter level={level} />
          <span className={cx("text-xs", level === 3 ? "font-semibold text-fg-2" : "text-muted")}>{IMPACT_SHORT[level]}</span>
        </span>
      </td>
      <td className={cx(cell, "text-right font-mono text-[13px] text-fg-2 tabular-nums max-md:hidden")}
        title={!prev && section === "up" ? "Kỳ liền trước chưa có số" : undefined}>
        {prev ? macroValue(prev.value, unit) : "—"}
        {prev && <span className="block font-sans text-[11px] text-muted">{macroPeriodShort(prev.period, e.freq === "Q" ? "Q" : "M")}</span>}
      </td>
      <td className={cx(cell, "text-right font-mono text-[13px] font-semibold text-fg tabular-nums max-md:p-0")}>
        {e.status === "published" && e.value != null ? <span className="rounded bg-macro/10 px-1.5 py-0.5">{macroValue(e.value, unit)}</span>
          : <span className={cx("font-sans text-xs font-normal", section === "wait" ? "text-notice-warn" : "text-muted")}>
            {section === "wait" ? "Đang chờ số" : section === "up" ? "Chờ công bố" : "—"}
          </span>}
        {prev && e.status === "published" && <span className="block text-[11px] font-normal text-muted md:hidden">trước {macroValue(prev.value, unit)}</span>}
      </td>
      <td className={cx(cell, "text-right font-mono text-xs text-fg-2 tabular-nums max-md:hidden")}>
        {e.status === "published" ? macroChange(e.change ?? null, kind, unit) : ""}
      </td>
    </tr>
  );
}

/** Ngăn chi tiết của một sự kiện: kỳ, ngày (chính thức hay ước tính), nguồn, ghi chú lịch, số mới nhất và diễn biến
 *  của chỉ số, nút mở biểu đồ. Esc hoặc bấm nền để đóng. */
function Detail({ e, cards, onClose, onPick }: {
  e: MacroCalendarEntry; cards: Map<string, MacroIndicator>; onClose: () => void; onPick: (k: string) => void;
}) {
  const card = e.card ? cards.get(e.card) : undefined;
  const close = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    // mở: focus nút Đóng; Tab vòng trong ngăn; Esc đóng; đóng xong trả focus về dòng đã mở ngăn
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { onClose(); return; }
      if (ev.key !== "Tab" || !panel.current) return;
      const els = [...panel.current.querySelectorAll<HTMLElement>("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hasAttribute("disabled"));
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); opener?.focus?.(); };
  }, [onClose]);
  const level = macroImpact(e.item);
  const rows = card ? card.spark.map((v, i) => ({ v, p: card.spark_periods?.[i] })).slice(-6).reverse() : [];
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Đóng chi tiết" onClick={onClose} className="absolute inset-0 cursor-default bg-bg/60 backdrop-blur-[2px]" />
      <aside ref={panel} role="dialog" aria-modal="true" aria-labelledby="macro-cal-detail-h"
        className="relative flex h-full w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-line-strong bg-surface p-5 shadow-2xl motion-safe:animate-macro-panel-in lg:max-w-[500px] 2xl:max-w-[540px]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted">{IMPACT_LABEL[level]}</span>
            <h3 id="macro-cal-detail-h" className="m-0 text-lg font-semibold text-fg">{e.name}</h3>
            {e.period && e.freq !== "E" && <span className="text-sm text-fg-2">{macroPeriodLong(e.period, e.freq)}</span>}
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Đóng"
            className="grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-muted">Ngày</dt>
          <dd className="m-0 text-fg tabular-nums">
            {fmtWeekdayDate(e.date)}
            <span className={cx("ml-2 rounded border px-1 text-[11px]", e.estimated ? "border-dashed border-line-strong text-muted" : "border-macro/40 text-macro")}>
              {e.estimated ? "dự kiến, chưa xác nhận" : e.status === "published" ? "ngày có số" : "lịch chính thức"}
            </span>
          </dd>
          <dt className="text-muted">Nguồn lịch công bố</dt>
          <dd className="m-0 text-fg">{e.estimated ? `Ước tính theo thông lệ của ${e.source}` : `${e.source} (lịch nguồn đăng)`}</dd>
          <dt className="text-muted">Nguồn dữ liệu lịch sử</dt>
          <dd className="m-0 text-fg">{card?.source ?? "—"}</dd>
          {(e.prev ?? e.previous) && (
            <>
              <dt className="text-muted">Kỳ trước</dt>
              <dd className="m-0 text-fg tabular-nums">
                {macroValue((e.prev ?? e.previous)!.value, e.unit ?? card?.unit ?? "")} · {macroPeriodShort((e.prev ?? e.previous)!.period, e.freq === "Q" ? "Q" : "M")}
              </dd>
            </>
          )}
          {e.status === "published" && e.value != null && (
            <>
              <dt className="text-muted">Thực tế</dt>
              <dd className="m-0 font-semibold text-fg tabular-nums">
                {macroValue(e.value, e.unit ?? card?.unit ?? "")}
                {e.change != null && <span className="ml-2 font-normal text-fg-2">{macroChange(e.change, e.change_kind ?? "abs", e.unit ?? "")} so kỳ trước</span>}
              </dd>
            </>
          )}
          <dt className="text-muted">Trạng thái</dt>
          <dd className="m-0 text-fg">
            {e.status === "published" ? "Đã công bố" : e.status === "missing" ? "Quá ngày dự kiến, đang chờ số" : e.status === "held" ? "Đã họp"
              : e.estimated ? `Dự kiến ${e.days === 0 ? "hôm nay" : e.days === 1 ? "ngày mai" : `còn ${e.days} ngày`}` : countdown(e.days)}
          </dd>
          {e.note && (<><dt className="text-muted">Ghi chú lịch</dt><dd className="m-0 leading-snug text-fg-2">{e.note}</dd></>)}
        </dl>
        {card?.latest && (
          <div className="flex flex-col gap-2 rounded-lg border border-line bg-sunken/50 p-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs text-muted">Số mới nhất · {cardPeriod(card)}</span>
              <span className="font-mono text-lg font-semibold text-fg tabular-nums">{macroValue(card.latest.value, card.unit)}</span>
            </div>
            {card.spark.length > 1 && (
              <Spark values={card.spark} periods={card.spark_periods} freq={card.freq} unit={card.unit} band={card.range12}
                line={macroThreshold(card.key)} label={`Diễn biến ${card.name}`} className="h-16 w-full" />
            )}
            {rows.length > 0 && !card.step && (
              <table className="w-full border-collapse text-[13px] tabular-nums">
                <caption className="pb-1 text-left text-xs text-muted">Các kỳ gần nhất</caption>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.p ?? r.v} className="border-t border-line">
                      <td className="py-1 text-fg-2">{r.p ? macroPeriodShort(r.p, card.freq === "D" ? "M" : card.freq) : "—"}</td>
                      <td className="py-1 text-right font-mono text-fg">{macroValue(r.v, card.unit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <span className="text-[11px] text-muted">Nguồn số: {card.source}, công bố {card.latest.published_est ? "khoảng " : ""}{fmtDate(card.latest.published)}</span>
          </div>
        )}
        {card?.latest ? (
          <Button className="h-9 w-fit px-3 text-[13px]" onClick={() => { onClose(); onPick(card.key); }}>Xem phân tích {card.name}</Button>
        ) : (
          <p className="m-0 text-xs text-muted">Sự kiện này không có chuỗi số liệu trên trang.</p>
        )}
      </aside>
    </div>
  );
}

export function VnCalendar({ cal, cards, onPick, today, rid }: {
  cal: MacroCalendar; cards: Map<string, MacroIndicator>; onPick: (k: string) => void; today: string; rid: string;
}) {
  const [when, setWhen] = useState<When>("all");
  const [level, setLevel] = useState<Level>("all");
  const [group, setGroup] = useState<"all" | MacroGroup>("all");
  const [only, setOnly] = useState<Section | null>(null);
  const [open, setOpen] = useState<MacroCalendarEntry | null>(null);
  const closeDetail = useCallback(() => setOpen(null), []);
  const win = dateRange(when, today);
  const keep = (e: MacroCalendarEntry) =>
    (!win || (e.date >= win[0] && e.date <= win[1])) &&
    (level === "all" || macroImpact(e.item) >= Number(level)) &&
    (group === "all" || macroGroup(e.card ?? e.item) === group);
  const waiting = cal.recent.filter((e) => e.status === "missing");
  const done = cal.recent.filter((e) => e.status !== "missing");
  // quá lịch không lọc theo ngày: kỳ đang chờ vẫn cần biết dù ngày dự kiến đã qua
  const keepWait = (e: MacroCalendarEntry) => (level === "all" || macroImpact(e.item) >= Number(level)) && (group === "all" || macroGroup(e.card ?? e.item) === group);
  const sections: { key: Section; title: string; sub: string; items: MacroCalendarEntry[] }[] = [
    { key: "up" as const, title: "Sắp công bố", sub: `${cal.ahead} ngày tới`, items: cal.upcoming.filter(keep) },
    { key: "wait" as const, title: "Quá lịch dự kiến, đang chờ số", sub: "đã qua ngày công bố thường lệ, hệ thống chưa có số", items: waiting.filter(keepWait) },
    { key: "past" as const, title: "Đã công bố", sub: `${cal.back} ngày qua`, items: done.filter(keep) },
  ].filter((s) => (!only || s.key === only) && (s.key !== "wait" || s.items.length));
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const nearest = cal.upcoming.find((e) => macroImpact(e.item) === 3);
  const counts = {
    today: cal.upcoming.filter((e) => e.date === today).length,
    next7: cal.upcoming.filter((e) => e.date <= addDays(today, 6)).length,
    high: cal.upcoming.filter((e) => macroImpact(e.item) === 3).length,
    wait: waiting.length,
  };
  // chỉ số chậm cập nhật (theo tần suất của chuỗi, `freshness`) khác sự kiện quá lịch (theo lịch công bố): đếm riêng
  const lateCards = [...cards.values()].filter((c) => dataStatus(c)?.tone === "warn");
  const reset = () => { setWhen("all"); setLevel("all"); setOnly(null); setGroup("all"); };
  const filtered = only != null || when !== "all" || level !== "all" || group !== "all";
  // nút lọc có số đếm ngay trên nút (một nơi duy nhất cho mỗi bộ lọc)
  const seg = <K extends string>(label: string, items: { key: K; label: string; n?: number }[], value: K, set: (k: K) => void) => (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-line bg-sunken p-0.5">
      {items.map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={value === o.key} onClick={() => set(o.key)}
          className={cx("inline-flex h-7 cursor-pointer items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
            value === o.key ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg")}>
          {o.label}
          {o.n != null && <span className={cx("font-mono text-[11px] tabular-nums", value === o.key ? "text-fg-2" : "text-faint")}>{o.n}</span>}
        </button>
      ))}
    </div>
  );
  const emptyTitle = only === "wait" ? "Không có sự kiện quá lịch đang chờ số"
    : level === "3" ? "Không có sự kiện tác động cao trong khoảng này"
      : when === "today" ? "Hôm nay không có lịch công bố"
        : when === "next7" ? "7 ngày tới chưa có lịch công bố"
          : when === "month" ? "Tháng này không còn lịch công bố" : "Không có sự kiện nào khớp bộ lọc";
  const days = nearest?.days;

  return (
    <section aria-labelledby={`${rid}-cal-h`} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={`${rid}-cal-h`} className="m-0 text-[15px] font-semibold">Lịch công bố số liệu</h2>
        {nearest && (
          <button type="button" onClick={() => setOpen(nearest)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-macro/30 bg-macro/5 px-2.5 py-1 text-xs text-fg-2 tabular-nums transition-colors duration-150 hover:border-macro/60 focus-visible:outline-2 focus-visible:outline-macro">
            <span className="font-semibold text-macro">{nearest.estimated ? "Dự kiến " : ""}{days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : `còn ${days} ngày`}</span>
            <span>tới {nearest.name}{nearest.period && nearest.freq !== "E" ? ` ${macroPeriodShort(nearest.period, nearest.freq)}` : ""}</span>
            <span className="text-muted">· {fmtDate(nearest.date)}{nearest.estimated ? " (ước tính)" : ""}</span>
          </button>
        )}
      </div>

      <div role="group" aria-label="Bộ lọc lịch" className="flex flex-wrap items-center gap-2">
        {seg<When>("Thời gian", [
          { key: "all", label: "Tất cả" }, { key: "today", label: "Hôm nay", n: counts.today },
          { key: "next7", label: "7 ngày tới", n: counts.next7 }, { key: "month", label: "Tháng này" },
        ], when === "week" ? "all" : when, (v) => { setWhen(v); if (only === "wait") setOnly(null); })}
        {seg<Level>("Mức tác động", [
          { key: "all", label: "Mọi mức" }, { key: "2", label: "Vừa trở lên" }, { key: "3", label: "Cao", n: counts.high },
        ], level, setLevel)}
        <select aria-label="Nhóm chỉ số" value={group} onChange={(e) => setGroup(e.target.value as "all" | MacroGroup)}
          className="h-8 cursor-pointer rounded-md border border-line bg-sunken px-2 text-xs text-fg">
          <option value="all">Mọi nhóm</option>
          {GROUP_ORDER.map((g) => <option key={g} value={g}>{GROUP_LABEL.vn[g]}</option>)}
        </select>
        <button type="button" aria-pressed={only === "wait"} onClick={() => setOnly(only === "wait" ? null : "wait")}
          title="Sự kiện đã qua ngày công bố theo lịch mà hệ thống chưa có số"
          className={cx("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
            only === "wait" ? "border-notice-warn/60 bg-notice-warn/10 text-fg" : "border-line text-fg-2 hover:border-line-strong")}>
          Quá lịch, chờ số
          <span className={cx("font-mono text-[11px] tabular-nums", counts.wait ? "text-notice-warn" : "text-faint")}>{counts.wait}</span>
        </button>
        {filtered && (
          <button type="button" onClick={reset} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-macro hover:bg-macro/10 focus-visible:outline-2 focus-visible:outline-macro">
            <X aria-hidden="true" className="size-3.5" />Xóa bộ lọc
          </button>
        )}
      </div>

      {total === 0 ? (
        <div role="status" className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-sunken text-muted"><CalendarX2 className="size-5" /></span>
          <span className="text-[15px] font-semibold text-fg">{emptyTitle}</span>
          <span className="max-w-md text-[13px] text-muted">
            Lịch có {cal.upcoming.length} kỳ sắp công bố trong {cal.ahead} ngày tới và {done.length} kỳ đã công bố trong {cal.back} ngày qua. Đổi bộ lọc để xem.
          </span>
          <span className="flex flex-wrap justify-center gap-2">
            <Button className="h-8 px-3 text-[13px]" onClick={() => { reset(); setOnly("up"); }}>Xem sự kiện sắp tới</Button>
            <Button variant="ghost" className="h-8 px-3 text-[13px]" onClick={reset}>Xóa bộ lọc</Button>
          </span>
        </div>
      ) : (
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <table className="w-full table-fixed border-collapse text-left max-md:table-auto">
          <caption className="sr-only">Lịch công bố số liệu vĩ mô Việt Nam, nhóm theo ngày</caption>
          <colgroup className="max-md:hidden">
            <col className="w-[12%]" /><col className="w-[32%]" /><col className="w-[12%]" /><col className="w-[14%]" /><col className="w-[14%]" /><col className="w-[16%]" />
          </colgroup>
          <thead className="bg-sunken text-xs text-muted max-md:hidden">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Giờ</th>
              <th scope="col" className="px-3 py-2 font-medium">Sự kiện</th>
              <th scope="col" className="px-3 py-2 font-medium">Tác động</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Kỳ trước</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Thực tế</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Thay đổi so kỳ trước</th>
            </tr>
          </thead>
          {sections.map((s) => {
            const days = [...new Set(s.items.map((e) => e.date))];
            return (
              <tbody key={s.key}>
                <tr className="border-t border-line bg-sunken/60 first:border-t-0">
                  <th scope="colgroup" colSpan={6} className={cx("px-3 py-1.5 text-left text-xs font-semibold", s.key === "wait" ? "text-notice-warn" : "text-fg-2")}>
                    {s.title} <span className="font-normal text-muted">· {s.sub} · {s.items.length} mục</span>
                  </th>
                </tr>
                {s.items.length === 0 && (
                  <tr className="border-t border-line">
                    <td colSpan={6} className="px-3 py-2.5 text-xs text-muted">Không có mục nào trong nhóm này với bộ lọc đang chọn.</td>
                  </tr>
                )}
                {days.map((d) => (
                  <DayGroup key={d} day={d} today={today} items={s.items.filter((e) => e.date === d)} cards={cards} onOpen={setOpen}
                    section={s.key} nearest={nearest && s.key === "up" ? keyOf(nearest) : null} />
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
      )}
      <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
        {total} mục · không có số dự báo
        <InfoTip label="Về lịch" text="Ngày ước tính theo thông lệ của nguồn (Cục Thống kê họp báo quanh ngày 06 tháng sau, S&P Global công bố PMI ngày làm việc đầu tiên của tháng sau), có thể lệch vài ngày. Ngày hệ thống có số là ngày đồng bộ lấy được số, nguồn có thể công bố sớm hơn. Lịch không có số dự báo vì hệ thống chưa có nguồn dự báo được kiểm chứng." />
        {lateCards.length > 0 && (
          <span title={lateCards.map((c) => `${c.name}: ${dataStatus(c)!.title}`).join("\n")}>
            · Riêng chỉ số chậm đồng bộ (khác sự kiện chờ công bố): {lateCards.map((c) => c.name).join(", ")}
          </span>
        )}
      </p>
      {open && <Detail e={open} cards={cards} onClose={closeDetail} onPick={onPick} />}
    </section>
  );
}

function DayGroup({ day, today, items, cards, onOpen, section, nearest }: {
  day: string; today: string; items: MacroCalendarEntry[]; cards: Map<string, MacroIndicator>; onOpen: (e: MacroCalendarEntry) => void;
  section: Section; nearest: string | null;
}) {
  return (
    <>
      <tr className="border-t border-line">
        <th scope="rowgroup" colSpan={6} className={cx("px-3 pt-2.5 pb-1 text-left text-xs font-semibold tracking-wide tabular-nums", day === today ? "text-macro" : "text-muted")}>
          {fmtWeekdayDate(day)}{day === today && " · Hôm nay"}
        </th>
      </tr>
      {items.map((e) => <Row key={keyOf(e)} e={e} cards={cards} onOpen={onOpen} section={section} nearest={keyOf(e) === nearest} />)}
    </>
  );
}
