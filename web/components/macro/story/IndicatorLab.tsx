"use client";

// Tab Chỉ số của hai trang Vĩ mô (docs/macro.md#chỉ-số): danh sách bên trái, một chỉ số bên phải với số lớn, một câu đọc,
// biểu đồ, vị trí trong khoảng đang xem, các kỳ gần nhất và cách đọc. Một lần tải có đủ mọi kỳ và số đo của mọi khoảng nên
// đổi khoảng thời gian không phải chờ. Mọi con số do API tính (wyckoff/macro_lab.py).
import { Download, Maximize2, Minimize2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroLab } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { macroParts, macroPeriodShort } from "@/lib/macro";
import { FACTOR_OF, agendaItem, labChange, labUnit, useOnce, type LabSeries, type LabWindow } from "@/lib/macroLab";
import { worldParts } from "@/lib/macroWorld";
import type { MacroIndicator, MacroOverview } from "@/lib/types";
import { Segmented } from "../Segmented";
import { IndicatorList } from "./IndicatorList";
import { LINK } from "./kit";
import { LabChart, PositionStrip, tickBare } from "./LabChart";

const RANGES = [{ key: "1y", years: 1, label: "1 năm" }, { key: "3y", years: 3, label: "3 năm" }, { key: "5y", years: 5, label: "5 năm" },
  { key: "10y", years: 10, label: "10 năm" }, { key: "all", years: 0, label: "Tất cả" }] as const;
type Range = (typeof RANGES)[number]["key"];
const long = (y: number) => y || 999;
/** Khoảng thật sự vẽ được: đúng khoảng đã chọn, không thì khoảng dài nhất có số trong đó. */
const windowOf = (s: LabSeries, r: Range): LabWindow | undefined => {
  const want = long(RANGES.find((x) => x.key === r)!.years);
  return s.windows.filter((x) => long(x.years) <= want).at(-1) ?? s.windows[0];
};
const keyOfWindow = (x: LabWindow | undefined): Range | null => RANGES.find((r) => r.years === x?.years)?.key ?? null;

function saveCsv(s: LabSeries, win: LabWindow, cmp: LabSeries | null) {
  const num = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));
  const pts = s.points.slice(win.start), other = new Map(cmp?.points ?? []);
  const rows = [["Kỳ", `${s.name} (${s.unit})`, ...(cmp ? [`${cmp.name} (${cmp.unit})`] : [])],
    ...pts.map(([p, v]) => [macroPeriodShort(p, s.freq), num(v), ...(cmp ? [num(other.get(p))] : [])])];
  const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map((r) => r.join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${s.key}_${pts[0][0].slice(0, 7)}_${pts[pts.length - 1][0].slice(0, 7)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const tool = "grid size-10 cursor-pointer place-items-center rounded-md border border-line text-muted transition-colors duration-150 hover:border-line-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-default disabled:opacity-40 sm:size-9";

/** Kỳ công bố tới của chỉ số, viết thành câu. */
function nextRelease(d: MacroOverview, c: MacroIndicator): string {
  const e = d.calendar?.upcoming.find((x) => x.item === agendaItem(c.key));
  if (e && e.item !== "fomc") {
    const day = fmtDate(e.local_date ?? e.date);
    return `Kỳ tới${e.period && e.freq !== "E" ? ` ${macroPeriodShort(e.period, e.freq)}` : ""} ra ngày ${day}${e.estimated ? ", ngày ước tính" : ""}.`;
  }
  if (e) return `Cuộc họp tới ngày ${fmtDate(e.local_date ?? e.date)}.`;
  if (c.step) return "Chỉ đổi khi có quyết định mới.";
  return c.freq === "D" ? "Có số mỗi ngày làm việc." : "Chưa có lịch công bố của chỉ số này.";
}

export function IndicatorLab({ d, all, selected: c, onSelect, wide, rid, onImpact, onAgenda, ...list }: {
  d: MacroOverview; all: MacroIndicator[]; selected: MacroIndicator; onSelect: (k: string) => void; wide: boolean; rid: string;
  onImpact: (factor: string) => void; onAgenda: (item: string) => void;
  pinned: string[]; onPin: (k: string) => void; pinBusy?: boolean; onLayout: (d: MacroOverview) => void; editing: boolean; onEditing: (v: boolean) => void;
}) {
  const params = useSearchParams();
  const [range, setRange] = useState<Range>(() => RANGES.find((r) => r.key === params.get("khoang"))?.key ?? "5y");
  const [cmpPick, setCmp] = useState("");
  const cmpKey = cmpPick === c.key ? "" : cmpPick;
  const stamp = d.updated ?? d.as_of;
  const own = useOnce(`lab:${c.key}:${stamp}`, () => getMacroLab(c.key));
  const beside = useOnce(cmpKey ? `lab:${cmpKey}:${stamp}` : null, () => getMacroLab(cmpKey));
  const s = own.data, win = s ? windowOf(s, range) : undefined;
  const lab = d.lab!, name = lab.short[c.key] ?? c.name;

  // toàn màn hình: chiều cao biểu đồ theo màn hình
  const frame = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState<number | null>(null);
  useEffect(() => {
    const on = () => setTall(document.fullscreenElement === frame.current && frame.current ? Math.max(320, window.innerHeight - 300) : null);
    document.addEventListener("fullscreenchange", on);
    window.addEventListener("resize", on);
    return () => { document.removeEventListener("fullscreenchange", on); window.removeEventListener("resize", on); };
  }, []);

  function pickRange(r: Range) {
    setRange(r);
    const q = new URLSearchParams(window.location.search);
    if (r === "5y") q.delete("khoang"); else q.set("khoang", r);
    window.history.replaceState(window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
  }

  const parts = c.key.startsWith("vn_") ? macroParts(c.latest?.value, c.unit) : worldParts(c.latest?.value, c.unit, c.key);
  const factor = FACTOR_OF[c.key];
  const scheduled = d.calendar && [...d.calendar.upcoming, ...d.calendar.recent].some((e) => e.item === agendaItem(c.key));
  const freq = c.step ? "theo quyết định" : { D: "hằng ngày", M: "hằng tháng", Q: "hằng quý" }[c.freq];
  const options = (["vn", "world"] as const).map((r) => ({ label: r === "vn" ? "Việt Nam" : "Thế giới", items: lab.compare.filter((o) => o.region === r && o.key !== c.key) }));

  let body: ReactNode;
  if (own.error) {
    body = (
      <div role="alert" className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg bg-sunken px-6 text-center">
        <p className="m-0 text-fg-2">Không tải được chuỗi số {name}. {own.error}</p>
        <Button onClick={own.retry}>Thử lại</Button>
      </div>
    );
  } else if (!s) {
    body = <div role="status" aria-label="Đang tải biểu đồ" className="flex flex-col gap-3"><Skeleton className="h-5 w-40" /><Skeleton className="h-[380px]" /></div>;
  } else if (!win) {
    body = <p className="m-0 grid min-h-[420px] place-items-center rounded-lg bg-sunken px-6 text-center text-sm text-muted">Mới có một kỳ số liệu, chưa vẽ được diễn biến. Biểu đồ hiện khi có kỳ tiếp theo.</p>;
  } else body = <LabChart key={`${s.key}-${win.years}`} s={s} win={win} cmp={beside.data} tall={tall} />;

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-6 wide:grid-cols-[336px_minmax(0,1fr)] wide:gap-10">
      <IndicatorList d={d} all={all} selected={c.key} onSelect={onSelect} wide={wide} rid={rid} {...list} />
      <div id={`${rid}-chart`} className="flex min-w-0 flex-col gap-8">
        <div ref={frame} className="flex min-w-0 flex-col [&:fullscreen]:overflow-auto [&:fullscreen]:bg-bg [&:fullscreen]:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div>
              <h2 className="m-0 text-lg font-semibold text-fg max-wide:sr-only">{name}</h2>
              <p className="m-0 mt-2 tabular-nums"><span className="text-5xl leading-none font-semibold tracking-tight text-fg">{parts.num}</span>{parts.unit && <span className="ml-1.5 text-base text-muted">{parts.unit}</span>}</p>
            </div>
            <p className="m-0 max-w-[46ch] text-[15px] leading-relaxed text-fg-2 tabular-nums">{lab.say[c.key]}</p>
          </div>
          <div className="mt-6 mb-3 flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
            <Segmented<Range> id={`${rid}-khoang`} label="Khoảng thời gian" size="sm" className="max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:px-1"
              value={(s && keyOfWindow(win)) || range} onChange={pickRange} items={RANGES.map((r) => ({ key: r.key, label: r.label }))} />
            <label className="flex min-w-0 items-center gap-2 text-[13px] text-muted max-sm:flex-1">
              <span className="shrink-0">So với</span>
              <select value={cmpKey} onChange={(e) => setCmp(e.target.value)}
                className="h-10 min-w-0 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-fg focus-visible:outline-2 focus-visible:outline-macro max-sm:flex-1 sm:h-9">
                <option value="">Không so sánh</option>
                <option value="vnindex">VN-Index</option>
                {options.map((g) => <optgroup key={g.label} label={g.label}>{g.items.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}</optgroup>)}
              </select>
            </label>
            <span className="ml-auto flex gap-2">
              <button type="button" className={tool} disabled={!s || !win} aria-label="Tải CSV" title="Tải số liệu đang xem (CSV)" onClick={() => s && win && saveCsv(s, win, beside.data)}><Download aria-hidden="true" className="size-4" /></button>
              <button type="button" className={cx(tool, "max-sm:hidden")} aria-label={tall ? "Thu nhỏ" : "Toàn màn hình"} title={tall ? "Thu nhỏ" : "Toàn màn hình"}
                onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen())}>
                {tall ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
              </button>
            </span>
          </div>
          {body}
          {beside.error && <p role="alert" className="m-0 mt-2 text-sm text-neg">Không tải được chỉ số so sánh. <button type="button" className={LINK} onClick={beside.retry}>Thử lại</button></p>}
        </div>
        {s && win ? <PositionStrip s={s} win={win} /> : !own.error && !s && <Skeleton className="h-28" />}
        <div className="grid min-w-0 grid-cols-1 gap-8 md:grid-cols-2 md:gap-12">
          <section aria-label="Các kỳ gần nhất" className="min-w-0">
            <h3 className="m-0 mb-2.5 text-base font-semibold text-fg">{s?.recent_kind === "decision" ? "Các lần đổi mức gần nhất" : "Các kỳ gần nhất"}{s?.aggregation && s.recent_kind !== "decision" && <span className="text-[13px] font-normal text-muted">, {s.aggregation}{s.partial ? ", tháng này tạm tính" : ""}</span>}</h3>
            {s ? (
              <table className="w-full border-collapse text-sm tabular-nums">
                <thead><tr className="h-7 border-b border-line text-xs text-muted">
                  <th scope="col" className="w-[30%] text-left font-medium">{s.recent_kind === "decision" ? "Áp dụng từ" : "Kỳ"}</th>
                  <th scope="col" className="w-[30%] text-right font-medium">Giá trị{["%", "điểm"].includes(s.unit) ? "" : `, ${labUnit(s.unit)}`}</th>
                  <th scope="col" className="w-[40%] text-right font-medium">{s.recent_kind === "decision" ? "So lần trước" : "So kỳ trước"}</th>
                </tr></thead>
                <tbody>
                  {s.recent.map((r) => (
                    <tr key={r.period} className="h-9 border-b border-line last:border-b-0">
                      <th scope="row" className="text-left font-normal text-fg-2">{s.recent_kind === "decision" ? fmtDate(r.period) : macroPeriodShort(r.period, s.freq)}</th>
                      <td className="text-right font-semibold text-fg">{tickBare(r.value, s)}</td>
                      <td className="text-right text-fg-2">{labChange(r.change, s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : own.error ? <p className="m-0 text-sm text-muted">Chưa tải được.</p> : <Skeleton className="h-60" />}
          </section>
          <section aria-label="Đọc chỉ số này" className="min-w-0">
            <h3 className="m-0 mb-2.5 text-base font-semibold text-fg">Đọc chỉ số này</h3>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">{c.desc.replace(/\.?$/, ".")}</p>
            <p className="m-0 mt-3 text-sm leading-relaxed text-muted tabular-nums">{c.source && `Nguồn ${c.source}, số ${freq}. `}{nextRelease(d, c)}</p>
            <p className="m-0 mt-2 flex flex-wrap gap-x-5">
              {factor && <button type="button" className={LINK} onClick={() => onImpact(factor)}>Xem tác động tới các ngành</button>}
              {scheduled && <button type="button" className={LINK} onClick={() => onAgenda(agendaItem(c.key))}>Xem lịch công bố</button>}
            </p>
          </section>
        </div>
        <p className="m-0 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
          Chỉ số theo ngày được gộp theo tháng trên biểu đồ, số lớn ở đầu là phiên mới nhất. Chỉ gồm số đã công bố, không có số dự báo.
        </p>
      </div>
    </div>
  );
}
