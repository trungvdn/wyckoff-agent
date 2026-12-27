"use client";

// Bản đồ nhiệt của tab Chỉ số, dùng chung hai trang Vĩ mô (docs/macro.md#bản-đồ-nhiệt): mỗi hàng một chỉ số, mỗi ô một kỳ.
// Bậc màu, phần trăm và câu kết luận do API tính (wyckoff/macro_heat.py); ở đây chỉ vẽ. Kỳ mới nhất được đóng khung xanh, cột
// số bên phải là ô của kỳ đó phóng to (cùng màu bậc). Rê chuột, chạm hoặc kéo thanh bên dưới để cả cột đổi theo một tháng.
import { memo, useCallback, useMemo, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroHeat } from "@/lib/api";
import { macroPeriodShort } from "@/lib/macro";
import { labChange, labShort, labSide, labValue, monthIndex, useOnce, type HeatCell, type HeatMapData, type HeatRow } from "@/lib/macroLab";
import type { MacroRegion } from "@/lib/types";
import { Segmented } from "../Segmented";
import { useWidth } from "./kit";

const TONE = ["l3", "l2", "l1", "0", "h1", "h2", "h3"].map((k) => `var(--color-heat-${k})`);
const INK = ["3", "2", "", "", "", "2", "3"].map((k) => (k ? `var(--color-heat-ink-${k})` : "var(--color-fg)"));
const H = 28, GRID = "grid grid-cols-[104px_minmax(0,1fr)_72px] items-center gap-x-2 md:grid-cols-[196px_minmax(0,1fr)_128px] md:gap-x-4";
const year = (m: number) => Math.floor(m / 12);
const month = (m: number) => `T${(m % 12) + 1}/${year(m)}`;
const cellAt = (r: HeatRow, m: number): HeatCell | undefined =>
  r.cells.find((c) => { const e = monthIndex(c[0]); return r.freq === "Q" ? e >= m && e - 2 <= m : e === m; });
type By = "level" | "move";
/** Chú giải: tên ba vùng phía trên thang màu, mốc giữa hai bậc phía dưới. Mốc khớp `level_of`, `move_of` (wyckoff/macro_heat.py). */
const SCALE: Record<By, { zones: [string, string, string]; marks: string[]; unit: string }> = {
  level: { zones: ["Vùng thấp", "Ở giữa", "Vùng cao"], marks: ["10", "20", "40", "60", "80", "90"], unit: "Cao hơn bao nhiêu % số kỳ trong 5 năm" },
  move: { zones: ["Giảm mạnh", "Ít đổi", "Tăng mạnh"], marks: ["2", "1", "0,5", "0,5", "1", "2"], unit: "Gấp mấy lần độ lớn thay đổi thường gặp" },
};
const tone = (c: HeatCell, by: By) => c[by === "level" ? 2 : 3];

/** Dải ô của một chỉ số. Chỉ vẽ lại khi đổi khoảng, cách tô hoặc bề ngang, không vẽ lại khi rê chuột. */
const Strip = memo(function Strip({ r, by, first, months, w, label, onAt }: {
  r: HeatRow; by: By; first: number; months: number; w: number; label: string; onAt: (m: number, key: string) => void;
}) {
  const cw = w / months, gap = cw > 8 ? 2 : cw > 5 ? 1 : 0.5, last = first + months - 1;
  const paths = Array<string>(8).fill(""), text: { x: number; t: string; tone: number }[] = [];
  for (const c of r.cells) {
    const end = monthIndex(c[0]), from = Math.max(first, r.freq === "Q" ? end - 2 : end);
    if (end < first || from > last) continue;
    const k = tone(c, by), slot = k == null ? 7 : k + 3, inset = k == null ? 0.5 : 0;
    const x = (from - first) * cw + inset, cell = Math.max(0.5, (Math.min(end, last) - from + 1) * cw - gap - inset * 2);
    paths[slot] += `M${x.toFixed(1)} ${1 + inset}h${cell.toFixed(1)}v${26 - inset * 2}h-${cell.toFixed(1)}z`;
    if (months === 12 && w > 700) text.push({ x: x + cell / 2, t: labShort(c[1], r.unit, r.key), tone: slot });
  }
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    onAt(first + Math.max(0, Math.min(months - 1, Math.floor(((e.clientX - b.left) / b.width) * months))), r.key);
  };
  return (
    <svg role="img" aria-label={label} width={w} height={H} className="block touch-pan-y" onPointerMove={at} onPointerDown={at}>
      {paths.map((d, i) => d && <path key={i} d={d} fill={i === 7 ? "none" : TONE[i]} stroke={i === 7 ? "var(--color-line-strong)" : "none"} strokeDasharray={i === 7 ? "2 2" : undefined} />)}
      {text.map((t) => <text key={t.x} x={t.x} y="19" textAnchor="middle" className="text-xs tabular-nums" fill={t.tone === 7 ? "var(--color-fg)" : INK[t.tone]}>{t.t}</text>)}
    </svg>
  );
});

function readCell(r: HeatRow, m: number, by: By): string {
  const c = cellAt(r, m);
  if (!c) return `${r.name}, ${month(m)}: chưa có số.`;
  const head = `${r.name}, ${macroPeriodShort(`${c[0]}-01`, r.freq)}: ${labValue(c[1], r.unit, r.key)}`;
  if (by === "level") return c[4] == null ? `${head}. Chưa đủ 12 kỳ để xếp mức cao thấp.` : `${head}, cao hơn ${c[4]}% số kỳ trong 5 năm tính tới lúc đó.`;
  if (c[5] == null) return `${head}. Chưa có kỳ trước để so.`;
  const x = labChange(c[5], { key: r.key, unit: r.unit, change_kind: r.change_kind, rate: false });
  const size = c[3] == null ? ". Chưa đủ 12 kỳ để so với thường lệ." : Math.abs(c[3]) >= 3 ? ", mạnh hơn hẳn thường lệ." : Math.abs(c[3]) === 2 ? ", mạnh hơn thường lệ." : ".";
  return Math.abs(c[5]) < 1e-9 ? `${head}, không đổi so với kỳ trước.` : `${head}, ${x} so với kỳ trước${size}`;
}

function Legend({ by }: { by: By }) {
  const s = SCALE[by];
  return (
    <figure aria-label={`Chú giải màu, từ ${s.zones[0].toLowerCase()} tới ${s.zones[2].toLowerCase()}`} className="m-0 w-full max-w-[364px] text-[13px] text-fg-2 tabular-nums sm:w-[364px]">
      <div className="grid grid-cols-7"><span className="col-span-2">{s.zones[0]}</span><span className="col-span-3 text-center text-muted">{s.zones[1]}</span><span className="col-span-2 text-right">{s.zones[2]}</span></div>
      <div aria-hidden="true" className="mt-1 grid grid-cols-7 gap-px overflow-hidden rounded">{TONE.map((c) => <span key={c} className="h-4" style={{ background: c }} />)}</div>
      <div aria-hidden="true" className="relative mt-0.5 h-4 text-xs leading-4 text-muted">
        {s.marks.map((m, i) => <span key={i} className="absolute -translate-x-1/2" style={{ left: `${((i + 1) / 7) * 100}%` }}>{m}</span>)}
      </div>
      <figcaption className="text-xs leading-4 text-muted">{s.unit}</figcaption>
    </figure>
  );
}

export function HeatMap({ region, stamp, onPick, rid }: { region: MacroRegion; stamp: string; onPick: (k: string) => void; rid: string }) {
  const { data, error, retry } = useOnce(`heat:${region}:${stamp}`, () => getMacroHeat(region));
  if (error) {
    return (
      <div role="alert" className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg bg-sunken px-6 text-center">
        <p className="m-0 text-fg-2">Không tải được bản đồ nhiệt. {error}</p><Button onClick={retry}>Thử lại</Button>
      </div>
    );
  }
  if (!data) return <div role="status" aria-label="Đang tải bản đồ nhiệt" className="flex flex-col gap-4"><Skeleton className="h-7 w-96 max-w-full" /><Skeleton className="h-9 w-80 max-w-full" /><Skeleton className="h-[480px]" /></div>;
  if (!data.rows.length) return <p className="m-0 grid min-h-[320px] place-items-center rounded-lg bg-sunken px-6 text-center text-sm text-muted">Chưa có số liệu để dựng bản đồ nhiệt. Bản đồ hiện khi có số đầu tiên.</p>;
  return <Board d={data} onPick={onPick} rid={rid} />;
}

function Board({ d, onPick, rid }: { d: HeatMapData; onPick: (k: string) => void; rid: string }) {
  const [by, setBy] = useState<By>("level");
  const [years, setYears] = useState<"1" | "3" | "5">("5");
  const [at, setAt] = useState<{ m: number; key: string | null } | null>(null);
  const [ref, w] = useWidth();
  const months = Number(years) * 12, last = monthIndex(d.last), first = last - months + 1;
  const groups = useMemo(() => [...new Set(d.rows.map((r) => r.group))].map((g) => ({ name: g, rows: d.rows.filter((r) => r.group === g) })), [d]);
  const cw = w / months, gap = cw > 8 ? 2 : cw > 5 ? 1 : 0.5;
  // rê trong cùng một ô thì không vẽ lại
  const held = useRef("");
  const onAt = useCallback((m: number, key: string) => { const k = `${m}${key}`; if (held.current !== k) { held.current = k; setAt({ m, key }); } }, []);
  const clear = () => { held.current = ""; setAt(null); };
  const axis: { m: number; t: string }[] = [];
  const tag = months > 12 && w >= 500;      // nhãn kỳ mới nhất ngay trên cột cuối; xem 1 năm thì nhãn tháng cuối đã nói
  const every = months === 12 ? (w < 500 ? 4 : 1) : 12;
  for (let m = first; m <= last; m++) if (months === 12 ? (m - first) % every === 0 : m % 12 === 0 && (cw * 12 >= 36 || year(last) % 2 === year(m) % 2)) axis.push({ m, t: months === 12 ? month(m).replace("/20", "/") : String(year(m)) });

  let read = "Rê chuột hoặc chạm một ô, hoặc kéo thanh bên dưới, để cột số bên phải hiện giá trị của tháng đó.";
  if (at) {
    const r = d.rows.find((x) => x.key === at.key);
    const marks = d.rows.map((x) => cellAt(x, at.m)).map((c) => (c ? tone(c, by) : null)).filter((x): x is number => x != null);
    const n = (f: (x: number) => boolean) => marks.filter(f).length;
    read = r ? readCell(r, at.m, by)
      : by === "level" ? `${month(at.m)}: ${n((x) => x >= 2)} chỉ số ở vùng cao, ${n((x) => x <= -2)} chỉ số ở vùng thấp.`
        : `${month(at.m)}: ${n((x) => x >= 2)} chỉ số tăng mạnh hơn thường lệ, ${n((x) => x <= -2)} chỉ số giảm mạnh hơn thường lệ.`;
  }
  return (
    <section aria-labelledby={`${rid}-heat-h`} className="mt-1 flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <div className="min-w-0 flex-1 basis-[420px] max-sm:basis-full">
          <h2 id={`${rid}-heat-h`} className="m-0 text-2xl leading-tight font-semibold tracking-tight text-balance text-fg tabular-nums max-sm:text-xl">{d.lead.title}</h2>
          <p className="m-0 mt-1.5 max-w-[84ch] text-[15px] leading-normal text-fg-2">{d.lead.text}</p>
        </div>
        <Legend by={by} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Segmented<By> id={`${rid}-heat-by`} label="Tô màu theo" size="sm" value={by} onChange={setBy}
          items={[{ key: "level", label: "Mức cao thấp" }, { key: "move", label: "Mức thay đổi" }]} />
        <Segmented<"1" | "3" | "5"> id={`${rid}-heat-years`} label="Khoảng thời gian" size="sm" value={years} onChange={(y) => { setYears(y); clear(); }}
          items={[{ key: "1", label: "1 năm" }, { key: "3", label: "3 năm" }, { key: "5", label: "5 năm" }]} />
      </div>
      <p aria-live="polite" className="sticky top-11 z-10 m-0 flex h-16 items-center bg-bg text-sm leading-5 md:h-11 md:text-[15px] md:leading-[22px] text-fg-2 tabular-nums menu-top:top-37">{read}</p>
      <div className="relative" onPointerLeave={(e) => { if (e.pointerType !== "mouse") return; held.current = ""; setAt((a) => (a && a.key === null ? a : null)); }}>
        <div className={cx(GRID, "h-6 text-xs text-muted")}>
          <span>Chỉ số</span>
          <div ref={ref} className="relative h-4 overflow-visible">
            {axis.filter((a) => !tag || (a.m - first) * cw < w - 96).map((a) => <span key={a.m} className={cx("absolute whitespace-nowrap tabular-nums", a.m === last && "font-semibold text-macro")} style={{ left: (a.m - first) * cw }}>{a.t}</span>)}
            {tag && <span className="absolute right-0 font-semibold whitespace-nowrap text-macro tabular-nums">{month(last)}</span>}
          </div>
          <span className={cx("text-right text-[13px] font-semibold tabular-nums", at && at.m !== last ? "text-fg" : "text-macro")}>{at ? month(at.m) : "Mới nhất"}</span>
        </div>
        {groups.map((g) => (
          <div key={g.name}>
            <h3 className="m-0 mt-3.5 mb-1 text-[13px] font-medium text-muted">{g.name}</h3>
            {g.rows.map((r) => {
              const c = at ? cellAt(r, at.m) : r.late ? undefined : r.cells.at(-1);
              const k = c ? tone(c, by) : null;
              return (
                <div key={r.key} className={cx(GRID, "h-10 md:h-8")}>
                  <button type="button" onClick={() => onPick(r.key)} title={`Mở biểu đồ ${r.name}`}
                    className="cursor-pointer self-stretch rounded text-left text-[13px] leading-tight text-fg hover:text-macro hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-macro md:truncate md:text-sm">{r.name}</button>
                  {w > 0 ? <Strip r={r} by={by} first={first} months={months} w={w} onAt={onAt} label={`${r.name}, ${years} năm tới ${month(last)}`} /> : <span />}
                  {/* ô của kỳ đang đọc, phóng to: cùng màu bậc với ô trên dải; số chậm cập nhật thì chỉ có viền đứt, không tô */}
                  <span className={cx("flex h-9 items-center justify-end gap-1 rounded px-2 text-sm font-semibold whitespace-nowrap tabular-nums max-md:flex-col max-md:items-end max-md:justify-center max-md:gap-0 max-md:leading-4 md:h-7",
                    k == null && (!at && r.late ? "border border-dashed border-notice-warn/50 text-notice-warn" : "border border-dashed border-line text-fg"))}
                    style={k == null ? undefined : { background: TONE[k + 3], color: INK[k + 3] }}
                    title={!at && r.late ? `Số ${macroPeriodShort(r.period, r.freq)}, chậm cập nhật` : c ? readCell(r, monthIndex(c[0]), by) : undefined}>
                    {/* hàng theo quý không có ô ở tháng mới nhất: ghi kỳ để khỏi hiểu là số của tháng đó */}
                    {!at && r.freq === "Q" && <span className="mr-auto text-xs font-normal max-md:mr-0 max-md:leading-3">{macroPeriodShort(r.period, r.freq)}</span>}
                    {at ? (c ? labShort(c[1], r.unit, r.key) : "—") : labShort(r.value, r.unit, r.key)}
                    {labSide(r.unit) && (!at || c) && <span className="text-xs font-normal max-md:leading-3">{labSide(r.unit)}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
        {/* khung kỳ mới nhất luôn hiện, để cột cuối tách khỏi phần lịch sử */}
        {w > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-1 top-6 left-[112px] rounded-[3px] border-[1.5px] border-macro md:left-[212px]"
            style={{ transform: `translateX(${(months - 1) * cw - 2.5}px)`, width: Math.max(6, cw - gap + 5) }} />
        )}
        {/* khung tháng đang xem, chạy dọc mọi hàng; cột đầu và khe của lưới đặt cùng số với GRID */}
        {at && at.m >= first && w > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[112px] rounded-[3px] border-[1.5px] border-fg md:left-[212px]"
            style={{ transform: `translateX(${(at.m - first) * cw - 1.5}px)`, width: cw - gap + 3 }} />
        )}
      </div>
      <div className={GRID}>
        <label htmlFor={`${rid}-heat-month`} className="text-[13px] text-muted">Kéo tới tháng</label>
        <input id={`${rid}-heat-month`} type="range" min={0} max={months - 1} step={1} value={at ? at.m - first : months - 1} aria-valuetext={month(at?.m ?? last)}
          onChange={(e) => { held.current = ""; setAt({ m: first + Number(e.target.value), key: null }); }} className="m-0 min-h-10 w-full cursor-pointer accent-macro" />
        <span />
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1.5 p-0 text-[13px] text-fg-2">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-3 rounded-[3px] border-[1.5px] border-macro" />Kỳ mới nhất</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-3 border border-dashed border-line-strong" />Chưa đủ 12 kỳ để xếp bậc</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-5 rounded border border-dashed border-notice-warn/50" />Số chậm cập nhật, không xếp bậc</li>
        <li className="text-muted">Chỗ trống: chưa có số</li>
      </ul>
      <div className="border-t border-line pt-4"><p className="m-0 max-w-[110ch] text-[13px] leading-relaxed text-muted">
        Màu so mỗi chỉ số với chính nó trong 5 năm tính tới tháng của ô, không dùng số về sau. Vùng cao: từ 80% trở lên, vùng thấp: từ 20% trở
        xuống. Mức thay đổi so với độ lớn thay đổi thường gặp của chính chỉ số đó. Chỉ số theo ngày được gộp theo tháng. Cao hay thấp không có nghĩa là tốt hay xấu.
      </p></div>
    </section>
  );
}
