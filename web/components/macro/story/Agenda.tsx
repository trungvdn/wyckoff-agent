"use client";

// Tab Lịch, dùng chung hai trang Vĩ mô (docs/macro.md#lịch): dòng thời gian hai làn Việt Nam và Mỹ, dưới là danh sách sắp
// công bố (bấm mở ý nghĩa, 12 kỳ gần nhất) và vừa công bố. Sự kiện lớn (`big` của API: lãi suất, lạm phát, GDP, việc làm)
// có vạch bên trái, nhãn, chữ và chấm to hơn; sự kiện khác lùi xuống một bậc. Sự kiện, câu dẫn do API dựng (wyckoff/macro_agenda.py). Giờ Việt
// Nam. Không có số dự báo. Theo dõi chỉ lưu ở trình duyệt này.
import { Check, ChevronDown, Star } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroAgenda } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { labValue, useOnce, type AgendaData, type AgendaEvent } from "@/lib/macroLab";
import { WATCH_KEY, useStoredList } from "@/lib/macroWorld";
import type { MacroRegion } from "@/lib/types";
import { LINK, linePath } from "./kit";

const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const LANE = { vn: "Việt Nam", world: "Mỹ" } as const;
const dm = (iso: string) => fmtDate(iso).slice(0, 5);
const DAY = 86_400_000, at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const wait = (n: number) => (n === 0 ? "hôm nay" : n === 1 ? "ngày mai" : `còn ${n} ngày`);
/** Khóa theo dõi giữ như bản trước (`mã:ngày`) để không mất dấu người dùng đã đánh. */
const watchKey = (e: AgendaEvent) => e.id.replace(/-(\d{4}-\d{2}-\d{2})$/, ":$1");
const val = (v: number | null | undefined, e: AgendaEvent) => (v == null || !e.unit || !e.card ? "—" : labValue(v, e.unit, e.card));

function Line({ e, w, h, main }: { e: AgendaEvent; w: number; h: number; main?: boolean }) {
  const vs = e.spark.map((p) => p[1]);
  if (vs.length < 2) return null;
  const lo = Math.min(...vs), r = Math.max(...vs) - lo;
  const pts = vs.map((v, i): [number, number] => [2 + (i / (vs.length - 1)) * (w - 4), r ? h - 3 - ((v - lo) / r) * (h - 6) : h / 2]);
  return (
    <svg width={w} height={h} role={main ? "img" : undefined} aria-hidden={main ? undefined : true} aria-label={main ? `${vs.length} kỳ gần nhất` : undefined} className="block">
      <path d={linePath(pts)} fill="none" stroke={main ? "var(--color-macro)" : "var(--color-muted)"} strokeWidth={main ? 2 : 1.5} strokeLinejoin="round" />
    </svg>
  );
}

function Tick({ on, set, title, children }: { on: boolean; set: (v: boolean) => void; title?: string; children: ReactNode }) {
  return (
    <label title={title} className="inline-flex min-h-10 cursor-pointer items-center gap-2">
      <span className="relative grid size-4.5 place-items-center">
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)}
          className="absolute inset-0 m-0 cursor-pointer appearance-none rounded border border-line-strong bg-surface transition-colors duration-150 checked:border-macro checked:bg-macro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-macro" />
        {on && <Check aria-hidden="true" strokeWidth={3} className="pointer-events-none relative size-3 text-bg" />}
      </span>
      {children}
    </label>
  );
}

/** Vạch bên trái của sự kiện lớn; mọi dòng chừa cùng lề nên ngày và tên vẫn thẳng cột. */
const BAR = "relative pl-4 before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full";
const BigTag = () => <span className="inline-flex h-5 shrink-0 items-center rounded border border-macro/50 px-1.5 text-xs font-semibold whitespace-nowrap text-macro">Sự kiện lớn</span>;

export function Agenda({ region, stamp, rid, focus, onPick }: {
  region: MacroRegion; stamp: string; rid: string; onPick: (k: string) => void;
  /** sự kiện mở sẵn khi tới từ Tổng quan hoặc từ một chỉ số: mã sự kiện (`vn_cpi_yoy-2027-01-06`) hoặc mã dòng lịch */
  focus: { key: string; n: number } | null;
}) {
  const { data, error, retry } = useOnce(`agenda:${stamp}`, getMacroAgenda);
  if (error) {
    return (
      <div role="alert" className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg bg-sunken px-6 text-center">
        <p className="m-0 text-fg-2">Không tải được lịch công bố. {error}</p><Button onClick={retry}>Thử lại</Button>
      </div>
    );
  }
  if (!data) return <div role="status" aria-label="Đang tải lịch công bố" className="flex flex-col gap-6"><Skeleton className="h-7 w-96 max-w-full" /><Skeleton className="h-[200px] max-wide:hidden" /><Skeleton className="h-[420px]" /></div>;
  return <Board d={data} region={region} rid={rid} focus={focus} onPick={onPick} />;
}

function Board({ d, region, rid, focus, onPick }: { d: AgendaData; region: MacroRegion; rid: string; focus: { key: string; n: number } | null; onPick: (k: string) => void }) {
  const [both, setBoth] = useState(false);
  const [big, setBig] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [mark, setMark] = useState<{ id: string; n: number } | null>(null);
  const [watch, setWatch] = useStoredList(WATCH_KEY, 100);
  const [seen, setSeen] = useState(0);
  const show = (e: AgendaEvent) => {
    if (e.region !== region) setBoth(true);
    if (!e.big) setBig(false);
    if (!e.past) setOpen(e.id);
    setMark((m) => ({ id: e.id, n: (m?.n ?? 0) + 1 }));
  };
  if (focus && focus.n !== seen) {
    setSeen(focus.n);
    const e = d.events.find((x) => x.id === focus.key) ?? d.events.find((x) => x.item === focus.key && !x.past) ?? d.events.find((x) => x.item === focus.key);
    if (e) show(e);
  }
  // đưa dòng vừa chọn vào tầm nhìn, chỉ khi nó đang khuất
  useEffect(() => {
    if (!mark) return;
    const el = document.getElementById(`${rid}-ev-${mark.id}`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el && el.offsetParent) el.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [mark, rid]);

  const ok = (e: AgendaEvent) => (both || e.region === region) && (!big || e.big);
  const next = d.events.filter((e) => !e.past && ok(e)), past = d.events.filter((e) => e.past && ok(e)).reverse();
  const title = (e: AgendaEvent) => (e.big ? "text-base font-semibold text-fg" : "text-[15px] font-medium text-fg-2");
  const where = (e: AgendaEvent) => (both ? `${LANE[e.region]}. ` : "");
  const star = (e: AgendaEvent) => {
    const k = watchKey(e), on = watch.includes(k);
    return (
      <button type="button" aria-pressed={on} aria-label={on ? `Bỏ theo dõi ${e.name}` : `Theo dõi ${e.name}`} title="Đánh dấu trên trình duyệt này, không gửi nhắc nhở"
        onClick={() => setWatch(on ? watch.filter((x) => x !== k) : [k, ...watch])}
        className={cx("grid size-10 cursor-pointer place-items-center rounded-md transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro", on ? "text-macro" : "text-muted hover:text-fg")}>
        <Star aria-hidden="true" className="size-4" fill={on ? "currentColor" : "none"} />
      </button>
    );
  };
  return (
    <div className="mt-1 flex min-w-0 flex-col gap-7">
      <section aria-labelledby={`${rid}-ag-h`} className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1">
          <h2 id={`${rid}-ag-h`} className="m-0 text-2xl leading-tight font-semibold tracking-tight text-balance text-fg tabular-nums max-sm:text-xl">{d.lead[region]}</h2>
          <div className="flex flex-wrap gap-x-6 text-sm text-fg-2">
            <Tick on={both} set={setBoth}>{region === "vn" ? "Kèm lịch Mỹ" : "Kèm lịch Việt Nam"}</Tick>
            <Tick on={big} set={setBig} title="Quyết định lãi suất, lạm phát, GDP, việc làm">Chỉ sự kiện lớn</Tick>
          </div>
        </div>
        <Timeline d={d} region={region} both={both} big={big} onEvent={show} />
      </section>
      <div className="grid min-w-0 grid-cols-1 items-start gap-9 wide:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] wide:gap-12">
        <section aria-labelledby={`${rid}-ag-next`} className="min-w-0">
          <h2 id={`${rid}-ag-next`} className="m-0 mb-3 text-lg font-semibold text-fg">Sắp công bố</h2>
          {next.length ? (
            <ul className="m-0 list-none border-b border-line p-0">
              {next.map((e) => {
                const on = open === e.id;
                const note = [e.prev ? `Kỳ trước ${val(e.prev.value, e)}` : "", e.estimated ? (e.off_day ? `Ngày ước tính, rơi vào ${e.off_day.toLowerCase()}` : "Ngày ước tính") : ""].filter(Boolean).join(". ");
                const vs = e.spark.map((p) => p[1]);
                return (
                  <li key={e.id} id={`${rid}-ev-${e.id}`} className={cx("scroll-my-24 border-t border-line", BAR, e.big && "before:bg-macro")}>
                    <div className="flex items-start gap-1 py-1">
                      <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : e.id)}
                        className="group grid min-w-0 flex-1 cursor-pointer grid-cols-[62px_minmax(0,1fr)_auto] items-start gap-x-3 rounded py-2 text-left focus-visible:outline-2 focus-visible:outline-macro md:grid-cols-[76px_minmax(0,1fr)_auto] md:gap-x-5">
                        <span className="tabular-nums"><span className={cx("block", e.big ? "text-[22px] leading-6 font-semibold text-fg" : "text-base leading-6 font-medium text-fg-2")}>{dm(e.date)}</span><span className="text-[13px] text-muted">{e.time ?? WEEKDAY[new Date(at(e.date)).getUTCDay()]}</span></span>
                        <span><span className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className={cx("leading-6 group-hover:text-macro", e.big ? "text-[17px] font-semibold text-fg" : "text-[15px] font-medium text-fg-2")}>{e.name}</span>{e.big && <BigTag />}</span><span className="text-[13px] leading-normal text-muted tabular-nums">{where(e)}{note || e.source}</span><span className={cx("block text-[13px] tabular-nums md:hidden", e.days === 0 ? "text-notice-warn" : "text-fg-2")}>{wait(e.days)}</span></span>
                        <span className={cx("flex h-6 items-center gap-1.5 text-sm whitespace-nowrap tabular-nums", e.days === 0 ? "font-semibold text-notice-warn" : e.big ? "font-medium text-fg" : "text-muted")}><span className="max-md:hidden">{wait(e.days)}</span><ChevronDown aria-hidden="true" className={cx("size-4 text-muted transition-transform duration-150", on && "rotate-180")} /></span>
                      </button>
                      <span className="mt-1.5">{star(e)}</span>
                    </div>
                    {on && (
                      <div className="pr-11 pb-4.5 pl-[74px] text-[15px] leading-relaxed text-fg-2 md:pl-24">
                        {e.meaning && <p className="m-0 max-w-[60ch]">{e.meaning}</p>}
                        {vs.length > 1 && e.unit && e.card && (
                          <div className="mt-3"><Line e={e} w={256} h={64} main />
                            <p className="m-0 mt-1 text-[13px] text-muted tabular-nums">{e.metric ? `${e.metric}, ` : ""}{vs.length} kỳ gần nhất, từ {val(Math.min(...vs), e)} tới {val(Math.max(...vs), e)}</p></div>
                        )}
                        <p className="m-0 mt-2 max-w-[60ch] text-[13px] text-muted">{e.note}</p>
                        {e.card && vs.length > 0 && e.region === region && <button type="button" onClick={() => onPick(e.card!)} className={cx(LINK, "mt-1")}>Mở biểu đồ</button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <p className="m-0 border-t border-line pt-3 text-sm text-muted">Không có kỳ công bố nào trong {d.ahead} ngày tới với lựa chọn này. Bỏ bớt lựa chọn ở trên để xem đủ.</p>}
        </section>
        <section aria-labelledby={`${rid}-ag-past`} className="min-w-0">
          <h2 id={`${rid}-ag-past`} className="m-0 mb-3 text-lg font-semibold text-fg">Vừa công bố</h2>
          {past.length ? (
            <ul className="m-0 list-none border-b border-line p-0">
              {past.map((e) => {
                const has = e.value != null;
                const state = { missing: "Chờ số", held: "Đã họp", released: "Không lưu số", published: "Không có số" }[e.status ?? "published"];
                const why = { missing: "Đã qua ngày dự kiến, nguồn chưa có số", held: "Quyết định lãi suất", released: "Đã công bố, trang không lưu số này", published: "" }[e.status ?? "published"];
                return (
                  <li key={e.id} id={`${rid}-ev-${e.id}`} className={cx("grid scroll-my-24 grid-cols-[62px_minmax(0,1fr)_auto] items-start gap-x-3 border-t border-line py-3 transition-colors duration-150 md:grid-cols-[76px_minmax(0,1fr)_auto] md:gap-x-5", BAR, e.big && "before:bg-macro", mark?.id === e.id && "bg-macro/10")}>
                    <span className={cx("leading-6 tabular-nums", e.big ? "text-lg font-semibold text-fg" : "text-base font-medium text-fg-2")}>{dm(e.date)}</span>
                    <span>
                      {e.card && has && e.region === region
                        ? <button type="button" onClick={() => onPick(e.card!)} title="Mở biểu đồ" className={cx("cursor-pointer rounded text-left leading-6 hover:text-macro hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-macro", title(e))}>{e.name}</button>
                        : <span className={cx("leading-6", title(e))}>{e.name}</span>}
                      {e.big && <span className="sr-only">. Sự kiện lớn</span>}
                      <span className="block text-[13px] leading-normal text-muted tabular-nums">{where(e)}{has ? `${e.metric ? `${e.metric}. ` : ""}${e.prev ? `Kỳ trước ${val(e.prev.value, e)}` : "Chưa có kỳ trước để so"}` : why}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className={cx("whitespace-nowrap tabular-nums", !has ? "text-sm leading-6 text-muted" : e.big ? "text-xl leading-6 font-semibold text-fg" : "text-base leading-6 font-medium text-fg-2")}>{has ? val(e.value, e) : state}</span>
                      {has && <Line e={e} w={84} h={22} />}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="m-0 border-t border-line pt-3 text-sm text-muted">Không có số nào công bố trong {d.back} ngày qua với lựa chọn này.</p>}
        </section>
      </div>
      <p className="m-0 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
        Giờ Việt Nam. Ngày của Cục Thống kê và PMI là ước tính theo quy tắc các kỳ trước. Không có số dự báo của thị trường.
      </p>
    </div>
  );
}

const SPAN = 52;    // số ngày tới vẽ trên dòng thời gian; xa hơn nằm ở danh sách
function Timeline({ d, region, both, big, onEvent }: { d: AgendaData; region: MacroRegion; both: boolean; big: boolean; onEvent: (e: AgendaEvent) => void }) {
  const today = at(d.today), total = d.back + SPAN;
  const x = (days: number) => `${9 + ((days + d.back) / total) * 91}%`;
  const lanes = useMemo(() => (["vn", "world"] as const).map((r) => {
    const days = new Map<number, AgendaEvent[]>();
    for (const e of d.events) if (e.region === r && e.days >= -d.back && e.days <= SPAN - 4 && (!big || e.big)) days.set(e.days, [...(days.get(e.days) ?? []), e]);
    // hai mốc sát nhau thì xếp so le hai hàng để tên không đè
    const items = [...days].sort((a, b) => a[0] - b[0]).reduce<{ day: number; low: boolean; list: AgendaEvent[] }[]>((all, [day, list]) => {
      const prev = all.at(-1);
      return [...all, { day, list, low: !!prev && !prev.low && day - prev.day < 8 }];
    }, []);
    return { r, items };
  }), [d, big]);
  const weeks = Array.from({ length: Math.floor(total / 7) }, (_, i) => i * 7 - d.back + 7).filter((n) => Math.abs(n) > 5 && n < SPAN - 2);
  const dot = (on: boolean) => (on ? "size-4 border-[3px]" : "size-2.5 border-2");
  return (
    <div className="rounded-xl bg-surface px-5 pt-4 pb-3 max-wide:hidden">
      <div className="relative">
        <span aria-hidden="true" className="absolute inset-y-0 w-px bg-notice-warn" style={{ left: x(0) }} />
        <div aria-hidden="true" className="relative h-6 text-[13px] text-muted tabular-nums">
          {weeks.map((n) => <span key={n} className="absolute" style={{ left: x(n) }}>{dm(new Date(today + n * DAY).toISOString().slice(0, 10))}</span>)}
          <span className="absolute -translate-x-1/2 bg-surface px-1.5 font-semibold whitespace-nowrap text-notice-warn" style={{ left: x(0) }}>Hôm nay {dm(d.today)}</span>
        </div>
        {lanes.map(({ r, items }) => {
          const main = r === region || both;
          return (
            <div key={r} role="group" aria-label={`Lịch ${LANE[r]}`} className="relative h-[90px] border-t border-line">
              <span className={cx("absolute top-2.5 left-0 text-sm font-semibold", main ? "text-fg" : "text-muted")}>{LANE[r]}</span>
              {items.map((i) => {
                const major = i.list.some((e) => e.big), late = i.day > SPAN - 13;
                return (
                  <button key={i.day} type="button" onClick={() => onEvent(i.list.find((e) => e.big) ?? i.list[0])} aria-label={`${dm(i.list[0].date)}: ${i.list.map((e) => (e.big ? `${e.name}, sự kiện lớn` : e.name)).join(", ")}`} title={i.list.map((e) => e.name).join(", ")}
                    className={cx("absolute z-1 cursor-pointer rounded text-[13px] leading-4 whitespace-nowrap transition-colors duration-150 hover:text-macro focus-visible:outline-2 focus-visible:outline-macro",
                      late ? cx("text-right", major ? "-translate-x-[calc(100%-8px)]" : "-translate-x-[calc(100%-5px)]") : cx("text-left", major ? "-translate-x-2" : "-translate-x-[5px]"))}
                    style={{ left: x(i.day), top: i.low ? 49 : 9 }}>
                    <span className={cx("mb-0.5 flex h-4 items-center", late && "justify-end")}><span className={cx("rounded-full", dot(major), main ? "border-macro" : "border-macro-dim", i.list[0].past ? (main ? "bg-macro" : "bg-macro-dim") : "bg-surface")} /></span>
                    <span className="bg-surface pr-0.5">{i.list.map((e, k) => <span key={e.id} className={cx(e.big && "font-semibold", !main ? "text-muted" : e.big ? "text-fg" : "text-muted")}>{k > 0 && ", "}{e.short}</span>)}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 border-t border-line p-0 pt-2.5 text-[13px] text-muted">
        <li className="flex items-center gap-2"><span aria-hidden="true" className={cx("rounded-full border-macro bg-macro", dot(true))} />Sự kiện lớn</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className={cx("rounded-full border-macro bg-macro", dot(false))} />Sự kiện khác</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className={cx("rounded-full border-macro", dot(true))} />Chấm rỗng: sắp công bố</li>
      </ul>
    </div>
  );
}
