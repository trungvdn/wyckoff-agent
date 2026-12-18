"use client";

// Macro Heatmap (V4, làm lại ở V5 18/12/2026, docs/macro.md#macro-heatmap): mỗi hàng một chỉ số, xếp theo 4 nhóm của
// Bức tranh vĩ mô; mỗi cột một tháng, 12 hoặc 24 tháng. Ba cách xem dùng chung ô, mức màu −2..2 đều do server tính chỉ
// từ số tới kỳ của ô (wyckoff/macro_view.py `heatmap`):
// - Giá trị (`tone`): theo đặc tính chỉ số (vị trí trong 24 kỳ trước, khoảng cách tới ngưỡng 50 của PMI, thặng dư /
//   thâm hụt của cán cân, tháng đổi lãi suất).
// - Biến động (`tone_change`): thay đổi so kỳ trước so với độ lớn thay đổi thường lệ.
// - Vị trí lịch sử (`pct`, `tone_pct`): bách phân vị trong toàn bộ lịch sử tới kỳ đó, cần ít nhất 12 kỳ.
// Hai màu trung tính (cao, tăng: `--color-macro`; thấp, giảm: `--color-macro-low`), không mang nghĩa tốt xấu. Thông tin
// không chỉ nằm ở màu: ô ghi số (12 tháng, màn rộng), dấu ▲▼ ở chế độ biến động, "P85" ở vị trí lịch sử; ô thiếu số
// ghi "—", tháng giữa quý của GDP gạch chéo (không áp dụng). Rê chuột sáng cả hàng và cột; bấm ô mở biểu đồ chỉ số với
// khoảng kết thúc ở đúng kỳ của ô.
//
// V5.1: biến động là so với đúng kỳ liền trước (thiếu kỳ đó thì "·", ghi kỳ thiếu trong tooltip, không so với kỳ cũ
// hơn); vị trí lịch sử chọn được toàn bộ lịch sử tới kỳ đó hoặc 36 kỳ gần nhất (đủ 36 kỳ mới tính); hàng tiêu đề tháng
// dính đầu trang khi cuộn (màn rộng), phím mũi tên đi giữa các ô, tooltip lật lên trên ở nửa dưới bảng.
import { ChevronDown } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtDec2, fmtInt } from "@/lib/format";
import { macroChange, macroPeriodShort, macroValue } from "@/lib/macro";
import type { MacroHeatCell, MacroHeatmap } from "@/lib/types";

type View = "value" | "change" | "pct";
type PctWin = "all" | "36";
type Row = MacroHeatmap["rows"][number];

// 5 mức, độ đậm cách nhau rõ; mức ±2 dùng chữ màu nền để đủ tương phản trên ô đậm
const TONE_BG: Record<string, string> = {
  "-2": "bg-macro-low/85 text-bg", "-1": "bg-macro-low/35 text-fg", "0": "bg-fg-2/12 text-fg-2",
  "1": "bg-macro/35 text-fg", "2": "bg-macro/85 text-bg",
};
const VIEWS: { key: View; label: string; hint: string }[] = [
  { key: "value", label: "Giá trị", hint: "Số liệu thực tế; màu theo đặc tính từng chỉ số" },
  { key: "change", label: "Biến động", hint: "Thay đổi so với kỳ trước; đậm khi lớn hơn mức thay đổi thường lệ (trung vị 24 kỳ)" },
  { key: "pct", label: "Vị trí lịch sử", hint: "Bách phân vị trong toàn bộ lịch sử có tới kỳ đó (cần ít nhất 12 kỳ)" },
];
const LEGEND: Record<View, string[]> = {
  value: ["Thấp", "", "Trung bình", "", "Cao"],
  change: ["Giảm mạnh", "Giảm", "Không đổi", "Tăng", "Tăng mạnh"],
  pct: ["< P10", "P10–30", "P30–70", "P70–90", "> P90"],
};
const MODE_NOTE: Record<Row["mode"], string> = {
  range: "vị trí trong 24 kỳ trước đó (gồm kỳ đang xét): đậm xanh gần mức cao nhất, đậm cam gần mức thấp nhất",
  threshold: "khoảng cách tới ngưỡng 50 điểm: xanh là mở rộng, cam là thu hẹp",
  sign: "xanh là thặng dư, cam là thâm hụt; đậm khi lớn hơn trung vị độ lớn 24 kỳ",
  policy: "chỉ tô tháng có đổi lãi suất: xanh là tăng, cam là giảm",
};
const GROUPS: { key: NonNullable<Row["group"]>; label: string }[] = [
  { key: "growth", label: "Tăng trưởng & Sản xuất" },
  { key: "inflation", label: "Lạm phát" },
  { key: "monetary", label: "Tiền tệ & Thanh khoản" },
  { key: "fx", label: "Tỷ giá & Thương mại" },
];

/** Số rút gọn trong ô: không đơn vị, kim ngạch theo tỷ USD một chữ số thập phân. */
function compact(v: number, unit: string): string {
  if (unit === "triệu USD") return fmtDec1(v / 1000);
  if (unit === "VND") return fmtInt(v);
  if (unit === "điểm") return fmtDec1(v);
  return fmtDec2(v);
}

function compactChange(c: number, kind: Row["change_kind"], unit: string): string {
  const arrow = c > 0 ? "▲" : c < 0 ? "▼" : "";
  if (kind === "pct") return `${arrow}${fmtDec1(Math.abs(c))}%`;
  return `${arrow}${compact(Math.abs(c), unit)}`;
}

const pctOf = (c: MacroHeatCell, w: PctWin) => (w === "36" ? c.pct36 : c.pct);

function toneOf(c: MacroHeatCell, view: View, w: PctWin): number | null | undefined {
  return view === "value" ? c.tone : view === "change" ? (c.change == null ? null : c.tone_change) : w === "36" ? c.tone_pct36 : c.tone_pct;
}

function cellText(c: MacroHeatCell, r: Row, view: View, w: PctWin): string {
  if (c.value == null) return "—";
  if (view === "value") return compact(c.value, r.unit);
  if (view === "change") return c.change == null ? "·" : c.change === 0 ? "0" : compactChange(c.change, r.change_kind, r.unit);
  const p = pctOf(c, w);
  return p == null ? "·" : `P${fmtInt(p)}`;
}

function meaning(c: MacroHeatCell, r: Row, view: View, w: PctWin): string {
  const t = toneOf(c, view, w);
  if (view === "value") return t == null ? "Dưới 6 kỳ lịch sử, chưa tô màu" : `Màu theo ${MODE_NOTE[r.mode]}`;
  if (view === "change") {
    if (c.change == null) return "Không có thay đổi: kỳ liền trước chưa có số";
    return t == null ? "Chưa đủ 6 kỳ thay đổi để so với thường lệ" : `Mức "${LEGEND.change[t + 2].toLowerCase()}" so với độ lớn thay đổi thường lệ (trung vị 24 kỳ)`;
  }
  const p = pctOf(c, w);
  if (p == null) return w === "36" ? "Chưa đủ 36 kỳ lịch sử tới kỳ này" : "Chưa đủ 12 kỳ lịch sử để tính vị trí";
  return `P${fmtInt(p)}: số kỳ này cao hơn khoảng ${fmtInt(p)}% số kỳ trong ${w === "36" ? "36 kỳ gần nhất" : `${c.n ?? "—"} kỳ có số tới kỳ này`}; P100 nghĩa là cao nhất từ trước tới kỳ đó, không phải tín hiệu mua bán`;
}

/** Kỳ liền trước dùng để so (YYYY-MM -> "T10/2026"). */
const prevLabel = (period: string, q: boolean) => {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - (q ? 3 : 1), 28));
  return macroPeriodShort(d.toISOString().slice(0, 10), q ? "Q" : "M");
};

/** Phím mũi tên giữa các ô (nút có `data-r`, `data-c`), Home / End về đầu, cuối hàng. */
function moveFocus(e: KeyboardEvent<HTMLTableElement>) {
  const el = e.target as HTMLElement;
  const r = Number(el.dataset.r), c = Number(el.dataset.c);
  if (Number.isNaN(r) || Number.isNaN(c)) return;
  const d: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  const table = e.currentTarget;
  const go = (rr: number, cc: number) => table.querySelector<HTMLElement>(`[data-r="${rr}"][data-c="${cc}"]`);
  let next: HTMLElement | null = null;
  if (e.key in d) {
    const [dr, dc] = d[e.key];
    for (let k = 1; k < 30 && !next; k++) next = go(r + dr * k, c + dc * k);
  } else if (e.key === "Home") next = table.querySelector<HTMLElement>(`[data-r="${r}"]`);
  else if (e.key === "End") { const all = table.querySelectorAll<HTMLElement>(`[data-r="${r}"]`); next = all[all.length - 1] ?? null; }
  if (next) { e.preventDefault(); next.focus(); }
}

const NA_BG = "bg-[repeating-linear-gradient(135deg,var(--color-line)_0_1px,transparent_1px_6px)]";

export function HeatmapBlock({ data, onPick, rid }: { data: MacroHeatmap; onPick: (k: string, period?: string) => void; rid: string }) {
  const [span, setSpan] = useState<12 | 24>(12);
  const [view, setView] = useState<View>("value");
  const [win, setWin] = useState<PctWin>("all");
  const [open, setOpen] = useState(true);
  const [showEmpty, setShowEmpty] = useState(false);
  const [hover, setHover] = useState<{ row: string; col: number } | null>(null);
  if (!data.rows.length) return null;
  const cols = data.months.slice(-span);
  const off = data.months.length - cols.length;
  const lastCol = cols.length - 1;
  // hàng không có ô nào có số trong khoảng đang xem: ẩn mặc định
  const hasData = (r: Row) => r.cells.slice(off).some((c) => !c.na && c.value != null);
  const emptyRows = data.rows.filter((r) => !hasData(r));
  const rows = showEmpty ? data.rows : data.rows.filter(hasData);
  const dense = span === 24;

  return (
    <section aria-labelledby={`${rid}-heat-h`} className="flex min-w-0 flex-col gap-2.5">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <button type="button" aria-expanded={open} aria-controls={`${rid}-heat`} onClick={() => setOpen((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded text-left focus-visible:outline-2 focus-visible:outline-macro">
          <h2 id={`${rid}-heat-h`} className="m-0 text-[15px] font-semibold text-fg">Bản đồ nhiệt vĩ mô</h2>
          <ChevronDown aria-hidden="true" className={cx("size-4 text-muted transition-transform duration-150", !open && "-rotate-90")} />
        </button>
        {open && (
          <div className="flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="Cách xem bản đồ nhiệt" className="inline-flex rounded-md border border-line bg-sunken p-0.5">
              {VIEWS.map((v) => (
                <button key={v.key} type="button" role="radio" aria-checked={view === v.key} title={v.hint} onClick={() => setView(v.key)}
                  className={cx("h-7 cursor-pointer rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
                    view === v.key ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg")}>
                  {v.label}
                </button>
              ))}
            </div>
            {view === "pct" && (
              <div role="radiogroup" aria-label="Phạm vi lịch sử" className="inline-flex rounded-md border border-line bg-sunken p-0.5">
                {([["all", "Toàn bộ lịch sử"], ["36", "36 kỳ gần nhất"]] as const).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={win === k} onClick={() => setWin(k)}
                    title={k === "all" ? "Mọi kỳ có số từ đầu tới kỳ của ô (cần ít nhất 12 kỳ)" : "36 kỳ tới kỳ của ô (chỉ tính khi đủ 36 kỳ)"}
                    className={cx("h-7 cursor-pointer rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
                      win === k ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg")}>
                    {l}
                  </button>
                ))}
              </div>
            )}
            <div role="radiogroup" aria-label="Số tháng" className="inline-flex rounded-md border border-line bg-sunken p-0.5">
              {([12, 24] as const).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={span === n} onClick={() => setSpan(n)}
                  className={cx("h-7 cursor-pointer rounded px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
                    span === n ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg")}>
                  {n} tháng
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {open && (
        <div id={`${rid}-heat`} className="flex min-w-0 flex-col rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line px-3 py-2 text-[11px] text-muted">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1" role="list" aria-label="Chú giải màu">
              {LEGEND[view].map((l, i) => (
                <span key={i} role="listitem" className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className={cx("h-3 w-5 rounded-sm", TONE_BG[String(i - 2)])} />
                  {l && <span>{l}</span>}
                </span>
              ))}
              <span role="listitem" className="ml-1 inline-flex items-center gap-1"><span aria-hidden="true" className="grid h-3 w-5 place-items-center rounded-sm border border-dashed border-line-strong text-[9px] leading-none">—</span>Chưa có số</span>
              <span role="listitem" className="inline-flex items-center gap-1"><span aria-hidden="true" className={cx("h-3 w-5 rounded-sm", NA_BG)} />Không áp dụng</span>
            </span>
            <span>{view === "pct" ? `Bách phân vị trong ${win === "36" ? "36 kỳ gần nhất" : "toàn bộ lịch sử"} tới kỳ của ô; P100 là cao nhất tới kỳ đó` : VIEWS.find((v) => v.key === view)!.hint}</span>
          </div>
          <div className="overflow-x-auto [scrollbar-width:thin] xl:overflow-visible" onPointerLeave={() => setHover(null)}>
            <table onKeyDown={moveFocus} className="w-full border-separate border-spacing-[3px] px-1.5 py-1 text-xs tabular-nums">
              <thead className="xl:sticky xl:top-12 xl:z-20 menu-top:xl:top-38">
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-surface px-2 py-1 text-left text-[11px] font-medium text-muted">Chỉ số</th>
                  {cols.map((m, ci) => (
                    <th key={m} scope="col"
                      className={cx("bg-surface px-0.5 py-1 text-center font-mono text-[10px] whitespace-nowrap transition-colors duration-150",
                        dense ? "min-w-8" : "min-w-12",
                        hover?.col === ci ? "text-fg" : ci === lastCol ? "font-semibold text-fg-2" : "font-normal text-muted")}>
                      {m.slice(5)}/{m.slice(2, 4)}
                    </th>
                  ))}
                </tr>
              </thead>
              {GROUPS.map((g) => {
                const list = rows.filter((r) => (r.group ?? "fx") === g.key);
                if (!list.length) return null;
                return (
                  <tbody key={g.key}>
                    <tr>
                      <th scope="colgroup" colSpan={cols.length + 1}
                        className="bg-surface px-2 pt-2 pb-0.5 text-left text-[10px] font-semibold tracking-wide text-muted uppercase">
                        <span className="sticky left-2">{g.label}</span>
                      </th>
                    </tr>
                    {list.map((r) => { const ri = rows.indexOf(r); const below = ri >= rows.length / 2; return (
                      <tr key={r.key}>
                        <th scope="row"
                          className={cx("sticky left-0 z-10 max-w-44 bg-surface px-2 py-0 text-left text-[13px] font-medium whitespace-nowrap transition-colors duration-150",
                            hover?.row === r.key ? "text-fg" : "text-fg-2")}>
                          <span className="inline-flex items-center gap-1">
                            {r.name}
                            {r.freq === "Q" && <span className="text-[10px] font-normal text-faint">quý</span>}
                          </span>
                        </th>
                        {r.cells.slice(off).map((c, ci) => {
                          const lit = hover?.row === r.key || hover?.col === ci;
                          if (c.na) {
                            return (
                              <td key={c.period} aria-label={`${r.name} ${macroPeriodShort(`${c.period}-28`, "M")}: không áp dụng, số theo quý`}
                                onPointerEnter={() => setHover({ row: r.key, col: ci })}
                                className={cx("h-8 rounded-sm", NA_BG, lit ? "opacity-100" : "opacity-60")} />
                            );
                          }
                          const t = toneOf(c, view, win);
                          const q = r.freq === "Q";
                          const per = macroPeriodShort(`${c.period}-28`, q ? "Q" : "M");
                          const text = cellText(c, r, view, win);
                          const pv = pctOf(c, win);
                          const ref = c.ref ? macroPeriodShort(`${c.ref}-28`, q ? "Q" : "M") : prevLabel(c.period, q);
                          const label = c.value == null ? `${r.name} ${per}: chưa có số liệu`
                            : `${r.name} ${per}: ${macroValue(c.value, r.unit)}${c.change != null ? `, ${c.change === 0 ? "không đổi" : macroChange(c.change, r.change_kind, r.unit)} so với ${ref}` : `, ${ref} chưa có số nên không so`}${pv != null ? `, bách phân vị ${fmtInt(pv)}` : ""}`;
                          const show = hover?.row === r.key && hover.col === ci;
                          return (
                            <td key={c.period} className="relative h-8 p-0">
                              <button type="button" aria-label={c.value == null ? label : `${label}. Bấm để mở biểu đồ`} disabled={c.value == null}
                                data-r={ri} data-c={ci} tabIndex={c.value == null ? -1 : 0}
                                onClick={() => onPick(r.key, c.period)}
                                onPointerEnter={() => setHover({ row: r.key, col: ci })}
                                onFocus={() => setHover({ row: r.key, col: ci })} onBlur={() => setHover(null)}
                                className={cx("grid size-full min-h-8 place-items-center rounded-sm font-mono text-[11px] leading-none transition-[box-shadow,filter] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-macro",
                                  c.value == null ? "border border-dashed border-line text-faint"
                                    : t == null ? "cursor-pointer bg-fg-2/5 text-muted" : cx("cursor-pointer", TONE_BG[String(t)]),
                                  ci === lastCol && c.value != null && "ring-1 ring-fg-2/50 ring-inset",
                                  lit && c.value != null && "brightness-115",
                                  show && "ring-2 ring-fg/70")}>
                                <span aria-hidden="true" className={cx(dense ? "hidden" : "max-md:hidden")}>{text}</span>
                              </button>
                              {show && c.value != null && (
                                <span role="tooltip"
                                  className={cx("pointer-events-none absolute z-30 flex w-64 flex-col gap-0.5 rounded-md border border-line-strong bg-raised px-2.5 py-2 text-left text-[11px] leading-snug text-fg-2 shadow-lg",
                                    below ? "bottom-full mb-1" : "top-full mt-1", ci > cols.length / 2 ? "right-0" : "left-0")}>
                                  <span className="font-medium text-fg">{r.name} · {per}</span>
                                  <span className="font-mono text-[13px] text-fg">{macroValue(c.value, r.unit)}</span>
                                  {c.change != null
                                    ? <span>So với {ref}: <span className="font-mono">{c.change === 0 ? "không đổi" : macroChange(c.change, r.change_kind, r.unit)}</span></span>
                                    : <span className="text-muted">{ref} chưa có số: không tính thay đổi</span>}
                                  {pv != null && <span>Vị trí lịch sử: P{fmtInt(pv)} <span className="text-muted">({win === "36" ? "36 kỳ" : `${c.n ?? "—"} kỳ`})</span></span>}
                                  <span className="mt-0.5 text-muted">{meaning(c, r, view, win)}</span>
                                  {r.source && <span className="text-faint">Nguồn: {r.source}</span>}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ); })}
                  </tbody>
                );
              })}
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-3 py-2 text-[11px] text-muted">
            <span>Màu chỉ dùng số tới kỳ của ô; xanh, cam là cao, thấp so với chính chỉ số đó, không phải tốt, xấu. Cột viền sáng là tháng mới nhất.</span>
            {emptyRows.length > 0 && (
              <button type="button" aria-pressed={showEmpty} onClick={() => setShowEmpty((v) => !v)}
                className="cursor-pointer rounded px-1 text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
                {showEmpty ? "Ẩn" : "Hiện"} {emptyRows.length} chỉ số không có số trong {span} tháng
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
