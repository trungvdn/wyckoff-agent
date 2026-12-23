"use client";

// Bản đồ nhiệt của tab Chỉ số, dùng chung hai trang Vĩ mô (docs/macro.md#bản-đồ-nhiệt): mỗi hàng một chỉ số, mỗi ô một kỳ.
// Bậc màu, phần trăm và câu kết luận do API tính (wyckoff/macro_heat.py); ở đây chỉ vẽ. Rê chuột, chạm hoặc kéo thanh bên
// dưới để cả cột số bên phải đổi theo một tháng.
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
const H = 28, GRID = "grid grid-cols-[104px_minmax(0,1fr)_66px] items-center gap-x-2 md:grid-cols-[196px_minmax(0,1fr)_104px] md:gap-x-4";
const year = (m: number) => Math.floor(m / 12);
const month = (m: number) => `T${(m % 12) + 1}/${year(m)}`;
const cellAt = (r: HeatRow, m: number): HeatCell | undefined =>
  r.cells.find((c) => { const e = monthIndex(c[0]); return r.freq === "Q" ? e >= m && e - 2 <= m : e === m; });
type By = "level" | "move";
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
    <section aria-labelledby={`${rid}-heat-h`} className="flex min-w-0 flex-col gap-4.5">
      <div>
        <h2 id={`${rid}-heat-h`} className="m-0 text-[22px] leading-tight font-semibold tracking-tight text-balance text-fg tabular-nums max-sm:text-xl">{d.lead.title}</h2>
        <p className="m-0 mt-1.5 max-w-[90ch] text-sm leading-relaxed text-muted">{d.lead.text}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <Segmented<By> id={`${rid}-heat-by`} label="Tô màu theo" size="sm" value={by} onChange={setBy}
          items={[{ key: "level", label: "Mức cao thấp" }, { key: "move", label: "Mức thay đổi" }]} />
        <Segmented<"1" | "3" | "5"> id={`${rid}-heat-years`} label="Khoảng thời gian" size="sm" value={years} onChange={(y) => { setYears(y); clear(); }}
          items={[{ key: "1", label: "1 năm" }, { key: "3", label: "3 năm" }, { key: "5", label: "5 năm" }]} />
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] text-fg-2 md:ml-auto">
          <span>{by === "level" ? "Thấp" : "Giảm mạnh"}</span>
          <span aria-hidden="true" className="flex gap-0.5">{TONE.map((c) => <span key={c} className="h-3.5 w-[22px] rounded-xs" style={{ background: c }} />)}</span>
          <span>{by === "level" ? "Cao" : "Tăng mạnh"}</span>
          <span className="text-muted">Nét đứt: chưa đủ kỳ để xếp. Trống: chưa có số</span>
        </div>
      </div>
      <p aria-live="polite" className="sticky top-11 z-10 m-0 flex h-16 items-center bg-bg text-sm leading-5 md:h-11 md:text-[15px] md:leading-[22px] text-fg-2 tabular-nums menu-top:top-37">{read}</p>
      <div className="relative" onPointerLeave={(e) => { if (e.pointerType !== "mouse") return; held.current = ""; setAt((a) => (a && a.key === null ? a : null)); }}>
        <div className={cx(GRID, "h-6 text-xs text-muted")}>
          <span>Chỉ số</span>
          <div ref={ref} className="relative h-4 overflow-visible">
            {axis.map((a) => <span key={a.m} className="absolute whitespace-nowrap tabular-nums" style={{ left: (a.m - first) * cw }}>{a.t}</span>)}
          </div>
          <span className="text-right font-semibold text-fg tabular-nums">{at ? month(at.m) : "Mới nhất"}</span>
        </div>
        {groups.map((g) => (
          <div key={g.name}>
            <h3 className="m-0 mt-3.5 mb-1 text-[13px] font-medium text-muted">{g.name}</h3>
            {g.rows.map((r) => {
              const c = at && cellAt(r, at.m);
              return (
                <div key={r.key} className={cx(GRID, "h-9 md:h-8")}>
                  <button type="button" onClick={() => onPick(r.key)} title={`Mở biểu đồ ${r.name}`}
                    className="cursor-pointer rounded text-left text-[12.5px] leading-tight text-fg hover:text-macro hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-macro md:truncate md:text-sm">{r.name}</button>
                  {w > 0 ? <Strip r={r} by={by} first={first} months={months} w={w} onAt={onAt} label={`${r.name}, ${years} năm tới ${month(last)}`} /> : <span />}
                  <span className={cx("flex justify-end gap-1 text-sm font-semibold whitespace-nowrap tabular-nums max-md:flex-col max-md:items-end max-md:gap-0 max-md:text-[13px] max-md:leading-4 md:items-baseline", !at && r.late ? "text-notice-warn" : "text-fg")}
                    title={!at && r.late ? `Số ${macroPeriodShort(r.period, r.freq)}, chậm cập nhật` : undefined}>
                    {at ? (c ? labShort(c[1], r.unit, r.key) : "—") : labShort(r.value, r.unit, r.key)}
                    {labSide(r.unit) && <span className="text-[11px] leading-3 font-normal text-muted">{labSide(r.unit)}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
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
      <div className="border-t border-line pt-4"><p className="m-0 max-w-[110ch] text-[13px] leading-relaxed text-muted">
        Màu so mỗi chỉ số với chính nó trong 5 năm tính tới tháng của ô, không dùng số về sau. Vùng cao: từ 80% trở lên, vùng thấp: từ 20% trở
        xuống. Mức thay đổi so với độ lớn thay đổi thường gặp của chính chỉ số đó. Chỉ số theo ngày được gộp theo tháng. Cao hay thấp không có nghĩa là tốt hay xấu.
      </p></div>
    </section>
  );
}
